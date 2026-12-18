import { redirect } from '@sveltejs/kit';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import {
	pointClaims,
	pointTransactions,
	rentalOrderItems,
	rentalOrders,
	user,
	type PointClaim,
	type PointTransaction,
	type RentalOrder,
	type RentalOrderItem
} from '#lib/server/db/schema';
import { getUserPointBalance } from '#lib/server/points';
import type { PageServerLoad } from './$types';

export interface OrderWithItems extends RentalOrder {
	items: RentalOrderItem[];
}

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user || !locals.session) {
		redirect(303, '/login?redirectTo=%2Fakun');
	}

	const [
		orders,
		pointBalance,
		pointHistory,
		pointTotalsRows,
		orderStatsRows,
		profileRows,
		userPointClaims
	] = await Promise.all([
		locals.db
			.select()
			.from(rentalOrders)
			.where(eq(rentalOrders.userId, locals.user.id))
			.orderBy(desc(rentalOrders.createdAt))
			.limit(100),
		getUserPointBalance(locals.db, locals.user.id),
		locals.db
			.select()
			.from(pointTransactions)
			.where(eq(pointTransactions.userId, locals.user.id))
			.orderBy(desc(pointTransactions.createdAt))
			.limit(50),
		locals.db
			.select({
				totalEarned: sql<number>`coalesce(sum(CASE WHEN ${pointTransactions.points} > 0 THEN ${pointTransactions.points} ELSE 0 END), 0)::int`,
				totalRedeemed: sql<number>`coalesce(sum(CASE WHEN ${pointTransactions.points} < 0 THEN abs(${pointTransactions.points}) ELSE 0 END), 0)::int`
			})
			.from(pointTransactions)
			.where(eq(pointTransactions.userId, locals.user.id)),
		locals.db
			.select({
				totalOrders: sql<number>`count(*)::int`,
				pendingPayment: sql<number>`coalesce(sum(CASE WHEN ${rentalOrders.orderStatus} != 'cancelled' AND (${rentalOrders.orderStatus} = 'pending_payment' OR ${rentalOrders.paymentStatus} IN ('unpaid', 'waiting_verification', 'failed')) THEN 1 ELSE 0 END), 0)::int`,
				activeRentals: sql<number>`coalesce(sum(CASE WHEN ${rentalOrders.orderStatus} IN ('confirmed', 'active_rental') THEN 1 ELSE 0 END), 0)::int`,
				returnInProgress: sql<number>`coalesce(sum(CASE WHEN ${rentalOrders.orderStatus} = 'return_requested' THEN 1 ELSE 0 END), 0)::int`,
				completedReturned: sql<number>`coalesce(sum(CASE WHEN ${rentalOrders.orderStatus} = 'returned' THEN 1 ELSE 0 END), 0)::int`
			})
			.from(rentalOrders)
			.where(eq(rentalOrders.userId, locals.user.id)),
		locals.db
			.select({
				phone: user.phone,
				emergencyPhone: user.emergencyPhone,
				deliveryRegion: user.deliveryRegion,
				deliveryAddress: user.deliveryAddress
			})
			.from(user)
			.where(eq(user.id, locals.user.id))
			.limit(1),
		locals.db
			.select()
			.from(pointClaims)
			.where(eq(pointClaims.userId, locals.user.id))
			.orderBy(desc(pointClaims.createdAt))
			.limit(30)
	]);

	const itemsByOrderId = new Map<string, RentalOrderItem[]>();
	if (orders.length > 0) {
		const orderIds = orders.map((o) => o.id);
		const allItems = await locals.db
			.select()
			.from(rentalOrderItems)
			.where(inArray(rentalOrderItems.orderId, orderIds));

		for (const item of allItems) {
			const bucket = itemsByOrderId.get(item.orderId);
			if (bucket) {
				bucket.push(item);
			} else {
				itemsByOrderId.set(item.orderId, [item]);
			}
		}
	}

	const ordersWithItems: OrderWithItems[] = orders.map((order) => ({
		...order,
		items: itemsByOrderId.get(order.id) ?? []
	}));

	const pointTotals = pointTotalsRows[0];
	const orderStats = orderStatsRows[0];
	const profile = profileRows[0];

	const stats = {
		totalOrders: orderStats?.totalOrders ?? ordersWithItems.length,
		pendingPayment: orderStats?.pendingPayment ?? 0,
		activeRentals: orderStats?.activeRentals ?? 0,
		returnInProgress: orderStats?.returnInProgress ?? 0,
		completedReturned: orderStats?.completedReturned ?? 0
	};

	return {
		user: {
			id: locals.user.id,
			name: locals.user.name,
			email: locals.user.email,
			role: locals.user.role ?? 'customer',
			phone: profile?.phone ?? null,
			emergencyPhone: profile?.emergencyPhone ?? null,
			deliveryRegion: profile?.deliveryRegion ?? null,
			deliveryAddress: profile?.deliveryAddress ?? null
		},
		orders: ordersWithItems,
		stats,
		points: {
			balance: pointBalance,
			totalEarned: pointTotals?.totalEarned ?? 0,
			totalRedeemed: pointTotals?.totalRedeemed ?? 0,
			history: pointHistory as PointTransaction[],
			claims: userPointClaims as PointClaim[]
		}
	};
};
