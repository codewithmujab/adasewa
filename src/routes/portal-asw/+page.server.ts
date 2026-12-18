import { and, asc, count, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import {
	buildBranchAnnualPerformance,
	getBranchAnnualPerformanceMap
} from '#lib/server/branches';
import {
	branches,
	pointClaims,
	portfolios,
	rentalCategories,
	rentalItems,
	rentalOrders,
	services
} from '#lib/server/db/schema';
import { getCurrentWibYear, getSelectableTargetYears } from '#lib/utils/branch-level';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const currentUser = locals.user!;
	const isSuperAdmin = currentUser.role === 'admin';
	const scopedBranchId = !isSuperAdmin ? (currentUser.branchId ?? null) : null;
	// Fail-closed: branch_admin tanpa branchId tidak boleh membaca data seluruh cabang
	const blockedWithoutBranch = !isSuperAdmin && !scopedBranchId;

	const currentYear = getCurrentWibYear();
	const rawYear = Number(url.searchParams.get('year'));
	const selectedYear =
		Number.isInteger(rawYear) && rawYear >= 2020 && rawYear <= 2100 ? rawYear : currentYear;

	const orderBranchCond = scopedBranchId ? eq(rentalOrders.branchId, scopedBranchId) : undefined;

	const [
		totalOrdersRes,
		needsVerifyOrdersRes,
		waitingVerifyOrdersRes,
		activeOrdersRes,
		returnReqRes,
		totalCatalogRes,
		publishedCatalogRes,
		totalCategoriesRes,
		totalServicesRes,
		totalPortfoliosRes,
		recentOrders,
		recentCatalogItems,
		allBranches,
		ordersByBranchRows,
		branchPerfMap,
		pendingPointClaimsRes
	] = await Promise.all([
		blockedWithoutBranch
			? Promise.resolve([{ total: 0 }])
			: orderBranchCond
				? locals.db.select({ total: count() }).from(rentalOrders).where(orderBranchCond)
				: locals.db.select({ total: count() }).from(rentalOrders),
		blockedWithoutBranch
			? Promise.resolve([{ total: 0 }])
			: locals.db
					.select({ total: count() })
					.from(rentalOrders)
					.where(
						orderBranchCond
							? and(
									orderBranchCond,
									ne(rentalOrders.orderStatus, 'cancelled'),
									inArray(rentalOrders.paymentStatus, ['unpaid', 'waiting_verification', 'failed'])
								)
							: and(
									ne(rentalOrders.orderStatus, 'cancelled'),
									inArray(rentalOrders.paymentStatus, ['unpaid', 'waiting_verification', 'failed'])
								)
					),
		blockedWithoutBranch
			? Promise.resolve([{ total: 0 }])
			: locals.db
					.select({ total: count() })
					.from(rentalOrders)
					.where(
						orderBranchCond
							? and(
									orderBranchCond,
									ne(rentalOrders.orderStatus, 'cancelled'),
									eq(rentalOrders.paymentStatus, 'waiting_verification')
								)
							: and(
									ne(rentalOrders.orderStatus, 'cancelled'),
									eq(rentalOrders.paymentStatus, 'waiting_verification')
								)
					),
		blockedWithoutBranch
			? Promise.resolve([{ total: 0 }])
			: locals.db
					.select({ total: count() })
					.from(rentalOrders)
					.where(
						orderBranchCond
							? and(orderBranchCond, inArray(rentalOrders.orderStatus, ['confirmed', 'active_rental']))
							: inArray(rentalOrders.orderStatus, ['confirmed', 'active_rental'])
					),
		blockedWithoutBranch
			? Promise.resolve([{ total: 0 }])
			: locals.db
					.select({ total: count() })
					.from(rentalOrders)
					.where(
						orderBranchCond
							? and(orderBranchCond, eq(rentalOrders.orderStatus, 'return_requested'))
							: eq(rentalOrders.orderStatus, 'return_requested')
					),
		locals.db.select({ total: count() }).from(rentalItems),
		locals.db
			.select({ total: count() })
			.from(rentalItems)
			.where(eq(rentalItems.isPublished, true)),
		locals.db.select({ total: count() }).from(rentalCategories),
		locals.db.select({ total: count() }).from(services),
		locals.db.select({ total: count() }).from(portfolios),
		blockedWithoutBranch
			? Promise.resolve([])
			: orderBranchCond
				? locals.db
						.select()
						.from(rentalOrders)
						.where(orderBranchCond)
						.orderBy(desc(rentalOrders.createdAt))
						.limit(6)
				: locals.db.select().from(rentalOrders).orderBy(desc(rentalOrders.createdAt)).limit(6),
		locals.db.select().from(rentalItems).orderBy(desc(rentalItems.updatedAt)).limit(6),
		isSuperAdmin
			? locals.db.select().from(branches).orderBy(asc(branches.sortOrder), asc(branches.name))
			: Promise.resolve([]),
		isSuperAdmin
			? locals.db
					.select({
						branchId: rentalOrders.branchId,
						orderCount: sql<number>`count(*)::int`,
						totalRevenue: sql<string>`coalesce(sum(CASE WHEN ${rentalOrders.paymentStatus} = 'paid' THEN ${rentalOrders.totalAmount} ELSE 0 END), 0)::bigint`
					})
					.from(rentalOrders)
					.where(ne(rentalOrders.orderStatus, 'cancelled'))
					.groupBy(rentalOrders.branchId)
			: Promise.resolve([]),
		blockedWithoutBranch
			? Promise.resolve(new Map())
			: getBranchAnnualPerformanceMap(locals.db, selectedYear, scopedBranchId),
		isSuperAdmin
			? locals.db
					.select({ total: count() })
					.from(pointClaims)
					.where(eq(pointClaims.status, 'pending'))
			: Promise.resolve([{ total: 0 }])
	]);

	const summaryByBranch = new Map(
		ordersByBranchRows
			.filter((r): r is { branchId: string; orderCount: number; totalRevenue: string } =>
				Boolean(r.branchId)
			)
			.map((r) => [
				r.branchId,
				{ orderCount: r.orderCount, totalRevenue: Number(r.totalRevenue ?? 0) }
			])
	);

	const ownBranchPerformance =
		!isSuperAdmin && scopedBranchId
			? buildBranchAnnualPerformance(scopedBranchId, selectedYear, branchPerfMap)
			: null;

	return {
		selectedYear,
		selectableYears: getSelectableTargetYears(currentYear),
		stats: {
			totalOrders: Number(totalOrdersRes[0]?.total ?? 0),
			needsVerificationOrders: Number(needsVerifyOrdersRes[0]?.total ?? 0),
			waitingVerificationOrders: Number(waitingVerifyOrdersRes[0]?.total ?? 0),
			activeOrders: Number(activeOrdersRes[0]?.total ?? 0),
			returnRequestedOrders: Number(returnReqRes[0]?.total ?? 0),
			pendingPointClaims: Number(pendingPointClaimsRes[0]?.total ?? 0),
			totalCatalog: Number(totalCatalogRes[0]?.total ?? 0),
			publishedCatalog: Number(publishedCatalogRes[0]?.total ?? 0),
			totalCategories: Number(totalCategoriesRes[0]?.total ?? 0),
			totalServices: Number(totalServicesRes[0]?.total ?? 0),
			totalPortfolios: Number(totalPortfoliosRes[0]?.total ?? 0)
		},
		ownBranchPerformance,
		branchBreakdown: allBranches.map((b) => ({
			id: b.id,
			code: b.code,
			name: b.name,
			city: b.city,
			phone: b.phone,
			orderCount: summaryByBranch.get(b.id)?.orderCount ?? 0,
			totalRevenue: summaryByBranch.get(b.id)?.totalRevenue ?? 0,
			performance: buildBranchAnnualPerformance(b.id, selectedYear, branchPerfMap)
		})),
		recentOrders,
		recentCatalogItems
	};
};
