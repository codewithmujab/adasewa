import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '#lib/server/db';
import { branchItemStocks, rentalItems, rentalOrders } from '#lib/server/db/schema';

export interface StockLineDelta {
	rentalItemId: string;
	quantity: number;
}

function aggregateAndSortDeltas(lines: StockLineDelta[]): StockLineDelta[] {
	const map = new Map<string, number>();
	for (const line of lines) {
		const qty = Math.max(0, Math.trunc(line.quantity));
		if (!line.rentalItemId || qty <= 0) continue;
		map.set(line.rentalItemId, (map.get(line.rentalItemId) ?? 0) + qty);
	}
	return Array.from(map.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([rentalItemId, quantity]) => ({ rentalItemId, quantity }));
}

export async function restoreBranchStocksRaw(
	db: Database,
	branchId: string,
	lines: StockLineDelta[]
): Promise<number> {
	const aggregated = aggregateAndSortDeltas(lines);
	let totalRestored = 0;
	const now = new Date();

	for (const line of aggregated) {
		const [updated] = await db
			.update(branchItemStocks)
			.set({
				stockQty: sql`${branchItemStocks.stockQty} + ${line.quantity}`,
				updatedAt: now
			})
			.where(
				and(
					eq(branchItemStocks.branchId, branchId),
					eq(branchItemStocks.rentalItemId, line.rentalItemId)
				)
			)
			.returning({ id: branchItemStocks.id });

		if (updated) {
			totalRestored += line.quantity;
		}
	}

	return totalRestored;
}

/**
 * Mengurangi stok cabang secara atomik per barang saat pesanan dibuat.
 * Bila salah satu barang kehabisan stok (race condition), seluruh pengurangan sebelumnya di-rollback otomatis.
 */
export async function deductBranchStocksForOrder(
	db: Database,
	branchId: string,
	lines: StockLineDelta[]
): Promise<
	| { ok: true; deducted: StockLineDelta[] }
	| { ok: false; failedItemId: string }
> {
	const aggregated = aggregateAndSortDeltas(lines);
	const deducted: StockLineDelta[] = [];
	const now = new Date();

	for (const line of aggregated) {
		// Pastikan entri stok cabang sudah ada (fallback bila item lama belum punya row di branch_item_stocks)
		const [existingRow] = await db
			.select({ id: branchItemStocks.id })
			.from(branchItemStocks)
			.where(
				and(
					eq(branchItemStocks.branchId, branchId),
					eq(branchItemStocks.rentalItemId, line.rentalItemId)
				)
			)
			.limit(1);

		if (!existingRow) {
			const [master] = await db
				.select({
					pricePerDay: rentalItems.pricePerDay,
					stockQty: rentalItems.stockQty,
					isPublished: rentalItems.isPublished
				})
				.from(rentalItems)
				.where(eq(rentalItems.id, line.rentalItemId))
				.limit(1);

			if (master) {
				await db
					.insert(branchItemStocks)
					.values({
						branchId,
						rentalItemId: line.rentalItemId,
						pricePerDay: master.pricePerDay ?? 0,
						stockQty: Math.max(0, master.stockQty),
						isAvailable: master.isPublished
					})
					.onConflictDoNothing({
						target: [branchItemStocks.branchId, branchItemStocks.rentalItemId]
					});
			}
		}

		const [updated] = await db
			.update(branchItemStocks)
			.set({
				stockQty: sql`${branchItemStocks.stockQty} - ${line.quantity}`,
				updatedAt: now
			})
			.where(
				and(
					eq(branchItemStocks.branchId, branchId),
					eq(branchItemStocks.rentalItemId, line.rentalItemId),
					eq(branchItemStocks.isAvailable, true),
					sql`${branchItemStocks.stockQty} >= ${line.quantity}`
				)
			)
			.returning({ id: branchItemStocks.id });

		if (!updated) {
			if (deducted.length > 0) {
				await restoreBranchStocksRaw(db, branchId, deducted);
			}
			return { ok: false, failedItemId: line.rentalItemId };
		}

		deducted.push(line);
	}

	return { ok: true, deducted };
}

/**
 * Mengembalikan stok cabang tepat satu kali (atomik & idempoten) saat pesanan dibatalkan
 * atau saat barang dikembalikan dalam kondisi baik.
 */
export async function restoreOrderBranchStocksOnce(
	db: Database,
	params: {
		orderId: string;
		branchId: string | null;
		itemsToRestore: StockLineDelta[];
	}
): Promise<{ claimed: boolean; totalRestoredUnits: number }> {
	if (!params.branchId) {
		return { claimed: false, totalRestoredUnits: 0 };
	}

	const now = new Date();
	const [claimedOrder] = await db
		.update(rentalOrders)
		.set({
			stockRestoredAt: now,
			updatedAt: now
		})
		.where(
			and(
				eq(rentalOrders.id, params.orderId),
				sql`${rentalOrders.stockDeductedAt} IS NOT NULL`,
				sql`${rentalOrders.stockRestoredAt} IS NULL`
			)
		)
		.returning({ id: rentalOrders.id });

	if (!claimedOrder) {
		return { claimed: false, totalRestoredUnits: 0 };
	}

	const totalRestoredUnits = await restoreBranchStocksRaw(
		db,
		params.branchId,
		params.itemsToRestore
	);

	return { claimed: true, totalRestoredUnits };
}
