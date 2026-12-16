import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { branches, rentalOrders, user } from '#lib/server/db/schema';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const currentUser = locals.user!;
	const isSuperAdmin = currentUser.role === 'admin';

	const [branchRows, staffRows, orderSummaryRows] = await Promise.all([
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
						totalRevenue: sql<number>`coalesce(sum(CASE WHEN ${rentalOrders.paymentStatus} = 'paid' THEN ${rentalOrders.totalAmount} ELSE 0 END), 0)::int`
					})
					.from(rentalOrders)
					.where(ne(rentalOrders.orderStatus, 'cancelled'))
					.groupBy(rentalOrders.branchId)
			: currentUser.branchId
				? locals.db
						.select({
							branchId: rentalOrders.branchId,
							orderCount: sql<number>`count(*)::int`,
							totalRevenue: sql<number>`coalesce(sum(CASE WHEN ${rentalOrders.paymentStatus} = 'paid' THEN ${rentalOrders.totalAmount} ELSE 0 END), 0)::int`
						})
						.from(rentalOrders)
						.where(
							and(
								eq(rentalOrders.branchId, currentUser.branchId),
								ne(rentalOrders.orderStatus, 'cancelled')
							)
						)
						.groupBy(rentalOrders.branchId)
				: Promise.resolve([])
	]);

	const summaryByBranch = new Map(
		orderSummaryRows
			.filter((r): r is { branchId: string; orderCount: number; totalRevenue: number } =>
				Boolean(r.branchId)
			)
			.map((r) => [r.branchId, { orderCount: r.orderCount, totalRevenue: r.totalRevenue }])
	);

	return {
		branchList: branchRows.map((b) => ({
			...b,
			orderCount: summaryByBranch.get(b.id)?.orderCount ?? 0,
			totalRevenue: summaryByBranch.get(b.id)?.totalRevenue ?? 0,
			staff: staffRows.filter((s) => s.branchId === b.id)
		})),
		superAdmins: isSuperAdmin ? staffRows.filter((s) => s.role === 'admin') : [],
		allStaff: isSuperAdmin ? staffRows : []
	};
};
