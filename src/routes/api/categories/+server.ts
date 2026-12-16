import { asc, eq } from 'drizzle-orm';
import { createCategorySchema, slugify } from '#lib/schemas/catalog';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	getPgErrorCode,
	isStaffRole,
	parseJsonBody,
	requireSuperAdmin
} from '#lib/server/api/response';
import { rentalCategories } from '#lib/server/db/schema';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url, locals }) => {
	const includeUnpublished = url.searchParams.get('includeUnpublished') === 'true';
	const isStaff = Boolean(locals.user && locals.session && isStaffRole(locals.user.role));

	if (includeUnpublished && !isStaff) {
		return apiError('Akses ditolak.', {
			status: locals.user && locals.session ? 403 : 401,
			headers: { 'Cache-Control': 'private, no-store' }
		});
	}

	const rows = includeUnpublished
		? await locals.db
				.select()
				.from(rentalCategories)
				.orderBy(asc(rentalCategories.sortOrder), asc(rentalCategories.name))
		: await locals.db
				.select()
				.from(rentalCategories)
				.where(eq(rentalCategories.isPublished, true))
				.orderBy(asc(rentalCategories.sortOrder), asc(rentalCategories.name));

	return apiSuccess(rows, {
		status: 200,
		headers: {
			'Cache-Control':
				includeUnpublished || isStaff
					? 'private, no-store'
					: 'public, max-age=60, s-maxage=300'
		}
	});
};

export const POST: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Owner / Super Admin yang dapat menambah kategori katalog.'
	);
	if (unauthorized) return unauthorized;

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = createCategorySchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data kategori tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	const resolvedSlug = input.slug ? slugify(input.slug, 140) : slugify(input.name, 140);
	if (resolvedSlug.length < 2) {
		return apiError('Slug kategori tidak valid.', {
			status: 422,
			errors: { slug: ['Masukkan slug minimal 2 karakter valid.'] }
		});
	}

	try {
		const [created] = await locals.db
			.insert(rentalCategories)
			.values({
				name: input.name,
				slug: resolvedSlug,
				description: input.description,
				icon: input.icon,
				accent: input.accent,
				sortOrder: input.sortOrder,
				isPublished: input.isPublished
			})
			.returning();

		if (!created) {
			return apiError('Gagal menyimpan kategori baru.', { status: 500 });
		}

		return apiSuccess(created, {
			status: 201,
			message: `Kategori "${created.name}" berhasil ditambahkan.`,
			headers: { 'Cache-Control': 'private, no-store' }
		});
	} catch (error: unknown) {
		if (getPgErrorCode(error) === '23505') {
			return apiError('Slug kategori sudah digunakan.', {
				status: 409,
				errors: { slug: ['Gunakan slug kategori lain yang belum terdaftar.'] }
			});
		}
		console.error('[POST /api/categories] Database error:', error);
		return apiError('Terjadi kesalahan saat menyimpan kategori.', { status: 500 });
	}
};
