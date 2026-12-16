import { and, eq, sql } from 'drizzle-orm';
import { getPgErrorCode } from '#lib/server/api/response';
import type { Database } from '#lib/server/db';
import {
	pointTransactions,
	rentalOrders,
	user,
	type PointTransaction
} from '#lib/server/db/schema';

export async function getUserPointBalance(db: Database, userId: string): Promise<number> {
	const [row] = await db
		.select({ pointBalance: user.pointBalance })
		.from(user)
		.where(eq(user.id, userId))
		.limit(1);
	return row?.pointBalance ?? 0;
}

export async function recordPointMovement(
	db: Database,
	params: {
		userId: string;
		delta: number;
		type: 'earn_return' | 'redeem_checkout' | 'refund_cancel' | 'admin_adjust';
		description: string;
		orderId?: string | null;
		orderCode?: string | null;
	}
): Promise<{ newBalance: number; transaction: PointTransaction } | null> {
	const cleanDelta = Math.trunc(params.delta);
	if (cleanDelta === 0) return null;

	// Cegah saldo negatif secara atomik bila debit
	const whereCondition =
		cleanDelta < 0
			? and(eq(user.id, params.userId), sql`${user.pointBalance} >= ${Math.abs(cleanDelta)}`)
			: eq(user.id, params.userId);

	const [updatedUser] = await db
		.update(user)
		.set({
			pointBalance: sql`${user.pointBalance} + ${cleanDelta}`,
			updatedAt: new Date()
		})
		.where(whereCondition)
		.returning({ pointBalance: user.pointBalance });

	if (!updatedUser) {
		return null;
	}

	try {
		const [tx] = await db
			.insert(pointTransactions)
			.values({
				userId: params.userId,
				orderId: params.orderId ?? null,
				orderCode: params.orderCode ?? null,
				type: params.type,
				points: cleanDelta,
				balanceAfter: updatedUser.pointBalance,
				description: params.description
			})
			.returning();

		if (!tx) {
			// Kompensasi rollback saldo user jika insert mutasi gagal
			await db
				.update(user)
				.set({
					pointBalance: sql`GREATEST(0, ${user.pointBalance} - ${cleanDelta})`,
					updatedAt: new Date()
				})
				.where(eq(user.id, params.userId));
			return null;
		}

		return {
			newBalance: updatedUser.pointBalance,
			transaction: tx
		};
	} catch (error: unknown) {
		// Kompensasi rollback saldo user bila insert mutasi ditolak (mis. unique index)
		await db
			.update(user)
			.set({
				pointBalance: sql`GREATEST(0, ${user.pointBalance} - ${cleanDelta})`,
				updatedAt: new Date()
			})
			.where(eq(user.id, params.userId));
		if (getPgErrorCode(error) === '23505') {
			return null;
		}
		throw error;
	}
}

/**
 * Mengkreditkan poin ke Rekening Poin penyewa setelah barang dikembalikan (atomik & idempoten via CTE + partial unique index).
 */
export async function awardOrderReturnPoints(
	db: Database,
	params: {
		orderId: string;
		orderCode: string;
		userId: string;
		points: number;
	}
): Promise<{ awarded: number; newBalance: number } | null> {
	const cleanPoints = Math.max(0, Math.trunc(params.points));
	const now = new Date();

	if (cleanPoints === 0) {
		const [claimed] = await db
			.update(rentalOrders)
			.set({
				pointsEarned: 0,
				pointsAwardedAt: now,
				updatedAt: now
			})
			.where(and(eq(rentalOrders.id, params.orderId), sql`${rentalOrders.pointsAwardedAt} IS NULL`))
			.returning({ id: rentalOrders.id });

		if (!claimed) return null;
		const balance = await getUserPointBalance(db, params.userId);
		return { awarded: 0, newBalance: balance };
	}

	const description = `Poin sewa dari pengembalian pesanan ${params.orderCode}`;

	try {
		const result = await db.execute(sql`
			WITH claimed_order AS (
				UPDATE "rental_orders"
				SET "points_earned" = ${cleanPoints},
					"points_awarded_at" = ${now},
					"updated_at" = ${now}
				WHERE "id" = ${params.orderId}::uuid
					AND "points_awarded_at" IS NULL
				RETURNING "id", "user_id"
			),
			updated_user AS (
				UPDATE "user"
				SET "point_balance" = "point_balance" + ${cleanPoints},
					"updated_at" = ${now}
				FROM claimed_order
				WHERE "user"."id" = claimed_order."user_id"
				RETURNING "user"."point_balance" AS new_balance
			),
			inserted_tx AS (
				INSERT INTO "point_transactions" (
					"user_id", "order_id", "order_code", "type", "points", "balance_after", "description"
				)
				SELECT
					${params.userId},
					${params.orderId}::uuid,
					${params.orderCode},
					'earn_return',
					${cleanPoints},
					updated_user.new_balance,
					${description}
				FROM updated_user
				RETURNING "balance_after"
			)
			SELECT "balance_after" FROM inserted_tx
		`);

		const rows = (result as { rows?: Array<{ balance_after?: unknown }> }).rows ?? [];
		const first = rows[0];
		if (!first || first.balance_after === undefined) {
			return null;
		}
		return {
			awarded: cleanPoints,
			newBalance: Number(first.balance_after)
		};
	} catch (error: unknown) {
		if (getPgErrorCode(error) === '23505') {
			return null;
		}
		throw error;
	}
}

/**
 * Mengembalikan poin yang sempat dipakai saat checkout jika pesanan dibatalkan (atomik & idempoten via CTE + partial unique index).
 */
export async function refundOrderRedeemedPoints(
	db: Database,
	params: {
		orderId: string;
		orderCode: string;
		userId: string;
		pointsRedeemed: number;
	}
): Promise<boolean> {
	const cleanPoints = Math.max(0, Math.trunc(params.pointsRedeemed));
	if (cleanPoints <= 0) return false;

	const now = new Date();
	const description = `Pengembalian poin dari pesanan dibatalkan ${params.orderCode}`;

	try {
		const result = await db.execute(sql`
			WITH updated_user AS (
				UPDATE "user"
				SET "point_balance" = "point_balance" + ${cleanPoints},
					"updated_at" = ${now}
				WHERE "id" = ${params.userId}
					AND NOT EXISTS (
						SELECT 1 FROM "point_transactions"
						WHERE "order_id" = ${params.orderId}::uuid
							AND "type" = 'refund_cancel'
					)
				RETURNING "point_balance" AS new_balance
			),
			inserted_tx AS (
				INSERT INTO "point_transactions" (
					"user_id", "order_id", "order_code", "type", "points", "balance_after", "description"
				)
				SELECT
					${params.userId},
					${params.orderId}::uuid,
					${params.orderCode},
					'refund_cancel',
					${cleanPoints},
					updated_user.new_balance,
					${description}
				FROM updated_user
				RETURNING "id"
			)
			SELECT "id" FROM inserted_tx
		`);

		const rows = (result as { rows?: Array<{ id?: unknown }> }).rows ?? [];
		return rows.length > 0;
	} catch (error: unknown) {
		if (getPgErrorCode(error) === '23505') {
			return false;
		}
		throw error;
	}
}
