import { asc, eq } from 'drizzle-orm';
import { getActiveBranches } from '#lib/server/branches';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { rentalCategories, user } from '#lib/server/db/schema';
import { resolveCmsConfig } from '#lib/utils/cms';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, setHeaders, url }) => {
	const isAuthenticated = Boolean(locals.user && locals.session);
	const isPrivateRoute =
		url.pathname === '/checkout' ||
		url.pathname === '/keranjang' ||
		url.pathname === '/akun' ||
		url.pathname.startsWith('/akun/');

	setHeaders({
		'Cache-Control':
			isAuthenticated || isPrivateRoute
				? 'private, no-store'
				: 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
	});

	const [settings, activeBranches, footerCategories, userRow] = await Promise.all([
		getCompanySettings(locals.db),
		getActiveBranches(locals.db),
		locals.db
			.select({
				id: rentalCategories.id,
				name: rentalCategories.name,
				slug: rentalCategories.slug
			})
			.from(rentalCategories)
			.where(eq(rentalCategories.isPublished, true))
			.orderBy(asc(rentalCategories.sortOrder), asc(rentalCategories.name))
			.limit(6),
		locals.user
			? locals.db
					.select({
						pointBalance: user.pointBalance,
						phone: user.phone,
						emergencyPhone: user.emergencyPhone,
						deliveryRegion: user.deliveryRegion,
						deliveryAddress: user.deliveryAddress
					})
					.from(user)
					.where(eq(user.id, locals.user.id))
					.limit(1)
					.then((rows) => rows[0] ?? null)
			: Promise.resolve(null)
	]);

	const cmsConfig = resolveCmsConfig(settings);

	return {
		settings,
		cmsConfig,
		branches: activeBranches,
		footerCategories,
		isAuthenticated,
		currentUser: locals.user
			? {
					id: locals.user.id,
					name: locals.user.name,
					email: locals.user.email,
					role: locals.user.role ?? 'customer',
					branchId: locals.user.branchId ?? null,
					pointBalance: userRow?.pointBalance ?? 0,
					phone: userRow?.phone ?? null,
					emergencyPhone: userRow?.emergencyPhone ?? null,
					deliveryRegion: userRow?.deliveryRegion ?? null,
					deliveryAddress: userRow?.deliveryAddress ?? null
				}
			: null
	};
};
