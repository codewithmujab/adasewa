import { error } from '@sveltejs/kit';
import { and, desc, eq, ne, sql } from 'drizzle-orm';
import { isSuperAdminRole } from '#lib/server/api/response';
import { blogPosts } from '#lib/server/db/schema';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const slug = params.slug.trim();
	const [post] = await locals.db
		.select()
		.from(blogPosts)
		.where(eq(blogPosts.slug, slug))
		.limit(1);

	const isOwner = Boolean(locals.user && locals.session && isSuperAdminRole(locals.user.role));

	if (!post || (!post.isPublished && !isOwner)) {
		error(404, 'Artikel blog tidak ditemukan.');
	}

	// Tambah viewCount secara atomik untuk artikel terbit (non-blocking agar tidak gagal render)
	let resolvedViewCount = post.viewCount;
	if (post.isPublished && !isOwner) {
		try {
			const [updated] = await locals.db
				.update(blogPosts)
				.set({ viewCount: sql`${blogPosts.viewCount} + 1` })
				.where(eq(blogPosts.id, post.id))
				.returning({ viewCount: blogPosts.viewCount });
			if (updated) {
				resolvedViewCount = updated.viewCount;
			}
		} catch {
			// Abaikan kegagalan hitung view agar halaman tetap tampil cepat
		}
	}

	// Ambil artikel terkait (prioritas kategori yang sama, fallback artikel terbaru lainnya)
	const sameCategoryPosts = await locals.db
		.select()
		.from(blogPosts)
		.where(
			and(
				eq(blogPosts.isPublished, true),
				eq(blogPosts.category, post.category),
				ne(blogPosts.id, post.id)
			)
		)
		.orderBy(desc(blogPosts.publishedAt), desc(blogPosts.createdAt))
		.limit(3);

	let relatedPosts = sameCategoryPosts;
	if (relatedPosts.length < 3) {
		const excludeIds = new Set([post.id, ...relatedPosts.map((p) => p.id)]);
		const fallbackPosts = await locals.db
			.select()
			.from(blogPosts)
			.where(and(eq(blogPosts.isPublished, true), ne(blogPosts.id, post.id)))
			.orderBy(desc(blogPosts.publishedAt), desc(blogPosts.createdAt))
			.limit(6);

		for (const candidate of fallbackPosts) {
			if (!excludeIds.has(candidate.id) && relatedPosts.length < 3) {
				excludeIds.add(candidate.id);
				relatedPosts = [...relatedPosts, candidate];
			}
		}
	}

	return {
		post: {
			...post,
			viewCount: resolvedViewCount
		},
		relatedPosts,
		isDraftPreview: !post.isPublished && isOwner,
		origin: url.origin
	};
};
