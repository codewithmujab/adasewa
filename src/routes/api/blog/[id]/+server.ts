import { and, eq, ne } from 'drizzle-orm';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	getPgErrorCode,
	isSuperAdminRole,
	parseJsonBody,
	requireSuperAdmin
} from '#lib/server/api/response';
import { blogPosts, type NewBlogPost } from '#lib/server/db/schema';
import { deleteR2ObjectsSafely } from '#lib/server/storage/r2';
import { blogIdParamSchema, slugify, updateBlogPostSchema } from '#lib/schemas/blog';
import { estimateReadingTimeMinutes } from '#lib/utils/blog';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals }) => {
	const idValidation = blogIdParamSchema.safeParse(params.id);
	if (!idValidation.success) {
		return apiError('ID artikel blog tidak valid.', {
			status: 400,
			errors: formatZodErrors(idValidation.error)
		});
	}

	const id = idValidation.data;
	const [post] = await locals.db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);

	const isOwner = Boolean(locals.user && locals.session && isSuperAdminRole(locals.user.role));
	if (!post || (!post.isPublished && !isOwner)) {
		return apiError('Artikel blog tidak ditemukan.', { status: 404 });
	}

	return apiSuccess(post, {
		status: 200,
		headers: {
			'Cache-Control': isOwner
				? 'private, no-store'
				: 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
		}
	});
};

export const PATCH: RequestHandler = async ({ params, request, locals, platform }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Admin Owner yang dapat mengubah artikel blog.'
	);
	if (unauthorized) {
		return unauthorized;
	}

	const idValidation = blogIdParamSchema.safeParse(params.id);
	if (!idValidation.success) {
		return apiError('ID artikel blog tidak valid.', {
			status: 400,
			errors: formatZodErrors(idValidation.error)
		});
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) {
		return parsedBody.response;
	}

	const validation = updateBlogPostSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Validasi pembaruan artikel blog gagal.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const id = idValidation.data;
	const [existing] = await locals.db
		.select()
		.from(blogPosts)
		.where(eq(blogPosts.id, id))
		.limit(1);

	if (!existing) {
		return apiError('Artikel blog tidak ditemukan.', { status: 404 });
	}

	const input = validation.data;
	const updatePayload: Partial<NewBlogPost> = {
		updatedAt: new Date()
	};

	if (input.title !== undefined) updatePayload.title = input.title;
	if (input.excerpt !== undefined) updatePayload.excerpt = input.excerpt;
	if (input.content !== undefined) {
		updatePayload.content = input.content;
		updatePayload.readingTimeMinutes = estimateReadingTimeMinutes(input.content);
	}
	if (input.category !== undefined) updatePayload.category = input.category;
	if (input.tags !== undefined) updatePayload.tags = input.tags;
	if (input.authorName !== undefined) updatePayload.authorName = input.authorName;
	if (input.coverImageKey !== undefined) updatePayload.coverImageKey = input.coverImageKey;
	if (input.coverImageUrl !== undefined) updatePayload.coverImageUrl = input.coverImageUrl;
	if (input.coverImageAlt !== undefined) updatePayload.coverImageAlt = input.coverImageAlt;
	if (input.metaTitle !== undefined) updatePayload.metaTitle = input.metaTitle;
	if (input.metaDescription !== undefined) updatePayload.metaDescription = input.metaDescription;
	if (input.focusKeyword !== undefined) updatePayload.focusKeyword = input.focusKeyword;
	if (input.isFeatured !== undefined) updatePayload.isFeatured = input.isFeatured;

	if (input.slug !== undefined) {
		const normalizedSlug = slugify(input.slug, 220);
		if (normalizedSlug.length < 2) {
			return apiError('Slug tidak valid.', {
				status: 422,
				errors: { slug: ['Slug minimal 2 karakter valid.'] }
			});
		}

		const slugConflict = await locals.db
			.select({ id: blogPosts.id })
			.from(blogPosts)
			.where(and(eq(blogPosts.slug, normalizedSlug), ne(blogPosts.id, id)))
			.limit(1);

		if (slugConflict.length > 0) {
			return apiError('Slug artikel sudah digunakan oleh artikel lain.', {
				status: 409,
				errors: { slug: ['Slug URL ini sudah terdaftar, silakan gunakan slug lain.'] }
			});
		}
		updatePayload.slug = normalizedSlug;
	}

	if (input.isPublished !== undefined) {
		updatePayload.isPublished = input.isPublished;
		if (input.isPublished && !existing.publishedAt && input.publishedAt === undefined) {
			updatePayload.publishedAt = new Date();
		}
	}

	if (input.publishedAt !== undefined) {
		updatePayload.publishedAt = input.publishedAt;
	}

	try {
		const [updated] = await locals.db
			.update(blogPosts)
			.set(updatePayload)
			.where(eq(blogPosts.id, id))
			.returning();

		if (
			input.coverImageKey !== undefined &&
			existing.coverImageKey &&
			existing.coverImageKey !== input.coverImageKey
		) {
			await deleteR2ObjectsSafely(platform, [existing.coverImageKey]);
		}

		return apiSuccess(updated, {
			status: 200,
			message: 'Artikel blog berhasil diperbarui.',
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

export const DELETE: RequestHandler = async ({ params, locals, platform }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Admin Owner yang dapat menghapus artikel blog.'
	);
	if (unauthorized) {
		return unauthorized;
	}

	const idValidation = blogIdParamSchema.safeParse(params.id);
	if (!idValidation.success) {
		return apiError('ID artikel blog tidak valid.', {
			status: 400,
			errors: formatZodErrors(idValidation.error)
		});
	}

	const id = idValidation.data;
	const [deleted] = await locals.db
		.delete(blogPosts)
		.where(eq(blogPosts.id, id))
		.returning({
			id: blogPosts.id,
			coverImageKey: blogPosts.coverImageKey
		});

	if (!deleted) {
		return apiError('Artikel blog tidak ditemukan.', { status: 404 });
	}

	if (deleted.coverImageKey) {
		await deleteR2ObjectsSafely(platform, [deleted.coverImageKey]);
	}

	return apiSuccess(
		{ id: deleted.id },
		{
			status: 200,
			message: 'Artikel blog berhasil dihapus.',
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
