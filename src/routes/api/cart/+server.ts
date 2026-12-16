import { eq } from 'drizzle-orm';
import { syncCartSchema } from '#lib/schemas/profile';
import {
	apiError,
	apiSuccess,
	formatZodErrors,
	parseJsonBody,
	requireAuth
} from '#lib/server/api/response';
import { branches, userCarts } from '#lib/server/db/schema';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const [cartRow] = await locals.db
		.select()
		.from(userCarts)
		.where(eq(userCarts.userId, locals.user!.id))
		.limit(1);

	return apiSuccess(cartRow ?? null, {
		status: 200,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};

export const PUT: RequestHandler = async ({ request, locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = syncCartSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data keranjang tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const input = validation.data;
	let validBranchId: string | null = null;
	if (input.branchId) {
		const [br] = await locals.db
			.select({ id: branches.id })
			.from(branches)
			.where(eq(branches.id, input.branchId))
			.limit(1);
		validBranchId = br?.id ?? null;
	}

	const now = new Date();
	const [saved] = await locals.db
		.insert(userCarts)
		.values({
			userId: locals.user!.id,
			branchId: validBranchId,
			startDate: input.startDate,
			endDate: input.endDate >= input.startDate ? input.endDate : input.startDate,
			items: input.items,
			updatedAt: now
		})
		.onConflictDoUpdate({
			target: userCarts.userId,
			set: {
				branchId: validBranchId,
				startDate: input.startDate,
				endDate: input.endDate >= input.startDate ? input.endDate : input.startDate,
				items: input.items,
				updatedAt: now
			}
		})
		.returning();

	return apiSuccess(saved, {
		status: 200,
		headers: { 'Cache-Control': 'private, no-store' }
	});
};

export const DELETE: RequestHandler = async ({ locals }) => {
	const unauthorized = requireAuth(locals);
	if (unauthorized) return unauthorized;

	await locals.db.delete(userCarts).where(eq(userCarts.userId, locals.user!.id));

	return apiSuccess(
		{ cleared: true },
		{ status: 200, headers: { 'Cache-Control': 'private, no-store' } }
	);
};
