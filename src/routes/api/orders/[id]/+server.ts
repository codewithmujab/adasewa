import { and, eq } from 'drizzle-orm';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireAuth
} from '#lib/server/api/response';
import {
	rentalOrderItems,
	rentalOrders,
	type NewRentalOrder
} from '#lib/server/db/schema';
import {
	adminUpdateOrderSchema,
	customerPaymentConfirmSchema,
	orderIdParamSchema
} from '#lib/schemas/order';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { restoreOrderBranchStocksOnce, type StockLineDelta } from '#lib/server/inventory';
import { awardOrderReturnPoints, refundOrderRedeemedPoints } from '#lib/server/points';
import { restoreOrderPromoUsageOnce } from '#lib/server/promo';
import { resolvePointRules } from '#lib/utils/cms';
import { calculateEarnedPoints } from '#lib/utils/points';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const idCheck = orderIdParamSchema.safeParse(params.id);
	if (!idCheck.success) {
		return apiError('ID pesanan tidak valid.', { status: 400 });
	}

	const [order] = await locals.db
		.select()
		.from(rentalOrders)
		.where(eq(rentalOrders.id, idCheck.data))
		.limit(1);

	const currentUser = locals.user!;
	const isSuperAdmin = currentUser.role === 'admin';
	const isOwnBranchAdmin =
		currentUser.role === 'branch_admin' &&
		Boolean(currentUser.branchId) &&
		order?.branchId === currentUser.branchId;

	if (!order || (order.userId !== currentUser.id && !isSuperAdmin && !isOwnBranchAdmin)) {
		return apiError('Pesanan tidak ditemukan.', { status: 404 });
	}

	const items = await locals.db
		.select()
		.from(rentalOrderItems)
		.where(eq(rentalOrderItems.orderId, order.id));

	return apiSuccess(
		{ ...order, items },
		{ status: 200, headers: { 'Cache-Control': 'private, no-store' } }
	);
};

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const idCheck = orderIdParamSchema.safeParse(params.id);
	if (!idCheck.success) {
		return apiError('ID pesanan tidak valid.', { status: 400 });
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const [existing] = await locals.db
		.select()
		.from(rentalOrders)
		.where(eq(rentalOrders.id, idCheck.data))
		.limit(1);

	if (!existing) {
		return apiError('Pesanan tidak ditemukan.', { status: 404 });
	}

	const currentUser = locals.user!;
	const isSuperAdmin = currentUser.role === 'admin';
	const isOwnBranchAdmin =
		currentUser.role === 'branch_admin' &&
		Boolean(currentUser.branchId) &&
		existing.branchId === currentUser.branchId;
	const isStaffAllowed = isSuperAdmin || isOwnBranchAdmin;
	const bodyRecord =
		typeof parsedBody.data === 'object' && parsedBody.data !== null
			? (parsedBody.data as Record<string, unknown>)
			: {};

	// Alur 1: Pemesan mengirim konfirmasi pembayaran
	if (bodyRecord.action === 'confirm_payment') {
		if (existing.userId !== currentUser.id && !isStaffAllowed) {
			return apiError('Akses ditolak.', { status: 403 });
		}

		const confirmValidation = customerPaymentConfirmSchema.safeParse(parsedBody.data);
		if (!confirmValidation.success) {
			return apiError('Catatan konfirmasi pembayaran tidak valid.', {
				status: 422,
				errors: formatZodErrors(confirmValidation.error)
			});
		}

		if (existing.paymentStatus === 'paid') {
			return apiError('Pembayaran untuk pesanan ini sudah diverifikasi lunas.', { status: 400 });
		}
		if (existing.paymentStatus === 'refunded') {
			return apiError('Pembayaran untuk pesanan ini sudah berstatus refund.', { status: 400 });
		}
		if (existing.orderStatus === 'cancelled') {
			return apiError('Pesanan yang sudah dibatalkan tidak dapat dikonfirmasi pembayarannya.', {
				status: 400
			});
		}
		if (existing.orderStatus === 'returned') {
			return apiError('Pesanan yang sudah selesai dikembalikan tidak dapat dikonfirmasi pembayarannya.', {
				status: 400
			});
		}

		const [updated] = await locals.db
			.update(rentalOrders)
			.set({
				paymentStatus: 'waiting_verification',
				paymentProofNote: confirmValidation.data.paymentProofNote,
				paymentReference: confirmValidation.data.paymentReference || existing.paymentReference,
				updatedAt: new Date()
			})
			.where(eq(rentalOrders.id, existing.id))
			.returning();

		const items = await locals.db
			.select()
			.from(rentalOrderItems)
			.where(eq(rentalOrderItems.orderId, existing.id));

		return apiSuccess(
			{ ...updated, items },
			{
				status: 200,
				message: 'Konfirmasi pengiriman bukti via WhatsApp tercatat. Menunggu cek verifikasi admin.',
				headers: { 'Cache-Control': 'private, no-store' }
			}
		);
	}

	// Alur 2: Pembaruan penuh oleh Admin (verifikasi bayar, status sewa, & verifikasi pengembalian)
	if (!isStaffAllowed) {
		return apiError('Anda tidak memiliki izin mengelola transaksi cabang ini.', { status: 403 });
	}

	const adminValidation = adminUpdateOrderSchema.safeParse(parsedBody.data);
	if (!adminValidation.success) {
		return apiError('Data pembaruan transaksi tidak valid.', {
			status: 422,
			errors: formatZodErrors(adminValidation.error)
		});
	}

	const input = adminValidation.data;
	if (existing.orderStatus === 'returned' && input.orderStatus && input.orderStatus !== 'returned') {
		return apiError(
			'Pesanan yang sudah selesai dikembalikan tidak dapat diubah kembali ke status aktif atau dibatalkan. Gunakan status pembayaran Refund bila perlu.',
			{ status: 400 }
		);
	}
	if (existing.orderStatus === 'cancelled' && input.orderStatus && input.orderStatus !== 'cancelled') {
		return apiError(
			'Pesanan yang sudah dibatalkan tidak dapat diaktifkan kembali karena stok, poin, dan promo sudah dikembalikan. Silakan buat pesanan baru.',
			{ status: 400 }
		);
	}

	const updatePayload: Partial<NewRentalOrder> = {
		updatedAt: new Date()
	};

	if (input.orderStatus !== undefined) {
		updatePayload.orderStatus = input.orderStatus;
		if (input.orderStatus === 'returned' && !existing.returnedAt) {
			updatePayload.returnedAt = new Date();
		}
	}

	if (input.paymentStatus !== undefined) {
		updatePayload.paymentStatus = input.paymentStatus;
		if (input.paymentStatus === 'paid') {
			if (!existing.paidAt) {
				updatePayload.paidAt = new Date();
			}
			if (
				existing.orderStatus === 'pending_payment' &&
				(!input.orderStatus || input.orderStatus === 'pending_payment')
			) {
				updatePayload.orderStatus = 'confirmed';
			}
		} else if (input.paymentStatus === 'unpaid' || input.paymentStatus === 'failed') {
			updatePayload.paidAt = null;
		}
	}

	if (input.paymentReference !== undefined) updatePayload.paymentReference = input.paymentReference;
	if (input.paymentProofNote !== undefined) updatePayload.paymentProofNote = input.paymentProofNote;
	if (input.returnCondition !== undefined) updatePayload.returnCondition = input.returnCondition;
	if (input.returnNotes !== undefined) updatePayload.returnNotes = input.returnNotes;

	const nextDeliveryFee = input.deliveryFee ?? existing.deliveryFee;
	const nextDepositAmount = input.depositAmount ?? existing.depositAmount;
	const nextLateFee = input.lateFee ?? existing.lateFee;
	if (
		input.deliveryFee !== undefined ||
		input.depositAmount !== undefined ||
		input.lateFee !== undefined
	) {
		updatePayload.deliveryFee = nextDeliveryFee;
		updatePayload.depositAmount = nextDepositAmount;
		updatePayload.lateFee = nextLateFee;
		updatePayload.totalAmount = Math.max(
			0,
			existing.subtotalAmount +
				nextDeliveryFee +
				nextDepositAmount +
				nextLateFee -
				existing.promoDiscountAmount -
				existing.pointsDiscountAmount
		);
	}

	let [updated] = await locals.db
		.update(rentalOrders)
		.set(updatePayload)
		.where(eq(rentalOrders.id, existing.id))
		.returning();

	// Kreditkan Poin Sewa otomatis ke Rekening Poin penyewa hanya saat barang selesai dikembalikan DAN pembayaran LUNAS
	const resolvedOrderStatus = updatePayload.orderStatus ?? existing.orderStatus;
	const resolvedPaymentStatus = updatePayload.paymentStatus ?? existing.paymentStatus;
	const resolvedReturnCondition =
		input.returnCondition !== undefined ? input.returnCondition : existing.returnCondition;

	let awardedPointsNow = 0;
	if (
		resolvedOrderStatus === 'returned' &&
		resolvedPaymentStatus === 'paid' &&
		!existing.pointsAwardedAt
	) {
		const settings = await getCompanySettings(locals.db);
		const pointRules = resolvePointRules(settings);
		const computedPoints =
			input.pointsToAward !== undefined
				? input.pointsToAward
				: calculateEarnedPoints(existing.subtotalAmount, resolvedReturnCondition, pointRules);

		const awardResult = await awardOrderReturnPoints(locals.db, {
			orderId: existing.id,
			orderCode: existing.orderCode,
			userId: existing.userId,
			points: computedPoints
		});

		if (awardResult) {
			awardedPointsNow = awardResult.awarded;
			const [refreshed] = await locals.db
				.select()
				.from(rentalOrders)
				.where(eq(rentalOrders.id, existing.id))
				.limit(1);
			if (refreshed) updated = refreshed;
		}
	}

	// Perbarui status pengembalian per barang jika dikirim atau otomatis saat status "returned"
	if (input.itemReturns && input.itemReturns.length > 0) {
		for (const itemRet of input.itemReturns) {
			await locals.db
				.update(rentalOrderItems)
				.set({
					returnedQty: itemRet.returnedQty,
					returnCondition: itemRet.returnCondition
				})
				.where(
					and(
						eq(rentalOrderItems.id, itemRet.orderItemId),
						eq(rentalOrderItems.orderId, existing.id)
					)
				);
		}
	} else if (input.orderStatus === 'returned') {
		const currentItems = await locals.db
			.select()
			.from(rentalOrderItems)
			.where(eq(rentalOrderItems.orderId, existing.id));
		for (const row of currentItems) {
			if (row.returnedQty === 0) {
				await locals.db
					.update(rentalOrderItems)
					.set({
						returnedQty: row.quantity,
						returnCondition:
							input.returnCondition === 'damaged' || input.returnCondition === 'missing_part'
								? 'damaged'
								: 'good'
					})
					.where(eq(rentalOrderItems.id, row.id));
			}
		}
	}

	const updatedItems = await locals.db
		.select()
		.from(rentalOrderItems)
		.where(eq(rentalOrderItems.orderId, existing.id));

	// Kembalikan stok cabang otomatis saat barang dikembalikan dalam kondisi baik, atau saat pesanan dibatalkan
	let restoredStockUnits = 0;
	let stockHeldForDamage = false;

	if (
		resolvedOrderStatus === 'returned' &&
		existing.stockDeductedAt &&
		!existing.stockRestoredAt &&
		existing.branchId
	) {
		const itemsToRestore: StockLineDelta[] = [];
		const hasPerItemInput = Boolean(input.itemReturns && input.itemReturns.length > 0);
		const isOrderDamaged =
			resolvedReturnCondition === 'damaged' || resolvedReturnCondition === 'missing_part';

		for (const line of updatedItems) {
			if (!line.rentalItemId) continue;
			if (hasPerItemInput) {
				if (line.returnCondition === 'good' && line.returnedQty > 0) {
					itemsToRestore.push({
						rentalItemId: line.rentalItemId,
						quantity: Math.min(line.quantity, line.returnedQty)
					});
				}
			} else if (!isOrderDamaged) {
				itemsToRestore.push({
					rentalItemId: line.rentalItemId,
					quantity: line.quantity
				});
			}
		}

		const restoreRes = await restoreOrderBranchStocksOnce(locals.db, {
			orderId: existing.id,
			branchId: existing.branchId,
			itemsToRestore
		});
		if (restoreRes.claimed) {
			restoredStockUnits = restoreRes.totalRestoredUnits;
			if (restoredStockUnits === 0 && updatedItems.length > 0) {
				stockHeldForDamage = true;
			}
			const [refreshed] = await locals.db
				.select()
				.from(rentalOrders)
				.where(eq(rentalOrders.id, existing.id))
				.limit(1);
			if (refreshed) updated = refreshed;
		}
	}

	// Jika pesanan dibatalkan: kembalikan stok cabang, poin & kuota promo tepat satu kali secara atomik
	if (resolvedOrderStatus === 'cancelled' && existing.orderStatus !== 'cancelled') {
		if (existing.stockDeductedAt && !existing.stockRestoredAt && existing.branchId) {
			const cancelRestore = await restoreOrderBranchStocksOnce(locals.db, {
				orderId: existing.id,
				branchId: existing.branchId,
				itemsToRestore: updatedItems
					.filter((line): line is typeof line & { rentalItemId: string } =>
						Boolean(line.rentalItemId)
					)
					.map((line) => ({
						rentalItemId: line.rentalItemId,
						quantity: line.quantity
					}))
			});
			if (cancelRestore.claimed) {
				restoredStockUnits = cancelRestore.totalRestoredUnits;
				const [refreshed] = await locals.db
					.select()
					.from(rentalOrders)
					.where(eq(rentalOrders.id, existing.id))
					.limit(1);
				if (refreshed) updated = refreshed;
			}
		}
		if (existing.pointsRedeemed > 0) {
			await refundOrderRedeemedPoints(locals.db, {
				orderId: existing.id,
				orderCode: existing.orderCode,
				userId: existing.userId,
				pointsRedeemed: existing.pointsRedeemed
			});
		}
		if (existing.promoId) {
			await restoreOrderPromoUsageOnce(locals.db, existing.id, existing.promoId);
		}
	}

	const justVerifiedPayment = input.paymentStatus === 'paid' && existing.paymentStatus !== 'paid';
	const stockSuffix =
		restoredStockUnits > 0
			? ` Stok +${restoredStockUnits} unit otomatis kembali tersedia di katalog cabang.`
			: stockHeldForDamage
				? ' Stok ditahan karena barang dikembalikan dalam kondisi rusak/kurang.'
				: '';
	const successMessage =
		awardedPointsNow > 0
			? `Transaksi diperbarui & +${awardedPointsNow} Poin otomatis masuk ke Rekening Poin penyewa.${stockSuffix}`
			: justVerifiedPayment
				? `Pembayaran pesanan ${existing.orderCode} berhasil diverifikasi LUNAS.${stockSuffix}`
				: `Transaksi dan status pengembalian berhasil diperbarui.${stockSuffix}`;

	return apiSuccess(
		{ ...updated, items: updatedItems },
		{
			status: 200,
			message: successMessage,
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
