import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireSuperAdmin
} from '#lib/server/api/response';
import { processPointClaim } from '#lib/server/points';
import { adminUpdatePointClaimSchema, pointClaimIdParamSchema } from '#lib/schemas/points';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Owner / Super Admin yang dapat memproses pengajuan klaim poin.'
	);
	if (unauthorized) return unauthorized;

	const idCheck = pointClaimIdParamSchema.safeParse(params.id);
	if (!idCheck.success) {
		return apiError('ID pengajuan klaim tidak valid.', { status: 400 });
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = adminUpdatePointClaimSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data pemrosesan klaim poin tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const result = await processPointClaim(locals.db, {
		claimId: idCheck.data,
		status: validation.data.status,
		adminNote: validation.data.adminNote,
		adminUserId: locals.user!.id
	});

	if (!result.ok) {
		if (result.reason === 'not_found') {
			return apiError('Pengajuan klaim poin tidak ditemukan.', { status: 404 });
		}
		return apiError('Status klaim poin ini sudah final atau tidak dapat diubah ke status tersebut.', {
			status: 409
		});
	}

	const message =
		result.claim.status === 'rejected'
			? `Klaim ${result.claim.claimCode} ditolak & +${result.refundedPoints.toLocaleString('id-ID')} poin otomatis dikembalikan ke rekening penyewa.`
			: result.claim.status === 'fulfilled'
				? `Klaim ${result.claim.claimCode} ditandai selesai diserahkan.`
				: `Klaim ${result.claim.claimCode} disetujui dan sedang diproses.`;

	return apiSuccess(
		{
			claim: result.claim,
			refundedPoints: result.refundedPoints,
			newBalance: result.newBalance
		},
		{
			status: 200,
			message,
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
