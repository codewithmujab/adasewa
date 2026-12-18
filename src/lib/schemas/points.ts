import { z } from 'zod';
import { uuidSchema } from '#lib/schemas/common';

export const pointClaimIdParamSchema = uuidSchema;

export const createPointClaimSchema = z.object({
	tierKey: z.enum(['claim_1', 'claim_2', 'claim_3']),
	customerNote: z
		.string()
		.trim()
		.max(500, 'Catatan maksimal 500 karakter.')
		.nullable()
		.optional()
		.transform((val) => (val && val.length > 0 ? val : null))
});

export const adminUpdatePointClaimSchema = z.object({
	status: z.enum(['approved', 'fulfilled', 'rejected']),
	adminNote: z
		.string()
		.trim()
		.max(500, 'Catatan admin maksimal 500 karakter.')
		.nullable()
		.optional()
		.transform((val) => (val && val.length > 0 ? val : null))
});

export type CreatePointClaimInput = z.infer<typeof createPointClaimSchema>;
export type AdminUpdatePointClaimInput = z.infer<typeof adminUpdatePointClaimSchema>;
