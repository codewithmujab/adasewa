import { and, asc, eq, ne, sql } from 'drizzle-orm';
import type { Database } from '#lib/server/db';
import {
	branchIncomeTargets,
	branchItemStocks,
	branches,
	rentalOrders,
	type Branch,
	type BranchIncomeTarget,
	type BranchItemStock,
	type PortfolioMediaItem
} from '#lib/server/db/schema';
import {
	calculateBranchTargetProgress,
	getCurrentWibYear,
	resolveBranchLevel,
	type BranchTargetProgress,
	type ResolvedBranchLevel
} from '#lib/utils/branch-level';

export async function getActiveBranches(db: Database): Promise<Branch[]> {
	return db
		.select()
		.from(branches)
		.where(eq(branches.isActive, true))
		.orderBy(asc(branches.sortOrder), asc(branches.name));
}

export async function getBranchStocksForBranch(
	db: Database,
	branchId: string
): Promise<Map<string, BranchItemStock>> {
	const rows = await db
		.select()
		.from(branchItemStocks)
		.where(eq(branchItemStocks.branchId, branchId));

	return new Map<string, BranchItemStock>(rows.map((r) => [r.rentalItemId, r]));
}

export async function getAllBranchStocksByItem(
	db: Database,
	scopedBranchId?: string | null
): Promise<
	Map<
		string,
		Record<
			string,
			{
				pricePerDay: number;
				stockQty: number;
				isAvailable: boolean;
				imageKey: string | null;
				imageUrl: string | null;
				gallery: PortfolioMediaItem[];
			}
		>
	>
> {
	const rows = scopedBranchId
		? await db.select().from(branchItemStocks).where(eq(branchItemStocks.branchId, scopedBranchId))
		: await db.select().from(branchItemStocks);
	const map = new Map<
		string,
		Record<
			string,
			{
				pricePerDay: number;
				stockQty: number;
				isAvailable: boolean;
				imageKey: string | null;
				imageUrl: string | null;
				gallery: PortfolioMediaItem[];
			}
		>
	>();

	for (const row of rows) {
		let entry = map.get(row.rentalItemId);
		if (!entry) {
			entry = {};
			map.set(row.rentalItemId, entry);
		}
		entry[row.branchId] = {
			pricePerDay: row.pricePerDay,
			stockQty: row.stockQty,
			isAvailable: row.isAvailable,
			imageKey: row.imageKey ?? null,
			imageUrl: row.imageUrl ?? null,
			gallery: Array.isArray(row.gallery) ? row.gallery : []
		};
	}

	return map;
}

export interface BranchAnnualPerformance {
	branchId: string;
	year: number;
	annualPaidIncome: number;
	annualPaidOrderCount: number;
	targetAmount: number;
	targetNotes: string | null;
	level: ResolvedBranchLevel;
	targetProgress: BranchTargetProgress;
}

export async function getBranchAnnualPerformanceMap(
	db: Database,
	year = getCurrentWibYear(),
	scopedBranchId?: string | null
): Promise<Map<string, BranchAnnualPerformance>> {
	const orderWhere = scopedBranchId
		? and(
				eq(rentalOrders.branchId, scopedBranchId),
				eq(rentalOrders.paymentStatus, 'paid'),
				ne(rentalOrders.orderStatus, 'cancelled'),
				sql`EXTRACT(YEAR FROM COALESCE(${rentalOrders.paidAt}, ${rentalOrders.createdAt}) AT TIME ZONE 'Asia/Jakarta')::int = ${year}`
			)
		: and(
				eq(rentalOrders.paymentStatus, 'paid'),
				ne(rentalOrders.orderStatus, 'cancelled'),
				sql`EXTRACT(YEAR FROM COALESCE(${rentalOrders.paidAt}, ${rentalOrders.createdAt}) AT TIME ZONE 'Asia/Jakarta')::int = ${year}`
			);

	const targetWhere = scopedBranchId
		? and(eq(branchIncomeTargets.year, year), eq(branchIncomeTargets.branchId, scopedBranchId))
		: eq(branchIncomeTargets.year, year);

	const [incomeRows, targetRows] = await Promise.all([
		db
			.select({
				branchId: rentalOrders.branchId,
				annualPaidOrderCount: sql<number>`count(*)::int`,
				annualPaidIncome: sql<string>`coalesce(sum(${rentalOrders.totalAmount}), 0)::bigint`
			})
			.from(rentalOrders)
			.where(orderWhere)
			.groupBy(rentalOrders.branchId),
		db.select().from(branchIncomeTargets).where(targetWhere)
	]);

	const incomeByBranch = new Map<string, { income: number; orderCount: number }>();
	for (const row of incomeRows) {
		if (!row.branchId) continue;
		incomeByBranch.set(row.branchId, {
			income: Number(row.annualPaidIncome ?? 0),
			orderCount: Number(row.annualPaidOrderCount ?? 0)
		});
	}

	const targetByBranch = new Map<string, BranchIncomeTarget>();
	for (const row of targetRows) {
		targetByBranch.set(row.branchId, row);
	}

	const branchIds = new Set<string>([...incomeByBranch.keys(), ...targetByBranch.keys()]);
	if (scopedBranchId) {
		branchIds.add(scopedBranchId);
	}

	const result = new Map<string, BranchAnnualPerformance>();
	for (const branchId of branchIds) {
		const incomeEntry = incomeByBranch.get(branchId);
		const targetEntry = targetByBranch.get(branchId);
		const annualPaidIncome = incomeEntry?.income ?? 0;
		const targetAmount = targetEntry?.targetAmount ?? 0;
		result.set(branchId, {
			branchId,
			year,
			annualPaidIncome,
			annualPaidOrderCount: incomeEntry?.orderCount ?? 0,
			targetAmount,
			targetNotes: targetEntry?.notes ?? null,
			level: resolveBranchLevel(annualPaidIncome),
			targetProgress: calculateBranchTargetProgress(annualPaidIncome, targetAmount)
		});
	}

	return result;
}

export function buildBranchAnnualPerformance(
	branchId: string,
	year: number,
	perfMap: Map<string, BranchAnnualPerformance>
): BranchAnnualPerformance {
	const found = perfMap.get(branchId);
	if (found) return found;
	return {
		branchId,
		year,
		annualPaidIncome: 0,
		annualPaidOrderCount: 0,
		targetAmount: 0,
		targetNotes: null,
		level: resolveBranchLevel(0),
		targetProgress: calculateBranchTargetProgress(0, 0)
	};
}

export async function upsertBranchIncomeTarget(
	db: Database,
	params: {
		branchId: string;
		year: number;
		targetAmount: number;
		notes?: string | null;
		updatedBy: string;
	}
): Promise<BranchIncomeTarget> {
	const now = new Date();
	const [saved] = await db
		.insert(branchIncomeTargets)
		.values({
			branchId: params.branchId,
			year: params.year,
			targetAmount: Math.max(0, Math.trunc(params.targetAmount)),
			notes: params.notes ?? null,
			updatedBy: params.updatedBy,
			createdAt: now,
			updatedAt: now
		})
		.onConflictDoUpdate({
			target: [branchIncomeTargets.branchId, branchIncomeTargets.year],
			set: {
				targetAmount: Math.max(0, Math.trunc(params.targetAmount)),
				notes: params.notes ?? null,
				updatedBy: params.updatedBy,
				updatedAt: now
			}
		})
		.returning();

	if (!saved) {
		throw new Error('Gagal menyimpan target income cabang.');
	}
	return saved;
}
