import { z } from 'zod';
import { httpUrlSchema, mediaUrlSchema } from '#lib/schemas/common';

const optionalSocialUrlSchema = z
	.union([httpUrlSchema, z.literal('')])
	.optional()
	.transform((val) => (!val ? undefined : val));

const optionalNullableText = (max: number, label: string) =>
	z
		.union([z.string().trim().max(max, `${label} maksimal ${max} karakter.`), z.null()])
		.optional()
		.transform((val) => {
			if (val === undefined) return undefined;
			if (val === null || val === '') return null;
			return val;
		});

const optionalShortText = (max: number, label: string) =>
	z
		.string()
		.trim()
		.max(max, `${label} maksimal ${max} karakter.`)
		.optional()
		.transform((val) => (!val ? undefined : val));

const optionalMediaUrlSchema = z
	.union([mediaUrlSchema, z.literal(''), z.null()])
	.optional()
	.transform((val) => (!val ? undefined : val));

const optionalMediaKeySchema = z
	.union([z.string().trim().max(512, 'Key gambar maksimal 512 karakter.'), z.null()])
	.optional()
	.transform((val) => (!val ? undefined : val));

export const manualPaymentSettingsSchema = z
	.object({
		bankName: optionalShortText(80, 'Nama bank'),
		bankAccountNumber: optionalShortText(80, 'Nomor rekening'),
		bankAccountHolder: optionalShortText(120, 'Atas nama rekening'),
		ewalletProvider: optionalShortText(120, 'Nama e-wallet'),
		ewalletNumber: optionalShortText(80, 'Nomor e-wallet'),
		ewalletHolder: optionalShortText(120, 'Atas nama e-wallet'),
		qrisMerchantName: optionalShortText(120, 'Nama merchant QRIS'),
		qrisImageKey: optionalMediaKeySchema,
		qrisImageUrl: optionalMediaUrlSchema,
		whatsappNumber: optionalShortText(40, 'Nomor WhatsApp pembayaran'),
		paymentNote: optionalShortText(600, 'Catatan pembayaran')
	})
	.transform((mp) => {
		const cleaned: {
			bankName?: string;
			bankAccountNumber?: string;
			bankAccountHolder?: string;
			ewalletProvider?: string;
			ewalletNumber?: string;
			ewalletHolder?: string;
			qrisMerchantName?: string;
			qrisImageKey?: string;
			qrisImageUrl?: string;
			whatsappNumber?: string;
			paymentNote?: string;
		} = {};

		if (mp.bankName) cleaned.bankName = mp.bankName;
		if (mp.bankAccountNumber) cleaned.bankAccountNumber = mp.bankAccountNumber;
		if (mp.bankAccountHolder) cleaned.bankAccountHolder = mp.bankAccountHolder;
		if (mp.ewalletProvider) cleaned.ewalletProvider = mp.ewalletProvider;
		if (mp.ewalletNumber) cleaned.ewalletNumber = mp.ewalletNumber;
		if (mp.ewalletHolder) cleaned.ewalletHolder = mp.ewalletHolder;
		if (mp.qrisMerchantName) cleaned.qrisMerchantName = mp.qrisMerchantName;
		if (mp.qrisImageKey) cleaned.qrisImageKey = mp.qrisImageKey;
		if (mp.qrisImageUrl) cleaned.qrisImageUrl = mp.qrisImageUrl;
		if (mp.whatsappNumber) cleaned.whatsappNumber = mp.whatsappNumber;
		if (mp.paymentNote) cleaned.paymentNote = mp.paymentNote;

		return Object.keys(cleaned).length > 0 ? cleaned : undefined;
	});

export const companySocialLinksSchema = z
	.object({
		instagram: optionalSocialUrlSchema,
		tiktok: optionalSocialUrlSchema,
		linkedin: optionalSocialUrlSchema,
		x: optionalSocialUrlSchema,
		youtube: optionalSocialUrlSchema,
		github: optionalSocialUrlSchema,
		whatsapp: optionalSocialUrlSchema,
		bookingForm: optionalSocialUrlSchema,
		manualPayment: manualPaymentSettingsSchema.optional()
	})
	.transform((links) => {
		const cleaned: {
			instagram?: string;
			tiktok?: string;
			linkedin?: string;
			x?: string;
			youtube?: string;
			github?: string;
			whatsapp?: string;
			bookingForm?: string;
			manualPayment?: {
				bankName?: string;
				bankAccountNumber?: string;
				bankAccountHolder?: string;
				ewalletProvider?: string;
				ewalletNumber?: string;
				ewalletHolder?: string;
				qrisMerchantName?: string;
				qrisImageKey?: string;
				qrisImageUrl?: string;
				whatsappNumber?: string;
				paymentNote?: string;
			};
		} = {};

		if (links.instagram) cleaned.instagram = links.instagram;
		if (links.tiktok) cleaned.tiktok = links.tiktok;
		if (links.linkedin) cleaned.linkedin = links.linkedin;
		if (links.x) cleaned.x = links.x;
		if (links.youtube) cleaned.youtube = links.youtube;
		if (links.github) cleaned.github = links.github;
		if (links.whatsapp) cleaned.whatsapp = links.whatsapp;
		if (links.bookingForm) cleaned.bookingForm = links.bookingForm;
		if (links.manualPayment) cleaned.manualPayment = links.manualPayment;

		return cleaned;
	});

export const cmsFaqItemSchema = z.object({
	q: z.string().trim().min(3, 'Pertanyaan FAQ minimal 3 karakter.').max(260),
	a: z.string().trim().min(5, 'Jawaban FAQ minimal 5 karakter.').max(2000)
});

export const cmsRentalStepSchema = z.object({
	num: z.string().trim().min(1).max(8),
	title: z.string().trim().min(2).max(160),
	desc: z.string().trim().min(5).max(800)
});

export const cmsDeliveryRegionSchema = z.object({
	value: z.string().trim().min(2).max(64),
	label: z.string().trim().min(2).max(80),
	areas: z.string().trim().min(2).max(300)
});

export const cmsRentalTermSchema = z.object({
	title: z.string().trim().min(2).max(160),
	desc: z.string().trim().min(5).max(800)
});

export const cmsPointClaimTierSchema = z.object({
	tierKey: z.enum(['claim_1', 'claim_2', 'claim_3']),
	label: z.string().trim().min(2, 'Label tier minimal 2 karakter.').max(64),
	pointsRequired: z.number().int().min(1, 'Poin minimal 1.').max(1_000_000),
	rewardTitle: z.string().trim().min(2, 'Judul hadiah minimal 2 karakter.').max(180),
	rewardDescription: z.string().trim().min(3, 'Deskripsi hadiah minimal 3 karakter.').max(500)
});

export const cmsPointRulesSchema = z.object({
	earnBaseIdr: z.number().int().min(1000).max(1_000_000_000).optional(),
	earnMultiplier: z.number().int().min(1).max(1_000_000).optional(),
	earnUnitIdr: z.number().int().min(1000).max(10_000_000).optional(),
	valueIdr: z.number().int().min(100).max(1_000_000).optional(),
	maxRedeemRatio: z.number().min(0.05).max(1).optional(),
	claimTiers: z.array(cmsPointClaimTierSchema).length(3).optional()
});

export const companyCmsConfigSchema = z.object({
	faqs: z.array(cmsFaqItemSchema).max(25).optional(),
	rentalSteps: z.array(cmsRentalStepSchema).max(10).optional(),
	deliveryRegions: z.array(cmsDeliveryRegionSchema).max(30).optional(),
	rentalTerms: z.array(cmsRentalTermSchema).max(20).optional(),
	popularSearches: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
	infoSources: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
	pointRules: cmsPointRulesSchema.optional()
});

export const updateSettingsSchema = z.object({
	companyName: z
		.string()
		.trim()
		.min(2, 'Nama perusahaan minimal 2 karakter.')
		.max(160, 'Nama perusahaan maksimal 160 karakter.'),
	tagline: z
		.string()
		.trim()
		.min(4, 'Tagline minimal 4 karakter.')
		.max(240, 'Tagline maksimal 240 karakter.'),
	aboutShort: z
		.string()
		.trim()
		.min(10, 'Ringkasan tentang perusahaan minimal 10 karakter.')
		.max(2000, 'Ringkasan tentang perusahaan maksimal 2.000 karakter.'),
	aboutFull: z
		.string()
		.trim()
		.min(20, 'Profil lengkap perusahaan minimal 20 karakter.')
		.max(25000, 'Profil lengkap perusahaan maksimal 25.000 karakter.'),
	vision: optionalNullableText(2000, 'Visi'),
	mission: optionalNullableText(4000, 'Misi'),
	email: z.string().trim().email('Alamat email perusahaan tidak valid.').max(180),
	phone: optionalNullableText(64, 'Nomor telepon'),
	address: optionalNullableText(1000, 'Alamat'),
	logoKey: z.string().trim().max(512).nullable().optional(),
	logoUrl: mediaUrlSchema.nullable().optional(),
	imageKey: z.string().trim().max(512).nullable().optional(),
	imageUrl: mediaUrlSchema.nullable().optional(),
	socialLinks: companySocialLinksSchema.default({}),
	cmsConfig: companyCmsConfigSchema.optional(),
	metaTitle: optionalNullableText(160, 'Meta title'),
	metaDescription: optionalNullableText(320, 'Meta description')
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
