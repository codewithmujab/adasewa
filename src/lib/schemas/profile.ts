import { z } from 'zod';
import { mediaUrlSchema, uuidSchema } from '#lib/schemas/common';
import { isValidIsoCalendarDate } from '#lib/utils/orders';

export const updateProfileSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, 'Nama lengkap minimal 2 karakter.')
		.max(160, 'Nama lengkap maksimal 160 karakter.'),
	phone: z
		.string()
		.trim()
		.max(40, 'Nomor HP maksimal 40 karakter.')
		.nullable()
		.optional()
		.transform((v) => (v && v.length > 0 ? v : null)),
	emergencyPhone: z
		.string()
		.trim()
		.max(40, 'Nomor HP darurat maksimal 40 karakter.')
		.nullable()
		.optional()
		.transform((v) => (v && v.length > 0 ? v : null)),
	deliveryRegion: z
		.string()
		.trim()
		.max(64)
		.nullable()
		.optional()
		.transform((v) => (v && v.length > 0 ? v : null)),
	deliveryAddress: z
		.string()
		.trim()
		.max(1500, 'Alamat maksimal 1500 karakter.')
		.nullable()
		.optional()
		.transform((v) => (v && v.length > 0 ? v : null))
});

export const createStaffSchema = z
	.object({
		name: z.string().trim().min(2, 'Nama staf minimal 2 karakter.').max(160),
		email: z.string().trim().email('Alamat email staf tidak valid.').max(180),
		password: z
			.string()
			.min(8, 'Kata sandi minimal 8 karakter.')
			.max(128, 'Kata sandi maksimal 128 karakter.'),
		role: z.enum(['admin', 'branch_admin']).default('branch_admin'),
		branchId: uuidSchema.nullable().optional()
	})
	.superRefine((data, ctx) => {
		if (data.role === 'branch_admin' && !data.branchId) {
			ctx.addIssue({
				code: 'custom',
				path: ['branchId'],
				message: 'Admin cabang wajib ditugaskan ke salah satu cabang.'
			});
		}
	});

export const updateStaffSchema = z
	.object({
		role: z.enum(['admin', 'branch_admin', 'customer']),
		branchId: uuidSchema.nullable().optional()
	})
	.superRefine((data, ctx) => {
		if (data.role === 'branch_admin' && !data.branchId) {
			ctx.addIssue({
				code: 'custom',
				path: ['branchId'],
				message: 'Admin cabang wajib ditugaskan ke salah satu cabang.'
			});
		}
	});

export const persistedCartItemSchema = z.object({
	key: z.string().trim().min(1).max(200),
	itemId: uuidSchema,
	slug: z.string().trim().min(1).max(200),
	name: z.string().trim().min(1).max(180),
	categoryName: z.string().trim().min(1).max(120),
	imageUrl: mediaUrlSchema.nullable().optional().default(null),
	variant: z.string().trim().max(120).nullable().optional().default(null),
	pricePerDay: z.number().int().min(0).max(1_000_000_000),
	unitLabel: z.string().trim().min(1).max(40).default('hari'),
	minDurationDays: z.number().int().min(1).max(365).default(1),
	quantity: z.number().int().min(1).max(500),
	stockQty: z.number().int().min(0).max(10000),
	requiresDeposit: z.boolean().default(false)
});

export const syncCartSchema = z.object({
	branchId: uuidSchema.nullable().optional(),
	startDate: z
		.string()
		.refine(isValidIsoCalendarDate, { message: 'Tanggal mulai keranjang tidak valid.' }),
	endDate: z
		.string()
		.refine(isValidIsoCalendarDate, { message: 'Tanggal selesai keranjang tidak valid.' }),
	items: z.array(persistedCartItemSchema).max(50).default([])
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type CreateStaffInput = z.infer<typeof createStaffSchema>;
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;
export type SyncCartInput = z.infer<typeof syncCartSchema>;
