import { and, eq, inArray, sql } from 'drizzle-orm';
import { getPgErrorCode } from '#lib/server/api/response';
import type { Database } from '#lib/server/db';
import {
	pointClaims,
	pointTransactions,
	rentalOrders,
	user,
	type CmsPointClaimTier,
	type PointClaim,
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
		type:
			| 'earn_return'
			| 'redeem_checkout'
			| 'refund_cancel'
			| 'admin_adjust'
			| 'claim_reward'
			| 'refund_claim';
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

function generatePointClaimCode(): string {
	const now = new Date();
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: 'Asia/Jakarta',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	})
		.format(now)
		.replace(/-/g, '');
	const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	let rand = '';
	const bytes = new Uint8Array(4);
	crypto.getRandomValues(bytes);
	for (const b of bytes) {
		rand += chars[b % chars.length];
	}
	return `KLM-${parts}-${rand}`;
}

/**
 * Mengajukan klaim hadiah poin berjenjang (Klaim 1/2/3) secara atomik:
 * cek saldo >= pointsRequired, potong saldo, catat klaim, dan catat mutasi poin dalam satu CTE.
 */
export async function createPointClaim(
	db: Database,
	params: {
		userId: string;
		tier: CmsPointClaimTier;
		customerNote?: string | null;
	}
): Promise<{ claim: PointClaim; newBalance: number } | null> {
	const pointsCost = Math.max(1, Math.trunc(params.tier.pointsRequired));
	const now = new Date();
	const claimCode = generatePointClaimCode();
	const description = `Pengajuan ${params.tier.label}: ${params.tier.rewardTitle} (${claimCode})`;

	const result = await db.execute(sql`
		WITH updated_user AS (
			UPDATE "user"
			SET "point_balance" = "point_balance" - ${pointsCost},
				"updated_at" = ${now}
			WHERE "id" = ${params.userId}
				AND "point_balance" >= ${pointsCost}
			RETURNING "point_balance" AS new_balance
		),
		inserted_claim AS (
			INSERT INTO "point_claims" (
				"claim_code",
				"user_id",
				"tier_key",
				"tier_label",
				"reward_title",
				"reward_description",
				"points_cost",
				"status",
				"customer_note",
				"created_at",
				"updated_at"
			)
			SELECT
				${claimCode},
				${params.userId},
				${params.tier.tierKey},
				${params.tier.label},
				${params.tier.rewardTitle},
				${params.tier.rewardDescription},
				${pointsCost},
				'pending',
				${params.customerNote ?? null},
				${now},
				${now}
			FROM updated_user
			RETURNING "id"
		),
		inserted_tx AS (
			INSERT INTO "point_transactions" (
				"user_id", "type", "points", "balance_after", "description"
			)
			SELECT
				${params.userId},
				'claim_reward',
				${-pointsCost},
				updated_user.new_balance,
				${description}
			FROM updated_user
			JOIN inserted_claim ON true
			RETURNING "id"
		)
		SELECT
			inserted_claim.id AS claim_id,
			updated_user.new_balance AS new_balance
		FROM updated_user
		JOIN inserted_claim ON true
		JOIN inserted_tx ON true
	`);

	const rows =
		(result as { rows?: Array<{ claim_id?: string; new_balance?: unknown }> }).rows ?? [];
	const first = rows[0];
	if (!first?.claim_id) {
		return null;
	}

	const [claim] = await db
		.select()
		.from(pointClaims)
		.where(eq(pointClaims.id, first.claim_id))
		.limit(1);

	if (!claim) return null;

	return {
		claim,
		newBalance: Number(first.new_balance ?? 0)
	};
}

/**
 * Memproses status klaim poin oleh Super Admin.
 * Bila ditolak (`rejected`), poin otomatis dikembalikan secara atomik & idempoten.
 */
export async function processPointClaim(
	db: Database,
	params: {
		claimId: string;
		status: 'approved' | 'fulfilled' | 'rejected';
		adminNote?: string | null;
		adminUserId: string;
	}
): Promise<
	| { ok: true; claim: PointClaim; refundedPoints: number; newBalance?: number }
	| { ok: false; reason: 'not_found' | 'invalid_transition' }
> {
	const [existing] = await db
		.select()
		.from(pointClaims)
		.where(eq(pointClaims.id, params.claimId))
		.limit(1);

	if (!existing) {
		return { ok: false, reason: 'not_found' };
	}

	if (existing.status === 'fulfilled' || existing.status === 'rejected') {
		return { ok: false, reason: 'invalid_transition' };
	}

	if (params.status === 'approved' && existing.status !== 'pending') {
		return { ok: false, reason: 'invalid_transition' };
	}

	const now = new Date();
	const nextNote = params.adminNote !== undefined ? params.adminNote : existing.adminNote;

	if (params.status === 'rejected') {
		const refundDescription = `Pengembalian poin dari penolakan ${existing.tierLabel} (${existing.claimCode})`;
		const result = await db.execute(sql`
			WITH rejected_claim AS (
				UPDATE "point_claims"
				SET "status" = 'rejected',
					"admin_note" = ${nextNote ?? null},
					"processed_by" = ${params.adminUserId},
					"processed_at" = ${now},
					"refunded_at" = ${now},
					"updated_at" = ${now}
				WHERE "id" = ${params.claimId}::uuid
					AND "status" IN ('pending', 'approved')
					AND "refunded_at" IS NULL
				RETURNING "id", "user_id", "points_cost"
			),
			updated_user AS (
				UPDATE "user"
				SET "point_balance" = "point_balance" + rejected_claim.points_cost,
					"updated_at" = ${now}
				FROM rejected_claim
				WHERE "user"."id" = rejected_claim.user_id
				RETURNING "user"."point_balance" AS new_balance, rejected_claim.points_cost AS refunded
			),
			inserted_tx AS (
				INSERT INTO "point_transactions" (
					"user_id", "type", "points", "balance_after", "description"
				)
				SELECT
					rejected_claim.user_id,
					'refund_claim',
					rejected_claim.points_cost,
					updated_user.new_balance,
					${refundDescription}
				FROM rejected_claim
				JOIN updated_user ON true
				RETURNING "id"
			)
			SELECT
				updated_user.new_balance AS new_balance,
				updated_user.refunded AS refunded
			FROM updated_user
			JOIN inserted_tx ON true
		`);

		const rows =
			(result as { rows?: Array<{ new_balance?: unknown; refunded?: unknown }> }).rows ?? [];
		const first = rows[0];
		if (!first) {
			return { ok: false, reason: 'invalid_transition' };
		}

		const [updatedClaim] = await db
			.select()
			.from(pointClaims)
			.where(eq(pointClaims.id, params.claimId))
			.limit(1);

		if (!updatedClaim) {
			return { ok: false, reason: 'not_found' };
		}

		return {
			ok: true,
			claim: updatedClaim,
			refundedPoints: Number(first.refunded ?? existing.pointsCost),
			newBalance: Number(first.new_balance ?? 0)
		};
	}

	const allowedPrev = params.status === 'approved' ? ['pending'] : ['pending', 'approved'];
	const [updatedClaim] = await db
		.update(pointClaims)
		.set({
			status: params.status,
			adminNote: nextNote ?? null,
			processedBy: params.adminUserId,
			processedAt: now,
			updatedAt: now
		})
		.where(and(eq(pointClaims.id, params.claimId), inArray(pointClaims.status, allowedPrev)))
		.returning();

	if (!updatedClaim) {
		return { ok: false, reason: 'invalid_transition' };
	}

	return {
		ok: true,
		claim: updatedClaim,
		refundedPoints: 0
	};
}
