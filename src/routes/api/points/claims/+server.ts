import { desc, eq } from 'drizzle-orm';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireAuth
} from '#lib/server/api/response';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { pointClaims } from '#lib/server/db/schema';
import { createPointClaim, getUserPointBalance } from '#lib/server/points';
import { checkRateLimit, getClientIp } from '#lib/server/rate-limit';
import { createPointClaimSchema } from '#lib/schemas/points';
import { resolvePointRules } from '#lib/utils/cms';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const claims = await locals.db
		.select()
		.from(pointClaims)
		.where(eq(pointClaims.userId, locals.user!.id))
		.orderBy(desc(pointClaims.createdAt))
		.limit(50);

	return apiSuccess(claims, {
		status: 200,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const currentUser = locals.user!;
	const rate = checkRateLimit(`point-claim:${currentUser.id}:${getClientIp(request)}`, 10, 60_000);
	if (!rate.allowed) {
		return apiError(
			`Terlalu banyak percobaan klaim poin. Coba lagi dalam ${rate.retryAfterSec} detik.`,
			{
				status: 429,
				headers: {
					'Cache-Control': 'private, no-store',
					'Retry-After': String(rate.retryAfterSec)
				}
			}
		);
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = createPointClaimSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data pengajuan klaim poin tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const settings = await getCompanySettings(locals.db);
	const pointRules = resolvePointRules(settings);
	const tier = pointRules.claimTiers.find((t) => t.tierKey === validation.data.tierKey);
	if (!tier) {
		return apiError('Tier klaim poin tidak ditemukan.', { status: 404 });
	}

	const result = await createPointClaim(locals.db, {
		userId: currentUser.id,
		tier,
		customerNote: validation.data.customerNote
	});

	if (!result) {
		const balance = await getUserPointBalance(locals.db, currentUser.id);
		return apiError(
			`Saldo poin Anda (${balance.toLocaleString('id-ID')} poin) belum mencukupi untuk ${tier.label} (${tier.pointsRequired.toLocaleString('id-ID')} poin).`,
			{ status: 409 }
		);
	}

	return apiSuccess(
		{
			claim: result.claim,
			newBalance: result.newBalance
		},
		{
			status: 201,
			message: `Pengajuan ${tier.label} (${tier.pointsRequired.toLocaleString('id-ID')} poin) berhasil dikirim dan menunggu proses admin.`,
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
