import { and, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { escapeLikePattern } from '#lib/server/api/response';
import { blogPosts } from '#lib/server/db/schema';
import type { PageServerLoad } from './$types';

const PAGE_SIZE = 9;

export const load: PageServerLoad = async ({ locals, url }) => {
	const search = (url.searchParams.get('q') ?? '').trim().slice(0, 120);
	const category = (url.searchParams.get('kategori') ?? '').trim().slice(0, 100);
	const tag = (url.searchParams.get('tag') ?? '').trim().slice(0, 60);
	const rawPage = Number(url.searchParams.get('page') ?? '1');
	const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

	const conditions: SQL[] = [eq(blogPosts.isPublished, true)];

	if (category) {
		conditions.push(eq(blogPosts.category, category));
	}

	if (tag) {
		conditions.push(sql`${blogPosts.tags} @> ${JSON.stringify([tag])}::jsonb`);
	}

	if (search) {
		const pattern = `%${escapeLikePattern(search)}%`;
		const searchCondition = or(
			ilike(blogPosts.title, pattern),
			ilike(blogPosts.excerpt, pattern),
			ilike(blogPosts.category, pattern),
			ilike(blogPosts.focusKeyword, pattern)
		);
		if (searchCondition) {
			conditions.push(searchCondition);
		}
	}

	const whereClause = and(...conditions);
	const offset = (page - 1) * PAGE_SIZE;

	const [posts, totalResult, categoryRows] = await Promise.all([
		locals.db
			.select()
			.from(blogPosts)
			.where(whereClause)
			.orderBy(desc(blogPosts.isFeatured), desc(blogPosts.publishedAt), desc(blogPosts.createdAt))
			.limit(PAGE_SIZE)
			.offset(offset),
		locals.db.select({ total: count() }).from(blogPosts).where(whereClause),
		locals.db
			.select({
				category: blogPosts.category,
				total: count()
			})
			.from(blogPosts)
			.where(eq(blogPosts.isPublished, true))
			.groupBy(blogPosts.category)
			.orderBy(desc(count()))
	]);

	const total = Number(totalResult[0]?.total ?? 0);
	const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

	return {
		posts,
		categories: categoryRows.map((row) => ({
			name: row.category,
			count: Number(row.total)
		})),
		filters: {
			search,
			category,
			tag
		},
		pagination: {
			page,
			limit: PAGE_SIZE,
			total,
			totalPages
		},
		origin: url.origin
	};
};
