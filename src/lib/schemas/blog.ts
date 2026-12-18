import { z } from 'zod';
import { SLUG_REGEX, mediaUrlSchema, slugify, uuidSchema } from './common';

export { slugify };

export const BLOG_CATEGORY_SUGGESTIONS = [
	'Tips & Panduan',
	'Panduan Acara & Event',
	'Review & Rekomendasi Unit',
	'Wisuda & Kampus',
	'Camping & Outdoor',
	'Perlengkapan Bayi & Keluarga',
	'Berita ADASEWA'
] as const;

const nullableTrimmedText = (maxLength: number, label: string) =>
	z.preprocess(
		(val) => {
			if (val === undefined) return undefined;
			if (val === null) return null;
			if (typeof val === 'string') {
				const trimmed = val.trim();
				return trimmed.length === 0 ? null : trimmed;
			}
			return val;
		},
		z.string().max(maxLength, `${label} maksimal ${maxLength} karakter.`).nullable().optional()
	);

const optionalMediaUrl = z.preprocess(
	(val) => {
		if (val === undefined) return undefined;
		if (val === null) return null;
		if (typeof val === 'string' && val.trim() === '') return null;
		return val;
	},
	mediaUrlSchema.nullable().optional()
);

const optionalDate = z.preprocess(
	(val) => {
		if (val === undefined) return undefined;
		if (val === null || val === '') return null;
		if (val instanceof Date) return val;
		if (typeof val === 'string') {
			const parsed = new Date(val);
			return Number.isNaN(parsed.getTime()) ? val : parsed;
		}
		return val;
	},
	z.date({ message: 'Tanggal publikasi tidak valid.' }).nullable().optional()
);

const tagsSchema = z.preprocess(
	(val) => {
		if (val === undefined) return undefined;
		if (typeof val === 'string') {
			return val
				.split(',')
				.map((t) => t.trim())
				.filter((t) => t.length > 0);
		}
		if (Array.isArray(val)) {
			return val
				.map((t) => (typeof t === 'string' ? t.trim() : ''))
				.filter((t) => t.length > 0);
		}
		return val;
	},
	z
		.array(z.string().min(1).max(40, 'Setiap tag maksimal 40 karakter.'))
		.max(12, 'Maksimal 12 tag per artikel.')
		.transform((items) => {
			const seen = new Set<string>();
			const unique: string[] = [];
			for (const item of items) {
				const key = item.toLowerCase();
				if (!seen.has(key)) {
					seen.add(key);
					unique.push(item);
				}
			}
			return unique;
		})
);

export const blogIdParamSchema = uuidSchema;

export const createBlogPostSchema = z.object({
	title: z
		.string()
		.trim()
		.min(5, 'Judul artikel minimal 5 karakter.')
		.max(200, 'Judul artikel maksimal 200 karakter.'),
	slug: z
		.string()
		.trim()
		.max(220, 'Slug maksimal 220 karakter.')
		.optional()
		.transform((value) => (value && value.length > 0 ? slugify(value, 220) : undefined))
		.refine((value) => value === undefined || SLUG_REGEX.test(value), {
			message: 'Slug hanya boleh mengandung huruf kecil, angka, dan tanda hubung (-).'
		}),
	excerpt: z
		.string()
		.trim()
		.min(15, 'Ringkasan artikel minimal 15 karakter.')
		.max(420, 'Ringkasan artikel maksimal 420 karakter.'),
	content: z
		.string()
		.trim()
		.min(30, 'Konten artikel minimal 30 karakter.')
		.max(100000, 'Konten artikel terlalu panjang.'),
	category: z
		.string()
		.trim()
		.min(2, 'Kategori minimal 2 karakter.')
		.max(100, 'Kategori maksimal 100 karakter.')
		.default('Tips & Panduan'),
	tags: tagsSchema.optional().default([]),
	authorName: z
		.string()
		.trim()
		.min(2, 'Nama penulis minimal 2 karakter.')
		.max(120, 'Nama penulis maksimal 120 karakter.')
		.optional()
		.default('Tim ADASEWA'),
	coverImageKey: nullableTrimmedText(512, 'Key gambar sampul'),
	coverImageUrl: optionalMediaUrl,
	coverImageAlt: nullableTrimmedText(220, 'Alt text gambar'),
	metaTitle: nullableTrimmedText(160, 'Meta Title SEO'),
	metaDescription: nullableTrimmedText(320, 'Meta Description SEO'),
	focusKeyword: nullableTrimmedText(120, 'Focus Keyword SEO'),
	isFeatured: z.boolean().optional().default(false),
	isPublished: z.boolean().optional().default(false),
	publishedAt: optionalDate
});

export const updateBlogPostSchema = z
	.object({
		title: z
			.string()
			.trim()
			.min(5, 'Judul artikel minimal 5 karakter.')
			.max(200, 'Judul artikel maksimal 200 karakter.')
			.optional(),
		slug: z
			.string()
			.trim()
			.min(2, 'Slug minimal 2 karakter.')
			.max(220, 'Slug maksimal 220 karakter.')
			.transform((value) => slugify(value, 220))
			.refine((value) => SLUG_REGEX.test(value), {
				message: 'Slug hanya boleh mengandung huruf kecil, angka, dan tanda hubung (-).'
			})
			.optional(),
		excerpt: z
			.string()
			.trim()
			.min(15, 'Ringkasan artikel minimal 15 karakter.')
			.max(420, 'Ringkasan artikel maksimal 420 karakter.')
			.optional(),
		content: z
			.string()
			.trim()
			.min(30, 'Konten artikel minimal 30 karakter.')
			.max(100000, 'Konten artikel terlalu panjang.')
			.optional(),
		category: z
			.string()
			.trim()
			.min(2, 'Kategori minimal 2 karakter.')
			.max(100, 'Kategori maksimal 100 karakter.')
			.optional(),
		tags: tagsSchema.optional(),
		authorName: z
			.string()
			.trim()
			.min(2, 'Nama penulis minimal 2 karakter.')
			.max(120, 'Nama penulis maksimal 120 karakter.')
			.optional(),
		coverImageKey: nullableTrimmedText(512, 'Key gambar sampul'),
		coverImageUrl: optionalMediaUrl,
		coverImageAlt: nullableTrimmedText(220, 'Alt text gambar'),
		metaTitle: nullableTrimmedText(160, 'Meta Title SEO'),
		metaDescription: nullableTrimmedText(320, 'Meta Description SEO'),
		focusKeyword: nullableTrimmedText(120, 'Focus Keyword SEO'),
		isFeatured: z.boolean().optional(),
		isPublished: z.boolean().optional(),
		publishedAt: optionalDate
	})
	.refine((data) => Object.keys(data).length > 0, {
		message: 'Minimal satu field harus dikirim untuk memperbarui artikel.'
	});

const booleanQueryParam = z
	.enum(['true', 'false', '1', '0'])
	.transform((value) => value === 'true' || value === '1')
	.optional();

export const blogListQuerySchema = z.object({
	page: z.coerce.number().int().min(1).default(1),
	limit: z.coerce.number().int().min(1).max(100).default(12),
	search: z.string().trim().max(120).optional(),
	category: z.string().trim().max(100).optional(),
	tag: z.string().trim().max(60).optional(),
	featured: booleanQueryParam,
	includeUnpublished: booleanQueryParam
});
