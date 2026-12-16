import { count, desc } from 'drizzle-orm';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { pointTransactions, user } from '#lib/server/db/schema';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const [accounts, recentTransactions, txCountRows, settings] = await Promise.all([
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
		getCompanySettings(locals.db)
	]);

	return {
		accounts,
		recentTransactions,
		totalTransactionsCount: Number(txCountRows[0]?.total ?? 0),
		settings
	};
};
