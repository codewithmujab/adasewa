import { and, eq } from 'drizzle-orm';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireAdmin
} from '#lib/server/api/response';
import { branchItemStocks, branches, rentalItems } from '#lib/server/db/schema';
import { deleteR2ObjectsSafely } from '#lib/server/storage/r2';
import { upsertBranchStockSchema } from '#lib/schemas/branch';
import { rentalItemIdParamSchema } from '#lib/schemas/catalog';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request, locals, platform }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	const itemIdCheck = rentalItemIdParamSchema.safeParse(params.id);
	if (!itemIdCheck.success) {
		return apiError('ID barang tidak valid.', { status: 400 });
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = upsertBranchStockSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data harga & stok cabang tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	const currentUser = locals.user!;
	const isSuperAdmin = currentUser.role === 'admin';

	if (!isSuperAdmin && currentUser.branchId !== input.branchId) {
		return apiError('Admin cabang hanya dapat mengubah harga & stok cabangnya sendiri.', {
			status: 403
		});
	}

	const [branchRow, itemRow, existingStockRows] = await Promise.all([
		locals.db
			.select({ id: branches.id, name: branches.name })
			.from(branches)
			.where(eq(branches.id, input.branchId))
			.limit(1),
		locals.db
			.select({
				id: rentalItems.id,
				name: rentalItems.name,
				imageKey: rentalItems.imageKey,
				gallery: rentalItems.gallery
			})
			.from(rentalItems)
			.where(eq(rentalItems.id, itemIdCheck.data))
			.limit(1),
		locals.db
			.select()
			.from(branchItemStocks)
			.where(
				and(
					eq(branchItemStocks.branchId, input.branchId),
					eq(branchItemStocks.rentalItemId, itemIdCheck.data)
				)
			)
			.limit(1)
	]);

	if (!branchRow[0]) return apiError('Cabang tidak ditemukan.', { status: 404 });
	if (!itemRow[0]) return apiError('Barang tidak ditemukan.', { status: 404 });

	const existingStock = existingStockRows[0] ?? null;
	const nextImageKey =
		input.imageKey !== undefined ? input.imageKey : (existingStock?.imageKey ?? null);
	const nextImageUrl =
		input.imageUrl !== undefined ? input.imageUrl : (existingStock?.imageUrl ?? null);
	const nextGallery =
		input.gallery !== undefined ? input.gallery : (existingStock?.gallery ?? []);

	const [upserted] = await locals.db
		.insert(branchItemStocks)
		.values({
			branchId: input.branchId,
			rentalItemId: itemIdCheck.data,
			pricePerDay: input.pricePerDay,
			stockQty: input.stockQty,
			isAvailable: input.isAvailable,
			imageKey: nextImageKey,
			imageUrl: nextImageUrl,
			gallery: nextGallery
		})
		.onConflictDoUpdate({
			target: [branchItemStocks.branchId, branchItemStocks.rentalItemId],
			set: {
				pricePerDay: input.pricePerDay,
				stockQty: input.stockQty,
				isAvailable: input.isAvailable,
				imageKey: nextImageKey,
				imageUrl: nextImageUrl,
				gallery: nextGallery,
				updatedAt: new Date()
			}
		})
		.returning();

	// Hapus foto lama milik cabang di R2 bila diganti & tidak dipakai oleh master item
	if (existingStock) {
		const protectedKeys = new Set<string>(
			[
				itemRow[0].imageKey,
				...itemRow[0].gallery.map((g) => g.imageKey),
				nextImageKey,
				...nextGallery.map((g) => g.imageKey)
			].filter((k): k is string => Boolean(k))
		);

		const obsoleteKeys: string[] = [];
		if (existingStock.imageKey && !protectedKeys.has(existingStock.imageKey)) {
			obsoleteKeys.push(existingStock.imageKey);
		}
		for (const prev of existingStock.gallery) {
			if (prev.imageKey && !protectedKeys.has(prev.imageKey)) {
				obsoleteKeys.push(prev.imageKey);
			}
		}
		if (obsoleteKeys.length > 0) {
			await deleteR2ObjectsSafely(platform, obsoleteKeys);
		}
	}

	return apiSuccess(upserted, {
		status: 200,
		message: `Foto, harga & stok "${itemRow[0].name}" khusus ${branchRow[0].name} diperbarui.`,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};
