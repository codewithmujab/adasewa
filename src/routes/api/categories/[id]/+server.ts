import { and, count, eq, ne } from 'drizzle-orm';
import { categoryIdParamSchema, slugify, updateCategorySchema } from '#lib/schemas/catalog';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	getPgErrorCode,
	parseJsonBody,
	requireSuperAdmin
} from '#lib/server/api/response';
import { rentalCategories, rentalItems, type NewRentalCategory } from '#lib/server/db/schema';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Owner / Super Admin yang dapat mengubah kategori katalog.'
	);
	if (unauthorized) return unauthorized;

	const idCheck = categoryIdParamSchema.safeParse(params.id);
	if (!idCheck.success) {
		return apiError('ID kategori tidak valid.', { status: 400 });
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = updateCategorySchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data pembaruan kategori tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const id = idCheck.data;
	const input = validation.data;
	const updatePayload: Partial<NewRentalCategory> = { updatedAt: new Date() };

	if (input.name !== undefined) updatePayload.name = input.name;
	if (input.slug !== undefined) {
		const normalizedSlug = slugify(input.slug, 140);
		if (normalizedSlug.length < 2) {
			return apiError('Slug kategori tidak valid.', { status: 422 });
		}
		const conflict = await locals.db
			.select({ id: rentalCategories.id })
			.from(rentalCategories)
			.where(and(eq(rentalCategories.slug, normalizedSlug), ne(rentalCategories.id, id)))
			.limit(1);
		if (conflict.length > 0) {
			return apiError('Slug kategori sudah digunakan.', { status: 409 });
		}
		updatePayload.slug = normalizedSlug;
	}
	if (input.description !== undefined) updatePayload.description = input.description;
	if (input.icon !== undefined) updatePayload.icon = input.icon;
	if (input.accent !== undefined) updatePayload.accent = input.accent;
	if (input.sortOrder !== undefined) updatePayload.sortOrder = input.sortOrder;
	if (input.isPublished !== undefined) updatePayload.isPublished = input.isPublished;

	try {
		const [updated] = await locals.db
			.update(rentalCategories)
			.set(updatePayload)
			.where(eq(rentalCategories.id, id))
			.returning();

		if (!updated) {
			return apiError('Kategori tidak ditemukan.', { status: 404 });
		}

		return apiSuccess(updated, {
			status: 200,
			message: `Kategori "${updated.name}" berhasil diperbarui.`,
			headers: { 'Cache-Control': 'private, no-store' }
		});
	} catch (error: unknown) {
		if (getPgErrorCode(error) === '23505') {
			return apiError('Slug kategori sudah digunakan.', { status: 409 });
		}
		console.error(`[PATCH /api/categories/${id}] Database error:`, error);
		return apiError('Gagal memperbarui kategori.', { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
	const unauthorized = requireSuperAdmin(
		locals,
		'Akses ditolak. Hanya Owner / Super Admin yang dapat menghapus kategori katalog.'
	);
	if (unauthorized) return unauthorized;

	const idCheck = categoryIdParamSchema.safeParse(params.id);
	if (!idCheck.success) {
		return apiError('ID kategori tidak valid.', { status: 400 });
	}

	const id = idCheck.data;
	const [linkedItems] = await locals.db
		.select({ total: count() })
		.from(rentalItems)
		.where(eq(rentalItems.categoryId, id));

	if (Number(linkedItems?.total ?? 0) > 0) {
		return apiError(
			`Kategori masih digunakan oleh ${linkedItems?.total} barang. Pindahkan atau hapus barang terkait terlebih dahulu.`,
			{ status: 409 }
		);
	}

	try {
		const [deleted] = await locals.db
			.delete(rentalCategories)
			.where(eq(rentalCategories.id, id))
			.returning({ id: rentalCategories.id, name: rentalCategories.name });

		if (!deleted) {
			return apiError('Kategori tidak ditemukan.', { status: 404 });
		}

		return apiSuccess(
			{ id: deleted.id },
			{
				status: 200,
				message: `Kategori "${deleted.name}" berhasil dihapus.`,
				headers: { 'Cache-Control': 'private, no-store' }
			}
		);
	} catch (error: unknown) {
		if (getPgErrorCode(error) === '23503') {
			return apiError('Kategori masih memiliki barang terkait sehingga tidak dapat dihapus.', {
				status: 409
			});
		}
		console.error(`[DELETE /api/categories/${id}] Database error:`, error);
		return apiError('Gagal menghapus kategori.', { status: 500 });
	}
};
