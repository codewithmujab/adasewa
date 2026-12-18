import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import {
	buildBranchAnnualPerformance,
	getBranchAnnualPerformanceMap
} from '#lib/server/branches';
import { branches, rentalOrders, user } from '#lib/server/db/schema';
import { getCurrentWibYear, getSelectableTargetYears } from '#lib/utils/branch-level';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const currentUser = locals.user!;
	const isSuperAdmin = currentUser.role === 'admin';
	const scopedBranchId = !isSuperAdmin ? (currentUser.branchId ?? null) : null;

	const currentYear = getCurrentWibYear();
	const rawYear = Number(url.searchParams.get('year'));
	const selectedYear =
		Number.isInteger(rawYear) && rawYear >= 2020 && rawYear <= 2100 ? rawYear : currentYear;

	const [branchRows, staffRows, orderSummaryRows, perfMap] = await Promise.all([
		isSuperAdmin
			? locals.db.select().from(branches).orderBy(asc(branches.sortOrder), asc(branches.name))
			: currentUser.branchId
				? locals.db.select().from(branches).where(eq(branches.id, currentUser.branchId))
				: Promise.resolve([]),
		isSuperAdmin
			? locals.db
					.select({
						id: user.id,
						name: user.name,
						email: user.email,
						role: user.role,
						branchId: user.branchId
					})
					.from(user)
					.where(inArray(user.role, ['admin', 'branch_admin']))
			: currentUser.branchId
				? locals.db
						.select({
							id: user.id,
							name: user.name,
							email: user.email,
							role: user.role,
							branchId: user.branchId
						})
						.from(user)
						.where(and(eq(user.role, 'branch_admin'), eq(user.branchId, currentUser.branchId)))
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
			: currentUser.branchId
				? locals.db
						.select({
							branchId: rentalOrders.branchId,
							orderCount: sql<number>`count(*)::int`,
							totalRevenue: sql<string>`coalesce(sum(CASE WHEN ${rentalOrders.paymentStatus} = 'paid' THEN ${rentalOrders.totalAmount} ELSE 0 END), 0)::bigint`
						})
						.from(rentalOrders)
						.where(
							and(
								eq(rentalOrders.branchId, currentUser.branchId),
								ne(rentalOrders.orderStatus, 'cancelled')
							)
						)
						.groupBy(rentalOrders.branchId)
				: Promise.resolve([]),
		!isSuperAdmin && !scopedBranchId
			? Promise.resolve(new Map())
			: getBranchAnnualPerformanceMap(locals.db, selectedYear, scopedBranchId)
	]);

	const summaryByBranch = new Map(
		orderSummaryRows
			.filter((r): r is { branchId: string; orderCount: number; totalRevenue: string } =>
				Boolean(r.branchId)
			)
			.map((r) => [
				r.branchId,
				{ orderCount: r.orderCount, totalRevenue: Number(r.totalRevenue ?? 0) }
			])
	);

	return {
		selectedYear,
		selectableYears: getSelectableTargetYears(currentYear),
		branchList: branchRows.map((b) => ({
			...b,
			orderCount: summaryByBranch.get(b.id)?.orderCount ?? 0,
			totalRevenue: summaryByBranch.get(b.id)?.totalRevenue ?? 0,
			performance: buildBranchAnnualPerformance(b.id, selectedYear, perfMap),
			staff: staffRows.filter((s) => s.branchId === b.id)
		})),
		superAdmins: isSuperAdmin ? staffRows.filter((s) => s.role === 'admin') : [],
		allStaff: isSuperAdmin ? staffRows : []
	};
};
