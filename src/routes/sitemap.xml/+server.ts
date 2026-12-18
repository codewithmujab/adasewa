import { desc, eq } from 'drizzle-orm';
import { blogPosts, portfolios, rentalItems, services } from '#lib/server/db/schema';
import type { RequestHandler } from './$types';

interface SitemapEntry {
	loc: string;
	lastmod?: string;
	changefreq: 'daily' | 'weekly' | 'monthly';
	priority: string;
}

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

export const GET: RequestHandler = async ({ locals, url }) => {
	const origin = url.origin;

	const [publishedPosts, publishedItems, publishedServices, publishedPortfolios] =
		await Promise.all([
			locals.db
				.select({
					slug: blogPosts.slug,
					updatedAt: blogPosts.updatedAt,
					publishedAt: blogPosts.publishedAt
				})
				.from(blogPosts)
				.where(eq(blogPosts.isPublished, true))
				.orderBy(desc(blogPosts.publishedAt), desc(blogPosts.updatedAt)),
			locals.db
				.select({
					slug: rentalItems.slug,
					updatedAt: rentalItems.updatedAt
				})
				.from(rentalItems)
				.where(eq(rentalItems.isPublished, true)),
			locals.db
				.select({
					slug: services.slug,
					updatedAt: services.updatedAt
				})
				.from(services)
				.where(eq(services.isPublished, true)),
			locals.db
				.select({
					slug: portfolios.slug,
					updatedAt: portfolios.updatedAt
				})
				.from(portfolios)
				.where(eq(portfolios.isPublished, true))
		]);

	const entries: SitemapEntry[] = [
		{ loc: `${origin}/`, changefreq: 'daily', priority: '1.0' },
		{ loc: `${origin}/katalog`, changefreq: 'daily', priority: '0.9' },
		{ loc: `${origin}/blog`, changefreq: 'daily', priority: '0.9' },
		{ loc: `${origin}/services`, changefreq: 'weekly', priority: '0.7' },
		{ loc: `${origin}/portfolios`, changefreq: 'weekly', priority: '0.7' },
		{ loc: `${origin}/about`, changefreq: 'monthly', priority: '0.6' }
	];

	for (const post of publishedPosts) {
		const mod = post.updatedAt ?? post.publishedAt;
		entries.push({
			loc: `${origin}/blog/${post.slug}`,
			lastmod: mod ? new Date(mod).toISOString() : undefined,
			changefreq: 'weekly',
			priority: '0.85'
		});
	}

	for (const item of publishedItems) {
		entries.push({
			loc: `${origin}/katalog/${item.slug}`,
			lastmod: item.updatedAt ? new Date(item.updatedAt).toISOString() : undefined,
			changefreq: 'weekly',
			priority: '0.8'
		});
	}

	for (const svc of publishedServices) {
		entries.push({
			loc: `${origin}/services/${svc.slug}`,
			lastmod: svc.updatedAt ? new Date(svc.updatedAt).toISOString() : undefined,
			changefreq: 'monthly',
			priority: '0.6'
		});
	}

	for (const pf of publishedPortfolios) {
		entries.push({
			loc: `${origin}/portfolios/${pf.slug}`,
			lastmod: pf.updatedAt ? new Date(pf.updatedAt).toISOString() : undefined,
			changefreq: 'monthly',
			priority: '0.6'
		});
	}

	const xml = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...entries.map((entry) => {
			const parts = [
				`  <url>`,
				`    <loc>${escapeXml(entry.loc)}</loc>`,
				...(entry.lastmod ? [`    <lastmod>${entry.lastmod}</lastmod>`] : []),
				`    <changefreq>${entry.changefreq}</changefreq>`,
				`    <priority>${entry.priority}</priority>`,
				`  </url>`
			];
			return parts.join('\n');
		}),
		'</urlset>'
	].join('\n');

	return new Response(xml, {
		status: 200,
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
			'Cache-Control': 'public, max-age=300, s-maxage=900, stale-while-revalidate=1800'
		}
	});
};
