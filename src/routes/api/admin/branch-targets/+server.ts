import { asc, eq } from 'drizzle-orm';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireAdmin,
	requireSuperAdmin
} from '#lib/server/api/response';
import {
	buildBranchAnnualPerformance,
	getBranchAnnualPerformanceMap,
	upsertBranchIncomeTarget
} from '#lib/server/branches';
import { branches } from '#lib/server/db/schema';
import { upsertBranchIncomeTargetSchema } from '#lib/schemas/branch';
import { getCurrentWibYear } from '#lib/utils/branch-level';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, locals }) => {
	const unauthorized = requireAdmin(locals);
	if (unauthorized) return unauthorized;

	const currentUser = locals.user!;
	const isSuperAdmin = currentUser.role === 'admin';
	const scopedBranchId = !isSuperAdmin ? (currentUser.branchId ?? null) : null;

	const rawYear = Number(url.searchParams.get('year'));
	const year =
		Number.isInteger(rawYear) && rawYear >= 2020 && rawYear <= 2100
			? rawYear
			: getCurrentWibYear();

	if (!isSuperAdmin && !scopedBranchId) {
		return apiSuccess(
			{ year, branches: [] },
			{ status: 200, headers: { 'Cache-Control': 'private, no-store' } }
		);
	}

	const [branchRows, perfMap] = await Promise.all([
		isSuperAdmin
			? locals.db.select().from(branches).orderBy(asc(branches.sortOrder), asc(branches.name))
			: locals.db.select().from(branches).where(eq(branches.id, scopedBranchId!)),
		getBranchAnnualPerformanceMap(locals.db, year, scopedBranchId)
	]);

	return apiSuccess(
		{
			year,
			branches: branchRows.map((branch) => ({
				id: branch.id,
				code: branch.code,
				name: branch.name,
				city: branch.city,
				performance: buildBranchAnnualPerformance(branch.id, year, perfMap)
			}))
		},
		{
			status: 200,
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};

export const PUT: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Owner / Super Admin yang dapat mengatur Target Income Cabang.'
	);
	if (unauthorized) return unauthorized;

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = upsertBranchIncomeTargetSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data target income cabang tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const { branchId, year, targetAmount, notes } = validation.data;

	const [branch] = await locals.db
		.select({ id: branches.id, name: branches.name })
		.from(branches)
		.where(eq(branches.id, branchId))
		.limit(1);

	if (!branch) {
		return apiError('Cabang tidak ditemukan.', { status: 404 });
	}

	const saved = await upsertBranchIncomeTarget(locals.db, {
		branchId,
		year,
		targetAmount,
		notes,
		updatedBy: locals.user!.id
	});

	const perfMap = await getBranchAnnualPerformanceMap(locals.db, year, branchId);
	const performance = buildBranchAnnualPerformance(branchId, year, perfMap);

	return apiSuccess(
		{
			target: saved,
			performance
		},
		{
			status: 200,
			message: `Target income ${branch.name} tahun ${year} berhasil disimpan.`,
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
