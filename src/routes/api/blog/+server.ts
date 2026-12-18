import { and, count, desc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import {
	apiError,
	apiSuccess,
	escapeLikePattern,
	formatZodErrors,
	getPgErrorCode,
	isSuperAdminRole,
	parseJsonBody,
	requireSuperAdmin
} from '#lib/server/api/response';
import { blogPosts, type BlogPost } from '#lib/server/db/schema';
import { blogListQuerySchema, createBlogPostSchema, slugify } from '#lib/schemas/blog';
import type { PaginatedData } from '#lib/types/api';
import { estimateReadingTimeMinutes } from '#lib/utils/blog';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, locals }) => {
	const rawQuery = {
		page: url.searchParams.get('page') ?? undefined,
		limit: url.searchParams.get('limit') ?? undefined,
		search: url.searchParams.get('search') ?? undefined,
		category: url.searchParams.get('category') ?? undefined,
		tag: url.searchParams.get('tag') ?? undefined,
		featured: url.searchParams.get('featured') ?? undefined,
		includeUnpublished: url.searchParams.get('includeUnpublished') ?? undefined
	};

	const parsedQuery = blogListQuerySchema.safeParse(rawQuery);
	if (!parsedQuery.success) {
		return apiError('Parameter query blog tidak valid.', {
			status: 400,
			errors: formatZodErrors(parsedQuery.error)
		});
	}

	const { page, limit, search, category, tag, featured, includeUnpublished } = parsedQuery.data;
	const isOwner = Boolean(locals.user && locals.session && isSuperAdminRole(locals.user.role));

	if (includeUnpublished && !isOwner) {
		return apiError('Akses ditolak. Hanya Admin Owner yang dapat melihat artikel draft.', {
			status: locals.user && locals.session ? 403 : 401,
			headers: { 'Cache-Control': 'private, no-store' }
		});
	}

	const conditions: SQL[] = [];

	if (!includeUnpublished) {
		conditions.push(eq(blogPosts.isPublished, true));
	}

	if (featured !== undefined) {
		conditions.push(eq(blogPosts.isFeatured, featured));
	}

	if (category && category.length > 0) {
		conditions.push(eq(blogPosts.category, category));
	}

	if (tag && tag.length > 0) {
		conditions.push(sql`${blogPosts.tags} @> ${JSON.stringify([tag])}::jsonb`);
	}

	if (search && search.length > 0) {
		const pattern = `%${escapeLikePattern(search)}%`;
		const searchCondition = or(
			ilike(blogPosts.title, pattern),
			ilike(blogPosts.excerpt, pattern),
			ilike(blogPosts.category, pattern),
			ilike(blogPosts.slug, pattern),
			ilike(blogPosts.focusKeyword, pattern)
		);
		if (searchCondition) {
			conditions.push(searchCondition);
		}
	}

	const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
	const offset = (page - 1) * limit;

	const [items, totalResult] = await Promise.all([
		locals.db
			.select()
			.from(blogPosts)
			.where(whereClause)
			.orderBy(desc(blogPosts.isFeatured), desc(blogPosts.publishedAt), desc(blogPosts.createdAt))
			.limit(limit)
			.offset(offset),
		locals.db.select({ total: count() }).from(blogPosts).where(whereClause)
	]);

	const total = Number(totalResult[0]?.total ?? 0);
	const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

	const payload: PaginatedData<BlogPost> = {
		items,
		meta: {
			page,
			limit,
			total,
			totalPages
		}
	};

	const cacheControl =
		isOwner || includeUnpublished
			? 'private, no-store'
			: 'public, max-age=60, s-maxage=300, stale-while-revalidate=600';

	return apiSuccess(payload, {
		status: 200,
		headers: { 'Cache-Control': cacheControl }
	});
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Admin Owner yang dapat membuat artikel blog.'
	);
	if (unauthorized) {
		return unauthorized;
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) {
		return parsedBody.response;
	}

	const validation = createBlogPostSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Validasi data artikel blog gagal.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	const resolvedSlug = input.slug ? slugify(input.slug, 220) : slugify(input.title, 220);

	if (resolvedSlug.length < 2) {
		return apiError('Slug artikel tidak dapat dibuat dari judul yang diberikan.', {
			status: 422,
			errors: {
				slug: ['Masukkan slug URL yang valid (minimal 2 karakter).']
			}
		});
	}

	const existingSlug = await locals.db
		.select({ id: blogPosts.id })
		.from(blogPosts)
		.where(eq(blogPosts.slug, resolvedSlug))
		.limit(1);

	if (existingSlug.length > 0) {
		return apiError('Slug artikel sudah digunakan. Silakan pilih slug lain.', {
			status: 409,
			errors: {
				slug: ['Slug URL ini sudah terdaftar pada artikel lain.']
			}
		});
	}

	const readingTimeMinutes = estimateReadingTimeMinutes(input.content);
	const resolvedPublishedAt = input.isPublished
		? (input.publishedAt ?? new Date())
		: (input.publishedAt ?? null);

	try {
		const [created] = await locals.db
			.insert(blogPosts)
			.values({
				title: input.title,
				slug: resolvedSlug,
				excerpt: input.excerpt,
				content: input.content,
				category: input.category,
				tags: input.tags,
				authorName: input.authorName || locals.user?.name || 'Tim ADASEWA',
				authorId: locals.user?.id ?? null,
				coverImageKey: input.coverImageKey ?? null,
				coverImageUrl: input.coverImageUrl ?? null,
				coverImageAlt: input.coverImageAlt ?? null,
				metaTitle: input.metaTitle ?? null,
				metaDescription: input.metaDescription ?? null,
				focusKeyword: input.focusKeyword ?? null,
				readingTimeMinutes,
				isFeatured: input.isFeatured,
				isPublished: input.isPublished,
				publishedAt: resolvedPublishedAt
			})
			.returning();

		return apiSuccess(created, {
			status: 201,
			message: input.isPublished
				? 'Artikel blog berhasil diterbitkan.'
				: 'Draft artikel blog berhasil disimpan.',
			headers: { 'Cache-Control': 'private, no-store' }
		});
	} catch (err) {
		if (getPgErrorCode(err) === '23505') {
			return apiError('Slug artikel sudah digunakan.', {
				status: 409,
				errors: { slug: ['Slug URL ini sudah terdaftar pada artikel lain.'] }
			});
		}
		throw err;
	}
};
