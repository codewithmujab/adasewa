import { redirect } from '@sveltejs/kit';
import { asc } from 'drizzle-orm';
import {
	buildBranchAnnualPerformance,
	getBranchAnnualPerformanceMap
} from '#lib/server/branches';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { branches } from '#lib/server/db/schema';
import { getCurrentWibYear } from '#lib/utils/branch-level';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, setHeaders, url }) => {
	setHeaders({ 'Cache-Control': 'private, no-store' });

	if (!locals.user || !locals.session) {
		const redirectTo = encodeURIComponent(`${url.pathname}${url.search}`);
		redirect(303, `/login?redirectTo=${redirectTo}`);
	}

	const role = locals.user.role ?? 'customer';
	if (role !== 'admin' && role !== 'branch_admin') {
		redirect(303, '/akun');
	}

	const ownerOnlyPaths = [
		'/portal-asw/payment',
		'/portal-asw/settings',
		'/portal-asw/services',
		'/portal-asw/portfolios',
		'/portal-asw/points',
		'/portal-asw/blog'
	];
	if (
		role === 'branch_admin' &&
		ownerOnlyPaths.some((p) => url.pathname === p || url.pathname.startsWith(`${p}/`))
	) {
		redirect(303, '/portal-asw');
	}

	const userBranchId = locals.user.branchId ?? null;
	const currentYear = getCurrentWibYear();

	const [settings, allBranches, branchPerfMap] = await Promise.all([
		getCompanySettings(locals.db),
		locals.db
			.select()
			.from(branches)
			.orderBy(asc(branches.sortOrder), asc(branches.name)),
		role === 'branch_admin' && userBranchId
			? getBranchAnnualPerformanceMap(locals.db, currentYear, userBranchId)
			: Promise.resolve(null)
	]);

	const assignedBranch = userBranchId
		? (allBranches.find((b) => b.id === userBranchId) ?? null)
		: null;
	const assignedBranchPerformance =
		role === 'branch_admin' && userBranchId && branchPerfMap
			? buildBranchAnnualPerformance(userBranchId, currentYear, branchPerfMap)
			: null;

	return {
		user: {
			id: locals.user.id,
			name: locals.user.name,
			email: locals.user.email,
			role,
			branchId: userBranchId
		},
		isSuperAdmin: role === 'admin',
		assignedBranch,
		assignedBranchPerformance,
		branches: allBranches,
		companyName: settings.companyName,
		logoUrl: settings.logoUrl || '/logo-adasewa.jpg'
	};
};
