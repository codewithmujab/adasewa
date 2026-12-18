import { redirect } from '@sveltejs/kit';
import { desc } from 'drizzle-orm';
import { blogPosts } from '#lib/server/db/schema';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.user || locals.user.role !== 'admin') {
		redirect(303, '/portal-asw');
	}

	const posts = await locals.db
		.select()
		.from(blogPosts)
		.orderBy(desc(blogPosts.isFeatured), desc(blogPosts.publishedAt), desc(blogPosts.updatedAt));

	return {
		posts
	};
};
