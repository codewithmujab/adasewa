import { z } from 'zod';
import { mediaUrlSchema, SLUG_REGEX, slugify, uuidSchema } from '#lib/schemas/common';
import { portfolioMediaItemSchema } from '#lib/schemas/portfolio';

export { slugify };

export const branchIdParamSchema = uuidSchema;

const branchCodeSchema = z
	.string()
	.trim()
	.transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ''))
	.refine((v) => v.length >= 2 && v.length <= 16, {
		message: 'Kode cabang harus 2–16 karakter huruf/angka.'
	});

const branchWhatsappSchema = z
	.string()
	.trim()
	.max(64)
	.transform((v) => {
		const digits = v.replace(/\D/g, '');
		return digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
	})
	.refine((v) => v.length >= 9 && v.length <= 16, {
		message: 'Nomor WhatsApp minimal 9 digit angka valid (contoh: 62857xxxx).'
	});

export const createBranchSchema = z.object({
	code: branchCodeSchema,
	name: z.string().trim().min(2, 'Nama cabang minimal 2 karakter.').max(120),
	slug: z
		.string()
		.trim()
		.min(2)
		.max(140)
		.regex(SLUG_REGEX, 'Slug hanya boleh huruf kecil, angka, dan tanda hubung.')
		.optional(),
	city: z.string().trim().min(2, 'Nama kota wajib diisi.').max(80),
	address: z.string().trim().min(8, 'Alamat kios lengkap minimal 8 karakter.').max(1000),
	phone: z.string().trim().min(8, 'Nomor telepon minimal 8 digit.').max(40),
	whatsapp: branchWhatsappSchema,
	deliveryFeeDefault: z.number().int().min(0).max(10_000_000).default(50000),
	operatingHours: z.string().trim().min(3).max(120).default('Senin – Minggu, 08.00 – 21.00 WIB'),
	isActive: z.boolean().default(true),
	sortOrder: z.number().int().min(0).max(999).default(0),
	annualIncomeTarget: z.number().int().min(0).max(100_000_000_000).optional()
});

export const updateBranchSchema = z
	.object({
		code: branchCodeSchema.optional(),
		name: z.string().trim().min(2).max(120).optional(),
		city: z.string().trim().min(2).max(80).optional(),
		address: z.string().trim().min(8).max(1000).optional(),
		phone: z.string().trim().min(8).max(40).optional(),
		whatsapp: branchWhatsappSchema.optional(),
		deliveryFeeDefault: z.number().int().min(0).max(10_000_000).optional(),
		operatingHours: z.string().trim().min(3).max(120).optional(),
		isActive: z.boolean().optional(),
		sortOrder: z.number().int().min(0).max(999).optional(),
		annualIncomeTarget: z.number().int().min(0).max(100_000_000_000).optional()
	})
	.refine((data) => Object.values(data).some((v) => v !== undefined), {
		message: 'Minimal satu field harus dikirim untuk memperbarui cabang.'
	});

export const upsertBranchIncomeTargetSchema = z.object({
	branchId: uuidSchema,
	year: z.number().int().min(2020).max(2100),
	targetAmount: z
		.number()
		.int('Target income harus bilangan bulat.')
		.min(0, 'Target income minimal Rp0.')
		.max(100_000_000_000, 'Target income terlalu besar.'),
	notes: z
		.string()
		.trim()
		.max(400, 'Catatan maksimal 400 karakter.')
		.nullable()
		.optional()
		.transform((val) => (val && val.length > 0 ? val : null))
});

export const upsertBranchStockSchema = z.object({
	branchId: uuidSchema,
	pricePerDay: z.number().int().min(0).max(1_000_000_000),
	stockQty: z.number().int().min(0).max(10000),
	isAvailable: z.boolean().default(true),
	imageKey: z.string().trim().max(512).nullable().optional(),
	imageUrl: mediaUrlSchema.nullable().optional(),
	gallery: z.array(portfolioMediaItemSchema).max(12).optional()
});
