import { eq } from 'drizzle-orm';
import { updateProfileSchema } from '#lib/schemas/profile';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireAuth
} from '#lib/server/api/response';
import { user } from '#lib/server/db/schema';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const [profile] = await locals.db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			phone: user.phone,
			emergencyPhone: user.emergencyPhone,
			deliveryRegion: user.deliveryRegion,
			deliveryAddress: user.deliveryAddress
		})
		.from(user)
		.where(eq(user.id, locals.user!.id))
		.limit(1);

	if (!profile) {
		return apiError('Profil pengguna tidak ditemukan.', { status: 404 });
	}

	return apiSuccess(profile, {
		status: 200,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};

export const PATCH: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = updateProfileSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data profil belum valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	const [updated] = await locals.db
		.update(user)
		.set({
			name: input.name,
			phone: input.phone ?? null,
			emergencyPhone: input.emergencyPhone ?? null,
			deliveryRegion: input.deliveryRegion ?? null,
			deliveryAddress: input.deliveryAddress ?? null,
			updatedAt: new Date()
		})
		.where(eq(user.id, locals.user!.id))
		.returning({
			id: user.id,
			name: user.name,
			email: user.email,
			phone: user.phone,
			emergencyPhone: user.emergencyPhone,
			deliveryRegion: user.deliveryRegion,
			deliveryAddress: user.deliveryAddress
		});

	if (!updated) {
		return apiError('Profil pengguna tidak ditemukan.', { status: 404 });
	}

	return apiSuccess(updated, {
		status: 200,
		message: 'Profil kontak & alamat Anda berhasil disimpan.',
		headers: { 'Cache-Control': 'private, no-store' }
	});
};
