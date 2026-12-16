import { z } from 'zod';
import { SLUG_REGEX, mediaUrlSchema, slugify, uuidSchema } from '#lib/schemas/common';
import { portfolioMediaItemSchema } from '#lib/schemas/portfolio';

export { slugify };

export const rentalItemIdParamSchema = uuidSchema;
export const categoryIdParamSchema = uuidSchema;

export const ALLOWED_CATEGORY_ACCENTS = [
	'indigo',
	'emerald',
	'amber',
	'sky',
	'rose',
	'violet',
	'teal',
	'orange',
	'lime',
	'slate'
] as const;

export const createCategorySchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, 'Nama kategori minimal 2 karakter.')
		.max(120, 'Nama kategori maksimal 120 karakter.'),
	slug: z
		.string()
		.trim()
		.min(2, 'Slug minimal 2 karakter.')
		.max(140, 'Slug maksimal 140 karakter.')
		.regex(SLUG_REGEX, 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).')
		.optional(),
	description: z
		.string()
		.trim()
		.min(6, 'Deskripsi kategori minimal 6 karakter.')
		.max(1000, 'Deskripsi kategori maksimal 1000 karakter.'),
	icon: z.string().trim().min(1).max(48).default('box'),
	accent: z.enum(ALLOWED_CATEGORY_ACCENTS).default('slate'),
	sortOrder: z.number().int().min(0).max(9999).default(0),
	isPublished: z.boolean().default(true)
});

export const updateCategorySchema = z
	.object({
		name: z.string().trim().min(2).max(120).optional(),
		slug: z
			.string()
			.trim()
			.min(2)
			.max(140)
			.regex(SLUG_REGEX, 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).')
			.optional(),
		description: z.string().trim().min(6).max(1000).optional(),
		icon: z.string().trim().min(1).max(48).optional(),
		accent: z.enum(ALLOWED_CATEGORY_ACCENTS).optional(),
		sortOrder: z.number().int().min(0).max(9999).optional(),
		isPublished: z.boolean().optional()
	})
	.refine((data) => Object.values(data).some((val) => val !== undefined), {
		message: 'Minimal satu field harus dikirim untuk memperbarui kategori.'
	});

export const rentalItemSpecSchema = z.object({
	label: z.string().trim().min(1, 'Label spesifikasi wajib diisi.').max(80),
	value: z.string().trim().min(1, 'Nilai spesifikasi wajib diisi.').max(240)
});

export const catalogListQuerySchema = z.object({
	page: z.coerce.number().int().min(1).default(1),
	limit: z.coerce.number().int().min(1).max(200).default(50),
	search: z.string().trim().max(120).optional(),
	category: z.string().trim().max(140).optional(),
	featured: z
		.enum(['true', 'false'])
		.transform((val) => val === 'true')
		.optional(),
	includeUnpublished: z
		.enum(['true', 'false'])
		.transform((val) => val === 'true')
		.optional()
});

const nullablePriceSchema = z
	.union([z.number().int().min(0).max(1_000_000_000), z.null()])
	.optional();

export const createRentalItemSchema = z.object({
	categoryId: uuidSchema,
	name: z
		.string()
		.trim()
		.min(2, 'Nama barang minimal 2 karakter.')
		.max(180, 'Nama barang maksimal 180 karakter.'),
	slug: z
		.string()
		.trim()
		.min(2, 'Slug minimal 2 karakter.')
		.max(200, 'Slug maksimal 200 karakter.')
		.regex(SLUG_REGEX, 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).')
		.optional(),
	shortDescription: z
		.string()
		.trim()
		.min(8, 'Deskripsi singkat minimal 8 karakter.')
		.max(320, 'Deskripsi singkat maksimal 320 karakter.'),
	description: z
		.string()
		.trim()
		.min(10, 'Deskripsi lengkap minimal 10 karakter.')
		.max(20000, 'Deskripsi lengkap maksimal 20.000 karakter.'),
	specs: z.array(rentalItemSpecSchema).max(20).default([]),
	includes: z.array(z.string().trim().min(1).max(160)).max(25).default([]),
	variants: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
	pricePerDay: nullablePriceSchema,
	unitLabel: z.string().trim().min(1).max(40).default('hari'),
	minDurationDays: z.number().int().min(1).max(365).default(1),
	stockQty: z.number().int().min(0).max(10000).default(1),
	requiresDeposit: z.boolean().default(false),
	deliveryAvailable: z.boolean().default(true),
	pickupAvailable: z.boolean().default(true),
	imageKey: z.string().trim().max(512).nullable().optional(),
	imageUrl: mediaUrlSchema.nullable().optional(),
	gallery: z.array(portfolioMediaItemSchema).max(12, 'Galeri maksimal 12 gambar.').default([]),
	isFeatured: z.boolean().default(false),
	isPublished: z.boolean().default(true),
	sortOrder: z.number().int().min(0).max(9999).default(0)
});

export const updateRentalItemSchema = z
	.object({
		categoryId: uuidSchema.optional(),
		name: z.string().trim().min(2).max(180).optional(),
		slug: z
			.string()
			.trim()
			.min(2)
			.max(200)
			.regex(SLUG_REGEX, 'Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung (-).')
			.optional(),
		shortDescription: z.string().trim().min(8).max(320).optional(),
		description: z.string().trim().min(10).max(20000).optional(),
		specs: z.array(rentalItemSpecSchema).max(20).optional(),
		includes: z.array(z.string().trim().min(1).max(160)).max(25).optional(),
		variants: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
		pricePerDay: nullablePriceSchema,
		unitLabel: z.string().trim().min(1).max(40).optional(),
		minDurationDays: z.number().int().min(1).max(365).optional(),
		stockQty: z.number().int().min(0).max(10000).optional(),
		requiresDeposit: z.boolean().optional(),
		deliveryAvailable: z.boolean().optional(),
		pickupAvailable: z.boolean().optional(),
		imageKey: z.string().trim().max(512).nullable().optional(),
		imageUrl: mediaUrlSchema.nullable().optional(),
		gallery: z.array(portfolioMediaItemSchema).max(12, 'Galeri maksimal 12 gambar.').optional(),
		isFeatured: z.boolean().optional(),
		isPublished: z.boolean().optional(),
		sortOrder: z.number().int().min(0).max(9999).optional()
	})
	.refine((data) => Object.values(data).some((val) => val !== undefined), {
		message: 'Minimal satu field harus dikirim untuk memperbarui barang.'
	});

export type CreateRentalItemInput = z.infer<typeof createRentalItemSchema>;
export type UpdateRentalItemInput = z.infer<typeof updateRentalItemSchema>;
