import { count, desc, eq } from 'drizzle-orm';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { pointClaims, pointTransactions, user } from '#lib/server/db/schema';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const [accounts, recentTransactions, txCountRows, settings, claimsRows] = await Promise.all([
		locals.db
			.select({
				id: user.id,
				name: user.name,
				email: user.email,
				role: user.role,
				pointBalance: user.pointBalance,
				createdAt: user.createdAt
			})
			.from(user)
			.orderBy(desc(user.pointBalance), desc(user.createdAt)),
		locals.db
			.select()
			.from(pointTransactions)
			.orderBy(desc(pointTransactions.createdAt))
			.limit(80),
		locals.db.select({ total: count() }).from(pointTransactions),
		getCompanySettings(locals.db),
		locals.db
			.select({
				id: pointClaims.id,
				claimCode: pointClaims.claimCode,
				userId: pointClaims.userId,
				customerName: user.name,
				customerEmail: user.email,
				tierKey: pointClaims.tierKey,
				tierLabel: pointClaims.tierLabel,
				rewardTitle: pointClaims.rewardTitle,
				rewardDescription: pointClaims.rewardDescription,
				pointsCost: pointClaims.pointsCost,
				status: pointClaims.status,
				customerNote: pointClaims.customerNote,
				adminNote: pointClaims.adminNote,
				processedAt: pointClaims.processedAt,
				createdAt: pointClaims.createdAt
			})
			.from(pointClaims)
			.innerJoin(user, eq(pointClaims.userId, user.id))
			.orderBy(desc(pointClaims.createdAt))
			.limit(100)
	]);

	return {
		accounts,
		recentTransactions,
		totalTransactionsCount: Number(txCountRows[0]?.total ?? 0),
		claims: claimsRows,
		settings
	};
};
