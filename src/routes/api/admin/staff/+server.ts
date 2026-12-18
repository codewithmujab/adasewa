import { BETTER_AUTH_SECRET, BETTER_AUTH_URL } from '$app/env/private';
import { desc, eq, inArray } from 'drizzle-orm';
import { createStaffSchema } from '#lib/schemas/profile';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireSuperAdmin
} from '#lib/server/api/response';
import { createAuthWithoutCookies } from '#lib/server/auth';
import { branches, user } from '#lib/server/db/schema';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
	const unauthorized = requireSuperAdmin(locals);
	if (unauthorized) return unauthorized;

	const staff = await locals.db
		.select({
			id: user.id,
			name: user.name,
			email: user.email,
			role: user.role,
			branchId: user.branchId,
			createdAt: user.createdAt
		})
		.from(user)
		.where(inArray(user.role, ['admin', 'branch_admin']))
		.orderBy(desc(user.createdAt));

	return apiSuccess(staff, {
		status: 200,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Owner / Super Admin yang dapat menambah akun staf / admin cabang.'
	);
	if (unauthorized) return unauthorized;

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = createStaffSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data akun staf tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	const normalizedEmail = input.email.toLowerCase();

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

	const [existingUser] = await locals.db
		.select({ id: user.id, email: user.email })
		.from(user)
		.where(eq(user.email, normalizedEmail))
		.limit(1);

	if (existingUser) {
		return apiError('Email tersebut sudah terdaftar. Gunakan email lain atau ubah peran akun yang ada.', {
			status: 409,
			errors: { email: ['Email sudah terdaftar di sistem.'] }
		});
	}

	try {
		// Buat akun staf melalui Better Auth tanpa mengubah cookie sesi Owner
		const isolatedAuth = createAuthWithoutCookies(locals.db, {
			BETTER_AUTH_SECRET: BETTER_AUTH_SECRET || '',
			BETTER_AUTH_URL: BETTER_AUTH_URL?.trim() || url.origin
		});
		await isolatedAuth.api.signUpEmail({
			body: {
				name: input.name,
				email: normalizedEmail,
				password: input.password
			}
		});

		const [updatedStaff] = await locals.db
			.update(user)
			.set({
				role: input.role,
				branchId: input.role === 'branch_admin' ? (input.branchId ?? null) : null,
				emailVerified: true,
				updatedAt: new Date()
			})
			.where(eq(user.email, normalizedEmail))
			.returning({
				id: user.id,
				name: user.name,
				email: user.email,
				role: user.role,
				branchId: user.branchId,
				createdAt: user.createdAt
			});

		if (!updatedStaff) {
			return apiError('Gagal menetapkan peran staf.', { status: 500 });
		}

		return apiSuccess(updatedStaff, {
			status: 201,
			message: `Akun staf ${updatedStaff.email} berhasil dibuat.`,
			headers: { 'Cache-Control': 'private, no-store' }
		});
	} catch (error: unknown) {
		console.error('[POST /api/admin/staff] Error:', error);
		return apiError('Gagal membuat akun staf baru.', { status: 500 });
	}
};
