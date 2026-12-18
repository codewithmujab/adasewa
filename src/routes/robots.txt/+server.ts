import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const origin = url.origin;
	const body = [
		'User-agent: *',
		'Allow: /',
		'Disallow: /portal-asw',
		'Disallow: /api/',
		'Disallow: /akun',
		'Disallow: /checkout',
		'Disallow: /keranjang',
		'Disallow: /login',
		'',
		`Sitemap: ${origin}/sitemap.xml`
	].join('\n');

	return new Response(body, {
		status: 200,
		headers: {
			'Content-Type': 'text/plain; charset=utf-8',
			'Cache-Control': 'public, max-age=3600, s-maxage=86400'
		}
	});
};
