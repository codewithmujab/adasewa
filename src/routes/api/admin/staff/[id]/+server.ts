import { eq } from 'drizzle-orm';
import { updateStaffSchema } from '#lib/schemas/profile';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireSuperAdmin
} from '#lib/server/api/response';
import { branches, user } from '#lib/server/db/schema';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Owner / Super Admin yang dapat mengubah penugasan staf.'
	);
	if (unauthorized) return unauthorized;

	const targetUserId = params.id?.trim();
	if (!targetUserId) {
		return apiError('ID pengguna tidak valid.', { status: 400 });
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = updateStaffSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data pembaruan peran staf tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	if (targetUserId === locals.user!.id && input.role !== 'admin') {
		return apiError('Anda tidak dapat mencabut hak Owner dari akun Anda sendiri.', { status: 400 });
	}

	if (input.role === 'branch_admin' && input.branchId) {
		const [branchRow] = await locals.db
			.select({ id: branches.id })
			.from(branches)
			.where(eq(branches.id, input.branchId))
			.limit(1);
		if (!branchRow) {
			return apiError('Cabang yang dipilih tidak ditemukan.', { status: 422 });
		}
	}

	const [updated] = await locals.db
		.update(user)
		.set({
			role: input.role,
			branchId: input.role === 'branch_admin' ? (input.branchId ?? null) : null,
			updatedAt: new Date()
		})
		.where(eq(user.id, targetUserId))
		.returning({
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
			branchId: user.branchId
		});

	if (!updated) {
		return apiError('Akun pengguna tidak ditemukan.', { status: 404 });
	}

	return apiSuccess(updated, {
		status: 200,
		message: `Peran akun ${updated.email} berhasil diperbarui.`,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};
