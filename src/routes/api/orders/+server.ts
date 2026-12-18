import { and, asc, desc, eq, gte, inArray, lte, notInArray, sql } from 'drizzle-orm';
import { uuidSchema } from '#lib/schemas/common';
import { createOrderSchema } from '#lib/schemas/order';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	getPgErrorCode,
	parseJsonBody,
	requireAuth
} from '#lib/server/api/response';
import { getCompanySettings } from '#lib/server/cms/defaults';
import {
	branchItemStocks,
	branches,
	pointTransactions,
	rentalCategories,
	rentalItems,
	rentalOrderItems,
	rentalOrders,
	user,
	userCarts,
	type Branch,
	type BranchItemStock,
	type RentalCategory,
	type RentalItem,
	type RentalOrder,
	type RentalOrderItem
} from '#lib/server/db/schema';
import {
	deductBranchStocksForOrder,
	restoreBranchStocksRaw,
	type StockLineDelta
} from '#lib/server/inventory';
import { getUserPointBalance, recordPointMovement } from '#lib/server/points';
import {
	decrementPromoUsage,
	incrementPromoUsage,
	validatePromoForSubtotal
} from '#lib/server/promo';
import { checkRateLimit, getClientIp } from '#lib/server/rate-limit';
import { resolvePointRules } from '#lib/utils/cms';
import { calculateDurationDays } from '#lib/utils/orders';
import {
	calculateMaxRedeemablePoints,
	calculatePointDiscountIdr
} from '#lib/utils/points';
import type { RequestHandler } from './$types';

function generateOrderCode(branchCode: string): string {
	const now = new Date(Date.now() + 7 * 60 * 60 * 1000);
	const y = now.getUTCFullYear();
	const m = String(now.getUTCMonth() + 1).padStart(2, '0');
	const d = String(now.getUTCDate()).padStart(2, '0');
	const bytes = new Uint8Array(4);
	crypto.getRandomValues(bytes);
	const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	let suffix = '';
	for (const b of bytes) {
		suffix += alphabet[b % alphabet.length];
	}
	const cleanCode = branchCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'ASW';
	return `ASW-${cleanCode}-${y}${m}${d}-${suffix}`;
}

export const GET: RequestHandler = async ({ url, locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const currentUser = locals.user!;
	const wantsAll = url.searchParams.get('scope') === 'all';
	const rawBranchId = url.searchParams.get('branchId');
	const isSuperAdmin = currentUser.role === 'admin';
	const isBranchAdmin = currentUser.role === 'branch_admin';

	let filterBranchId: string | null = null;
	if (rawBranchId) {
		const branchCheck = uuidSchema.safeParse(rawBranchId);
		if (!branchCheck.success) {
			return apiError('Parameter branchId harus berupa UUID yang valid.', { status: 400 });
		}
		filterBranchId = branchCheck.data;
	}

	let orders: RentalOrder[];
	if (wantsAll && isSuperAdmin) {
		orders = filterBranchId
			? await locals.db
					.select()
					.from(rentalOrders)
					.where(eq(rentalOrders.branchId, filterBranchId))
					.orderBy(desc(rentalOrders.createdAt))
					.limit(100)
			: await locals.db
					.select()
					.from(rentalOrders)
					.orderBy(desc(rentalOrders.createdAt))
					.limit(100);
	} else if (wantsAll && isBranchAdmin) {
		orders = currentUser.branchId
			? await locals.db
					.select()
					.from(rentalOrders)
					.where(eq(rentalOrders.branchId, currentUser.branchId))
					.orderBy(desc(rentalOrders.createdAt))
					.limit(100)
			: [];
	} else {
		orders = await locals.db
			.select()
			.from(rentalOrders)
			.where(eq(rentalOrders.userId, currentUser.id))
			.orderBy(desc(rentalOrders.createdAt))
			.limit(100);
	}

	if (orders.length === 0) {
		return apiSuccess([], {
			status: 200,
			headers: { 'Cache-Control': 'private, no-store' }
		});
	}

	const orderIds = orders.map((o) => o.id);
	const allOrderItems = await locals.db
		.select()
		.from(rentalOrderItems)
		.where(inArray(rentalOrderItems.orderId, orderIds));

	const itemsByOrderId = new Map<string, RentalOrderItem[]>();
	for (const line of allOrderItems) {
		const bucket = itemsByOrderId.get(line.orderId);
		if (bucket) {
			bucket.push(line);
		} else {
			itemsByOrderId.set(line.orderId, [line]);
		}
	}

	const result = orders.map((order) => ({
		...order,
		items: itemsByOrderId.get(order.id) ?? []
	}));

	return apiSuccess(result, {
		status: 200,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireAuth(
		locals,
		'Silakan daftar atau masuk terlebih dahulu untuk membuat pesanan.'
	);
	if (unauthorized) return unauthorized;

	const currentUser = locals.user!;
	const rateKey = `order-create:${currentUser.id}:${getClientIp(request)}`;
	const rate = checkRateLimit(rateKey, 20, 60_000);
	if (!rate.allowed) {
		return apiError('Terlalu banyak percobaan pembuatan pesanan. Coba lagi sebentar.', {
			status: 429,
			headers: {
				'Cache-Control': 'private, no-store',
				'Retry-After': String(rate.retryAfterSec)
			}
		});
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = createOrderSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data pesanan belum lengkap atau tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	const uniqueItemIds = Array.from(new Set(input.items.map((i) => i.itemId)));

	// Resolusi cabang penyewaan aktif
	let selectedBranch: Branch | undefined;
	if (input.branchId) {
		const [foundBranch] = await locals.db
			.select()
			.from(branches)
			.where(and(eq(branches.id, input.branchId), eq(branches.isActive, true)))
			.limit(1);
		selectedBranch = foundBranch;
	} else {
		const [firstActive] = await locals.db
			.select()
			.from(branches)
			.where(eq(branches.isActive, true))
			.orderBy(asc(branches.sortOrder))
			.limit(1);
		selectedBranch = firstActive;
	}

	if (!selectedBranch) {
		return apiError('Cabang penyewaan tidak ditemukan atau sedang tidak aktif.', { status: 422 });
	}

	const [settings, dbItems, dbCategories, branchStocks, overlappingBookedRows] = await Promise.all([
		getCompanySettings(locals.db),
		locals.db.select().from(rentalItems).where(inArray(rentalItems.id, uniqueItemIds)),
		locals.db.select().from(rentalCategories),
		locals.db
			.select()
			.from(branchItemStocks)
			.where(
				and(
					eq(branchItemStocks.branchId, selectedBranch.id),
					inArray(branchItemStocks.rentalItemId, uniqueItemIds)
				)
			),
		locals.db
			.select({
				rentalItemId: rentalOrderItems.rentalItemId,
				bookedQty: sql<number>`coalesce(sum(${rentalOrderItems.quantity}), 0)::int`
			})
			.from(rentalOrderItems)
			.innerJoin(rentalOrders, eq(rentalOrderItems.orderId, rentalOrders.id))
			.where(
				and(
					eq(rentalOrders.branchId, selectedBranch.id),
					notInArray(rentalOrders.orderStatus, ['cancelled', 'returned']),
					sql`${rentalOrders.stockDeductedAt} IS NULL`,
					lte(rentalOrders.startDate, input.endDate),
					gte(rentalOrders.endDate, input.startDate),
					inArray(rentalOrderItems.rentalItemId, uniqueItemIds)
				)
			)
			.groupBy(rentalOrderItems.rentalItemId)
	]);

	const pointRules = resolvePointRules(settings);
	const itemMap = new Map<string, RentalItem>(dbItems.map((i) => [i.id, i]));
	const categoryMap = new Map<string, RentalCategory>(dbCategories.map((c) => [c.id, c]));
	const stockMap = new Map<string, BranchItemStock>(branchStocks.map((s) => [s.rentalItemId, s]));
	const bookedByItem = new Map<string, number>();
	for (const row of overlappingBookedRows) {
		if (row.rentalItemId) {
			bookedByItem.set(row.rentalItemId, Number(row.bookedQty ?? 0));
		}
	}

	const durationDays = calculateDurationDays(input.startDate, input.endDate);

	// Agregasi total kuantitas per itemId (cegah bypass split varian / duplikasi baris)
	const requestedQtyByItem = new Map<string, number>();
	for (const reqItem of input.items) {
		requestedQtyByItem.set(
			reqItem.itemId,
			(requestedQtyByItem.get(reqItem.itemId) ?? 0) + reqItem.quantity
		);
	}

	const preparedLines: Array<{
		rentalItemId: string;
		itemName: string;
		itemSlug: string;
		categoryName: string;
		variant: string | null;
		quantity: number;
		unitPrice: number;
		unitLabel: string;
		durationDays: number;
		lineTotal: number;
	}> = [];

	let subtotalAmount = 0;

	// Validasi item, ketersediaan, metode pengiriman, durasi minimal, & stok kalender
	for (const [itemId, totalRequestedQty] of requestedQtyByItem.entries()) {
		const dbItem = itemMap.get(itemId);
		const cat = dbItem ? categoryMap.get(dbItem.categoryId) : undefined;
		if (!dbItem || !dbItem.isPublished || !cat || !cat.isPublished) {
			return apiError('Salah satu barang di keranjang tidak lagi tersedia.', {
				status: 400
			});
		}

		if (input.deliveryMethod === 'delivery' && !dbItem.deliveryAvailable) {
			return apiError(
				`Barang "${dbItem.name}" hanya tersedia untuk pengambilan langsung di kios (tidak mendukung delivery).`,
				{ status: 422 }
			);
		}

		if (input.deliveryMethod === 'pickup' && !dbItem.pickupAvailable) {
			return apiError(
				`Barang "${dbItem.name}" hanya tersedia melalui layanan pengantaran (delivery).`,
				{ status: 422 }
			);
		}

		if (durationDays < dbItem.minDurationDays) {
			return apiError(
				`Barang "${dbItem.name}" memiliki durasi sewa minimal ${dbItem.minDurationDays} ${dbItem.unitLabel}.`,
				{ status: 422 }
			);
		}

		const branchStock = stockMap.get(dbItem.id);
		const totalInventory = branchStock
			? branchStock.isAvailable
				? branchStock.stockQty
				: 0
			: dbItem.stockQty;
		const bookedQty = bookedByItem.get(dbItem.id) ?? 0;
		const availableQty = Math.max(0, totalInventory - bookedQty);

		if (totalInventory <= 0) {
			return apiError(
				`Barang "${dbItem.name}" sedang tidak tersedia di ${selectedBranch.name}.`,
				{ status: 400 }
			);
		}

		if (totalRequestedQty > availableQty) {
			return apiError(
				availableQty === 0
					? `Stok "${dbItem.name}" di ${selectedBranch.name} sudah terpesan penuh pada tanggal ${input.startDate} s/d ${input.endDate}.`
					: `Stok "${dbItem.name}" di ${selectedBranch.name} untuk tanggal tersebut hanya tersisa ${availableQty} unit (Anda meminta ${totalRequestedQty} unit).`,
				{ status: 409 }
			);
		}
	}

	for (const reqItem of input.items) {
		const dbItem = itemMap.get(reqItem.itemId)!;
		const branchStock = stockMap.get(dbItem.id);
		const categoryName = categoryMap.get(dbItem.categoryId)?.name ?? 'Lainnya';
		const unitPrice = branchStock ? branchStock.pricePerDay : (dbItem.pricePerDay ?? 0);
		const lineTotal = unitPrice * reqItem.quantity * durationDays;
		subtotalAmount += lineTotal;

		preparedLines.push({
			rentalItemId: dbItem.id,
			itemName: dbItem.name,
			itemSlug: dbItem.slug,
			categoryName,
			variant: reqItem.variant?.trim() ? reqItem.variant.trim() : null,
			quantity: reqItem.quantity,
			unitPrice,
			unitLabel: dbItem.unitLabel,
			durationDays,
			lineTotal
		});
	}

	const deliveryFee =
		input.deliveryMethod === 'pickup' ? 0 : selectedBranch.deliveryFeeDefault;

	// 1. Validasi & hitung Promo Diskon secara otoritatif di server
	let appliedPromoId: string | null = null;
	let appliedPromoCode: string | null = null;
	let promoDiscountAmount = 0;

	if (input.promoCode && input.promoCode.trim().length > 0) {
		const promoCheck = await validatePromoForSubtotal(
			locals.db,
			input.promoCode,
			subtotalAmount,
			selectedBranch.id
		);
		if (!promoCheck.ok) {
			return apiError(promoCheck.message, { status: 422 });
		}
		appliedPromoId = promoCheck.promo.id;
		appliedPromoCode = promoCheck.promo.code;
		promoDiscountAmount = promoCheck.discountAmount;
	}

	// 2. Validasi & hitung pemakaian poin (pakai aturan dinamis dari DB!)
	const subtotalAfterPromo = Math.max(0, subtotalAmount - promoDiscountAmount);
	let pointsRedeemed = 0;
	let pointsDiscountAmount = 0;
	if (input.pointsToRedeem > 0) {
		const currentBalance = await getUserPointBalance(locals.db, currentUser.id);
		const maxRedeemable = calculateMaxRedeemablePoints(
			subtotalAfterPromo,
			currentBalance,
			pointRules
		);
		if (input.pointsToRedeem > maxRedeemable) {
			return apiError(
				`Poin yang dipakai melebihi batas (maksimal ${maxRedeemable} poin dari saldo ${currentBalance} poin).`,
				{ status: 422 }
			);
		}
		pointsRedeemed = input.pointsToRedeem;
		pointsDiscountAmount = calculatePointDiscountIdr(pointsRedeemed, pointRules);
	}

	const totalAmount = Math.max(
		0,
		subtotalAmount + deliveryFee - promoDiscountAmount - pointsDiscountAmount
	);

	let promoIncremented = false;
	let pointsDebited = false;
	let redeemedTxId: string | null = null;
	let deductedStocks: StockLineDelta[] = [];
	let createdOrderId: string | null = null;
	let finalOrderCode = generateOrderCode(selectedBranch.code);

	const rollbackOnFailure = async (): Promise<void> => {
		try {
			if (createdOrderId) {
				await locals.db.delete(rentalOrders).where(eq(rentalOrders.id, createdOrderId));
			}
			if (deductedStocks.length > 0) {
				await restoreBranchStocksRaw(locals.db, selectedBranch.id, deductedStocks);
				deductedStocks = [];
			}
			if (pointsDebited && pointsRedeemed > 0) {
				await recordPointMovement(locals.db, {
					userId: currentUser.id,
					delta: pointsRedeemed,
					type: 'refund_cancel',
					orderCode: finalOrderCode,
					description: `Rollback otomatis poin karena transaksi ${finalOrderCode} gagal disimpan`
				});
			}
			if (promoIncremented && appliedPromoId) {
				await decrementPromoUsage(locals.db, appliedPromoId);
			}
		} catch (rbErr: unknown) {
			console.error('[POST /api/orders] Rollback error:', rbErr);
		}
	};

	try {
		// 0. Kurangi stok cabang secara atomik agar etalase langsung mencerminkan stok tersedia
		const stockDeduction = await deductBranchStocksForOrder(
			locals.db,
			selectedBranch.id,
			preparedLines.map((line) => ({
				rentalItemId: line.rentalItemId,
				quantity: line.quantity
			}))
		);
		if (!stockDeduction.ok) {
			const failedName = itemMap.get(stockDeduction.failedItemId)?.name ?? 'Barang';
			return apiError(
				`Stok "${failedName}" di ${selectedBranch.name} tidak mencukupi atau baru saja habis.`,
				{ status: 409 }
			);
		}
		deductedStocks = stockDeduction.deducted;

		// Kunci kuota promo secara atomik
		if (appliedPromoId) {
			const incremented = await incrementPromoUsage(locals.db, appliedPromoId);
			if (!incremented) {
				await rollbackOnFailure();
				return apiError(`Kuota kode promo "${appliedPromoCode}" baru saja habis.`, {
					status: 409
				});
			}
			promoIncremented = true;
		}

		// Potong saldo Rekening Poin secara atomik
		if (pointsRedeemed > 0) {
			const debited = await recordPointMovement(locals.db, {
				userId: currentUser.id,
				delta: -pointsRedeemed,
				type: 'redeem_checkout',
				orderCode: finalOrderCode,
				description: `Pemakaian ${pointsRedeemed} poin untuk potongan pesanan ${finalOrderCode}`
			});
			if (!debited) {
				await rollbackOnFailure();
				return apiError('Saldo Rekening Poin tidak mencukupi. Silakan muat ulang halaman.', {
					status: 409
				});
			}
			pointsDebited = true;
			redeemedTxId = debited.transaction.id;
		}

		// Insert order dengan retry jika kode pesanan bentrok (23505)
		let createdOrder: RentalOrder | undefined;
		for (let attempt = 0; attempt < 5; attempt++) {
			const candidateCode = attempt === 0 ? finalOrderCode : generateOrderCode(selectedBranch.code);
			const paymentReference = `PAY-${candidateCode}`;
			try {
				const [inserted] = await locals.db
					.insert(rentalOrders)
					.values({
						orderCode: candidateCode,
						branchId: selectedBranch.id,
						branchName: selectedBranch.name,
						branchAddress: selectedBranch.address,
						branchWhatsapp: selectedBranch.whatsapp,
						userId: currentUser.id,
						customerName: input.customerName,
						customerEmail: currentUser.email,
						customerPhone: input.customerPhone,
						emergencyPhone: input.emergencyPhone?.trim() || null,
						deliveryMethod: input.deliveryMethod,
						deliveryRegion:
							input.deliveryMethod === 'delivery'
								? (input.deliveryRegion ?? selectedBranch.city)
								: `Ambil di Kios ${selectedBranch.name}`,
						deliveryAddress:
							input.deliveryMethod === 'delivery' ? (input.deliveryAddress?.trim() ?? null) : null,
						infoSource: input.infoSource?.trim() || null,
						notes: input.notes?.trim() || null,
						startDate: input.startDate,
						endDate: input.endDate,
						durationDays,
						subtotalAmount,
						deliveryFee,
						depositAmount: 0,
						lateFee: 0,
						promoId: appliedPromoId,
						promoCode: appliedPromoCode,
						promoDiscountAmount,
						pointsRedeemed,
						pointsDiscountAmount,
						pointsEarned: 0,
						totalAmount,
						paymentMethod: input.paymentMethod,
						paymentProvider: 'whatsapp_manual',
						paymentReference,
						paymentStatus: 'unpaid',
						orderStatus: 'pending_payment',
						stockDeductedAt: new Date()
					})
					.returning();
				createdOrder = inserted;
				finalOrderCode = candidateCode;
				break;
			} catch (insertErr: unknown) {
				if (getPgErrorCode(insertErr) === '23505' && attempt < 4) {
					continue;
				}
				throw insertErr;
			}
		}

		if (!createdOrder) {
			await rollbackOnFailure();
			return apiError('Gagal mencatat transaksi pesanan.', { status: 500 });
		}
		createdOrderId = createdOrder.id;

		if (redeemedTxId) {
			await locals.db
				.update(pointTransactions)
				.set({
					orderId: createdOrder.id,
					orderCode: createdOrder.orderCode,
					description: `Pemakaian ${pointsRedeemed} poin untuk potongan pesanan ${createdOrder.orderCode}`
				})
				.where(eq(pointTransactions.id, redeemedTxId));
		}

		const createdItems = await locals.db
			.insert(rentalOrderItems)
			.values(
				preparedLines.map((line) => ({
					orderId: createdOrder.id,
					rentalItemId: line.rentalItemId,
					itemName: line.itemName,
					itemSlug: line.itemSlug,
					categoryName: line.categoryName,
					variant: line.variant,
					quantity: line.quantity,
					unitPrice: line.unitPrice,
					unitLabel: line.unitLabel,
					durationDays: line.durationDays,
					lineTotal: line.lineTotal,
					returnedQty: 0,
					returnCondition: 'pending'
				}))
			)
			.returning();

		// Simpan profil kontak/alamat pemesan & bersihkan keranjang DB (best-effort)
		await Promise.allSettled([
			locals.db
				.update(user)
				.set({
					phone: input.customerPhone,
					...(input.emergencyPhone?.trim()
						? { emergencyPhone: input.emergencyPhone.trim() }
						: {}),
					...(input.deliveryMethod === 'delivery' && input.deliveryRegion
						? { deliveryRegion: input.deliveryRegion }
						: {}),
					...(input.deliveryMethod === 'delivery' && input.deliveryAddress?.trim()
						? { deliveryAddress: input.deliveryAddress.trim() }
						: {}),
					updatedAt: new Date()
				})
				.where(eq(user.id, currentUser.id)),
			locals.db.delete(userCarts).where(eq(userCarts.userId, currentUser.id))
		]);

		return apiSuccess(
			{
				...createdOrder,
				items: createdItems
			},
			{
				status: 201,
				message: 'Pesanan berhasil dibuat dan tercatat.',
				headers: { 'Cache-Control': 'private, no-store' }
			}
		);
	} catch (error: unknown) {
		await rollbackOnFailure();
		console.error('[POST /api/orders] Database error:', error);
		return apiError('Terjadi kesalahan saat menyimpan transaksi pesanan.', { status: 500 });
	}
};
