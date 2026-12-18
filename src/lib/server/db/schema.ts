import { relations, sql } from 'drizzle-orm';
import {
	bigint,
	boolean,
	index,
	integer,
	jsonb,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
	varchar
} from 'drizzle-orm/pg-core';

// ============================================================================
// Tipe JSONB untuk kolom terstruktur CMS
// ============================================================================

export interface PortfolioMediaItem {
	imageKey: string;
	imageUrl: string;
	alt: string;
}

export interface ManualPaymentSettings {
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
}

export interface CompanySocialLinks {
	instagram?: string;
	tiktok?: string;
	linkedin?: string;
	x?: string;
	youtube?: string;
	github?: string;
	whatsapp?: string;
	bookingForm?: string;
	manualPayment?: ManualPaymentSettings;
}

export interface RentalItemSpec {
	label: string;
	value: string;
}

export interface CmsFaqItem {
	q: string;
	a: string;
}

export interface CmsRentalStep {
	num: string;
	title: string;
	desc: string;
}

export interface CmsDeliveryRegion {
	value: string;
	label: string;
	areas: string;
}

export interface CmsRentalTerm {
	title: string;
	desc: string;
}

export interface CmsPointClaimTier {
	tierKey: 'claim_1' | 'claim_2' | 'claim_3';
	label: string;
	pointsRequired: number;
	rewardTitle: string;
	rewardDescription: string;
}

export interface CmsPointRules {
	earnBaseIdr?: number;
	earnMultiplier?: number;
	earnUnitIdr?: number;
	valueIdr?: number;
	maxRedeemRatio?: number;
	claimTiers?: CmsPointClaimTier[];
}

export interface CompanyCmsConfig {
	faqs?: CmsFaqItem[];
	rentalSteps?: CmsRentalStep[];
	deliveryRegions?: CmsDeliveryRegion[];
	rentalTerms?: CmsRentalTerm[];
	popularSearches?: string[];
	infoSources?: string[];
	pointRules?: CmsPointRules;
}

export interface PersistedCartItem {
	key: string;
	itemId: string;
	slug: string;
	name: string;
	categoryName: string;
	imageUrl: string | null;
	variant: string | null;
	pricePerDay: number;
	unitLabel: string;
	minDurationDays: number;
	quantity: number;
	stockQty: number;
	requiresDeposit: boolean;
}

// ============================================================================
// Tabel Cabang Penyewaan (Multi-Branch: Bogor, Depok, dll.)
// ============================================================================

export const branches = pgTable(
	'branches',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		code: varchar('code', { length: 16 }).notNull().unique(),
		name: varchar('name', { length: 120 }).notNull(),
		slug: varchar('slug', { length: 140 }).notNull().unique(),
		city: varchar('city', { length: 80 }).notNull(),
		address: text('address').notNull(),
		phone: varchar('phone', { length: 40 }).notNull(),
		whatsapp: varchar('whatsapp', { length: 64 }).notNull(),
		deliveryFeeDefault: integer('delivery_fee_default').notNull().default(50000),
		operatingHours: varchar('operating_hours', { length: 120 })
			.notNull()
			.default('Senin – Minggu, 08.00 – 21.00 WIB'),
		isActive: boolean('is_active').notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [index('branches_active_order_idx').on(table.isActive, table.sortOrder)]
);

// ============================================================================
// Tabel Autentikasi Better Auth (PostgreSQL)
// ============================================================================

export const user = pgTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: boolean('email_verified').notNull().default(false),
	image: text('image'),
	role: text('role').notNull().default('customer'),
	branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
	pointBalance: integer('point_balance').notNull().default(0),
	phone: varchar('phone', { length: 40 }),
	emergencyPhone: varchar('emergency_phone', { length: 40 }),
	deliveryRegion: varchar('delivery_region', { length: 64 }),
	deliveryAddress: text('delivery_address'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date())
});

export const session = pgTable(
	'session',
	{
		id: text('id').primaryKey(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		token: text('token').notNull().unique(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date()),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' })
	},
	(table) => [index('session_user_id_idx').on(table.userId)]
);

export const account = pgTable(
	'account',
	{
		id: text('id').primaryKey(),
		accountId: text('account_id').notNull(),
		providerId: text('provider_id').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		accessToken: text('access_token'),
		refreshToken: text('refresh_token'),
		idToken: text('id_token'),
		accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
		refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
		scope: text('scope'),
		password: text('password'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [index('account_user_id_idx').on(table.userId)]
);

export const verification = pgTable(
	'verification',
	{
		id: text('id').primaryKey(),
		identifier: text('identifier').notNull(),
		value: text('value').notNull(),
		expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [index('verification_identifier_idx').on(table.identifier)]
);

// ============================================================================
// Tabel CMS Company Profile
// ============================================================================

export const services = pgTable(
	'services',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		title: varchar('title', { length: 160 }).notNull(),
		slug: varchar('slug', { length: 180 }).notNull().unique(),
		shortDescription: varchar('short_description', { length: 320 }).notNull(),
		description: text('description').notNull(),
		icon: varchar('icon', { length: 64 }),
		imageKey: text('image_key'),
		imageUrl: text('image_url'),
		isFeatured: boolean('is_featured').notNull().default(false),
		isPublished: boolean('is_published').notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('services_published_order_idx').on(table.isPublished, table.sortOrder),
		index('services_featured_idx').on(table.isFeatured)
	]
);

export const portfolios = pgTable(
	'portfolios',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		title: varchar('title', { length: 180 }).notNull(),
		slug: varchar('slug', { length: 200 }).notNull().unique(),
		clientName: varchar('client_name', { length: 160 }).notNull(),
		category: varchar('category', { length: 100 }).notNull(),
		summary: varchar('summary', { length: 360 }).notNull(),
		content: text('content').notNull(),
		projectUrl: text('project_url'),
		completedAt: timestamp('completed_at', { withTimezone: true }),
		imageKey: text('image_key'),
		imageUrl: text('image_url'),
		gallery: jsonb('gallery').$type<PortfolioMediaItem[]>().notNull().default([]),
		serviceId: uuid('service_id').references(() => services.id, { onDelete: 'set null' }),
		isFeatured: boolean('is_featured').notNull().default(false),
		isPublished: boolean('is_published').notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('portfolios_service_id_idx').on(table.serviceId),
		index('portfolios_published_order_idx').on(table.isPublished, table.sortOrder),
		index('portfolios_featured_idx').on(table.isFeatured)
	]
);

export const blogPosts = pgTable(
	'blog_posts',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		title: varchar('title', { length: 200 }).notNull(),
		slug: varchar('slug', { length: 220 }).notNull().unique(),
		excerpt: varchar('excerpt', { length: 420 }).notNull(),
		content: text('content').notNull(),
		category: varchar('category', { length: 100 }).notNull().default('Tips & Panduan'),
		tags: jsonb('tags').$type<string[]>().notNull().default([]),
		authorName: varchar('author_name', { length: 120 }).notNull().default('Tim ADASEWA'),
		authorId: text('author_id').references(() => user.id, { onDelete: 'set null' }),
		coverImageKey: text('cover_image_key'),
		coverImageUrl: text('cover_image_url'),
		coverImageAlt: varchar('cover_image_alt', { length: 220 }),
		metaTitle: varchar('meta_title', { length: 160 }),
		metaDescription: varchar('meta_description', { length: 320 }),
		focusKeyword: varchar('focus_keyword', { length: 120 }),
		readingTimeMinutes: integer('reading_time_minutes').notNull().default(1),
		viewCount: integer('view_count').notNull().default(0),
		isFeatured: boolean('is_featured').notNull().default(false),
		isPublished: boolean('is_published').notNull().default(false),
		publishedAt: timestamp('published_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('blog_posts_published_at_idx').on(table.isPublished, table.publishedAt),
		index('blog_posts_category_idx').on(table.category),
		index('blog_posts_featured_idx').on(table.isFeatured)
	]
);

export const companySettings = pgTable('company_settings', {
	id: varchar('id', { length: 32 }).primaryKey().default('default'),
	companyName: varchar('company_name', { length: 160 }).notNull(),
	tagline: varchar('tagline', { length: 240 }).notNull(),
	aboutShort: text('about_short').notNull(),
	aboutFull: text('about_full').notNull(),
	vision: text('vision'),
	mission: text('mission'),
	email: varchar('email', { length: 180 }).notNull(),
	phone: varchar('phone', { length: 64 }),
	address: text('address'),
	logoKey: text('logo_key'),
	logoUrl: text('logo_url'),
	imageKey: text('image_key'),
	imageUrl: text('image_url'),
	socialLinks: jsonb('social_links').$type<CompanySocialLinks>().notNull().default({}),
	cmsConfig: jsonb('cms_config').$type<CompanyCmsConfig>().notNull().default({}),
	metaTitle: varchar('meta_title', { length: 160 }),
	metaDescription: varchar('meta_description', { length: 320 }),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date())
});

// ============================================================================
// Tabel Katalog Penyewaan Barang (Adasewa.id)
// ============================================================================

export const rentalCategories = pgTable(
	'rental_categories',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		name: varchar('name', { length: 120 }).notNull(),
		slug: varchar('slug', { length: 140 }).notNull().unique(),
		description: text('description').notNull(),
		icon: varchar('icon', { length: 48 }).notNull().default('box'),
		accent: varchar('accent', { length: 32 }).notNull().default('slate'),
		sortOrder: integer('sort_order').notNull().default(0),
		isPublished: boolean('is_published').notNull().default(true),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('rental_categories_published_order_idx').on(table.isPublished, table.sortOrder)
	]
);

export const rentalItems = pgTable(
	'rental_items',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		categoryId: uuid('category_id')
			.notNull()
			.references(() => rentalCategories.id, { onDelete: 'restrict' }),
		name: varchar('name', { length: 180 }).notNull(),
		slug: varchar('slug', { length: 200 }).notNull().unique(),
		shortDescription: varchar('short_description', { length: 320 }).notNull(),
		description: text('description').notNull(),
		specs: jsonb('specs').$type<RentalItemSpec[]>().notNull().default([]),
		includes: jsonb('includes').$type<string[]>().notNull().default([]),
		variants: jsonb('variants').$type<string[]>().notNull().default([]),
		pricePerDay: integer('price_per_day'),
		unitLabel: varchar('unit_label', { length: 40 }).notNull().default('hari'),
		minDurationDays: integer('min_duration_days').notNull().default(1),
		stockQty: integer('stock_qty').notNull().default(1),
		requiresDeposit: boolean('requires_deposit').notNull().default(false),
		deliveryAvailable: boolean('delivery_available').notNull().default(true),
		pickupAvailable: boolean('pickup_available').notNull().default(true),
		imageKey: text('image_key'),
		imageUrl: text('image_url'),
		gallery: jsonb('gallery').$type<PortfolioMediaItem[]>().notNull().default([]),
		isFeatured: boolean('is_featured').notNull().default(false),
		isPublished: boolean('is_published').notNull().default(true),
		sortOrder: integer('sort_order').notNull().default(0),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('rental_items_category_id_idx').on(table.categoryId),
		index('rental_items_published_order_idx').on(table.isPublished, table.sortOrder),
		index('rental_items_featured_idx').on(table.isFeatured)
	]
);

export const branchItemStocks = pgTable(
	'branch_item_stocks',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		branchId: uuid('branch_id')
			.notNull()
			.references(() => branches.id, { onDelete: 'cascade' }),
		rentalItemId: uuid('rental_item_id')
			.notNull()
			.references(() => rentalItems.id, { onDelete: 'cascade' }),
		pricePerDay: integer('price_per_day').notNull().default(0),
		stockQty: integer('stock_qty').notNull().default(0),
		isAvailable: boolean('is_available').notNull().default(true),
		imageKey: text('image_key'),
		imageUrl: text('image_url'),
		gallery: jsonb('gallery').$type<PortfolioMediaItem[]>().notNull().default([]),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		uniqueIndex('branch_item_stocks_branch_item_uidx').on(table.branchId, table.rentalItemId),
		index('branch_item_stocks_branch_idx').on(table.branchId),
		index('branch_item_stocks_item_idx').on(table.rentalItemId)
	]
);

// ============================================================================
// Tabel Promo & Voucher Diskon
// ============================================================================

export const promoCodes = pgTable(
	'promo_codes',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
		code: varchar('code', { length: 40 }).notNull().unique(),
		title: varchar('title', { length: 140 }).notNull(),
		description: text('description').notNull(),
		discountType: varchar('discount_type', { length: 20 }).notNull().default('percentage'),
		discountValue: integer('discount_value').notNull(),
		maxDiscountAmount: integer('max_discount_amount'),
		minOrderAmount: integer('min_order_amount').notNull().default(0),
		usageLimit: integer('usage_limit'),
		usedCount: integer('used_count').notNull().default(0),
		startsAt: timestamp('starts_at', { withTimezone: true }),
		expiresAt: timestamp('expires_at', { withTimezone: true }),
		isActive: boolean('is_active').notNull().default(true),
		showOnLanding: boolean('show_on_landing').notNull().default(true),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('promo_codes_active_landing_idx').on(table.isActive, table.showOnLanding)
	]
);

// ============================================================================
// Tabel Transaksi Penyewaan & Pelacakan Pengembalian Barang
// ============================================================================

export const rentalOrders = pgTable(
	'rental_orders',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		orderCode: varchar('order_code', { length: 32 }).notNull().unique(),
		branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
		branchName: varchar('branch_name', { length: 120 }),
		branchAddress: text('branch_address'),
		branchWhatsapp: varchar('branch_whatsapp', { length: 64 }),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'restrict' }),

		// Data pemesan & pengiriman
		customerName: varchar('customer_name', { length: 160 }).notNull(),
		customerEmail: varchar('customer_email', { length: 180 }).notNull(),
		customerPhone: varchar('customer_phone', { length: 40 }).notNull(),
		emergencyPhone: varchar('emergency_phone', { length: 40 }),
		deliveryMethod: varchar('delivery_method', { length: 24 }).notNull().default('delivery'),
		deliveryRegion: varchar('delivery_region', { length: 64 }),
		deliveryAddress: text('delivery_address'),
		infoSource: varchar('info_source', { length: 64 }),
		notes: text('notes'),

		// Jadwal sewa (YYYY-MM-DD)
		startDate: varchar('start_date', { length: 10 }).notNull(),
		endDate: varchar('end_date', { length: 10 }).notNull(),
		durationDays: integer('duration_days').notNull().default(1),

		// Rincian biaya (Rp), Promo Diskon & Poin Sewa
		subtotalAmount: integer('subtotal_amount').notNull().default(0),
		deliveryFee: integer('delivery_fee').notNull().default(0),
		depositAmount: integer('deposit_amount').notNull().default(0),
		lateFee: integer('late_fee').notNull().default(0),
		promoId: uuid('promo_id').references(() => promoCodes.id, { onDelete: 'set null' }),
		promoCode: varchar('promo_code', { length: 40 }),
		promoDiscountAmount: integer('promo_discount_amount').notNull().default(0),
		promoRestoredAt: timestamp('promo_restored_at', { withTimezone: true }),
		pointsRedeemed: integer('points_redeemed').notNull().default(0),
		pointsDiscountAmount: integer('points_discount_amount').notNull().default(0),
		pointsEarned: integer('points_earned').notNull().default(0),
		pointsAwardedAt: timestamp('points_awarded_at', { withTimezone: true }),
		totalAmount: integer('total_amount').notNull().default(0),

		// Pembayaran (siap integrasi Payment Gateway)
		paymentMethod: varchar('payment_method', { length: 40 }).notNull().default('bank_transfer'),
		paymentProvider: varchar('payment_provider', { length: 40 }).notNull().default('manual'),
		paymentReference: varchar('payment_reference', { length: 120 }),
		paymentStatus: varchar('payment_status', { length: 32 }).notNull().default('unpaid'),
		paymentProofNote: text('payment_proof_note'),
		paidAt: timestamp('paid_at', { withTimezone: true }),

		// Siklus hidup sewa & pengembalian barang
		orderStatus: varchar('order_status', { length: 32 }).notNull().default('pending_payment'),
		stockDeductedAt: timestamp('stock_deducted_at', { withTimezone: true }),
		stockRestoredAt: timestamp('stock_restored_at', { withTimezone: true }),
		returnMethod: varchar('return_method', { length: 24 }),
		returnRequestedAt: timestamp('return_requested_at', { withTimezone: true }),
		returnedAt: timestamp('returned_at', { withTimezone: true }),
		returnCondition: varchar('return_condition', { length: 32 }),
		returnNotes: text('return_notes'),

		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('rental_orders_branch_id_idx').on(table.branchId),
		index('rental_orders_user_id_idx').on(table.userId),
		index('rental_orders_status_idx').on(table.orderStatus),
		index('rental_orders_payment_status_idx').on(table.paymentStatus),
		index('rental_orders_dates_idx').on(table.startDate, table.endDate)
	]
);

export const rentalOrderItems = pgTable(
	'rental_order_items',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		orderId: uuid('order_id')
			.notNull()
			.references(() => rentalOrders.id, { onDelete: 'cascade' }),
		rentalItemId: uuid('rental_item_id').references(() => rentalItems.id, {
			onDelete: 'set null'
		}),
		itemName: varchar('item_name', { length: 180 }).notNull(),
		itemSlug: varchar('item_slug', { length: 200 }).notNull(),
		categoryName: varchar('category_name', { length: 120 }).notNull(),
		variant: varchar('variant', { length: 120 }),
		quantity: integer('quantity').notNull().default(1),
		unitPrice: integer('unit_price').notNull().default(0),
		unitLabel: varchar('unit_label', { length: 40 }).notNull().default('hari'),
		durationDays: integer('duration_days').notNull().default(1),
		lineTotal: integer('line_total').notNull().default(0),
		returnedQty: integer('returned_qty').notNull().default(0),
		returnCondition: varchar('return_condition', { length: 32 }).notNull().default('pending')
	},
	(table) => [
		index('rental_order_items_order_id_idx').on(table.orderId),
		index('rental_order_items_item_id_idx').on(table.rentalItemId)
	]
);

// ============================================================================
// Tabel Mutasi Rekening Poin Penyewa
// ============================================================================

export const pointTransactions = pgTable(
	'point_transactions',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		orderId: uuid('order_id').references(() => rentalOrders.id, { onDelete: 'set null' }),
		orderCode: varchar('order_code', { length: 32 }),
		type: varchar('type', { length: 24 }).notNull(),
		points: integer('points').notNull(),
		balanceAfter: integer('balance_after').notNull(),
		description: varchar('description', { length: 280 }).notNull(),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	(table) => [
		index('point_transactions_user_created_idx').on(table.userId, table.createdAt),
		index('point_transactions_order_id_idx').on(table.orderId),
		uniqueIndex('point_transactions_order_type_uidx')
			.on(table.orderId, table.type)
			.where(sql`"order_id" IS NOT NULL AND "type" IN ('earn_return', 'refund_cancel')`)
	]
);

// ============================================================================
// Tabel Pengajuan Klaim Poin Berjenjang (Klaim 1 / 2 / 3)
// ============================================================================

export const pointClaims = pgTable(
	'point_claims',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		claimCode: varchar('claim_code', { length: 32 }).notNull().unique(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		tierKey: varchar('tier_key', { length: 32 }).notNull(),
		tierLabel: varchar('tier_label', { length: 64 }).notNull(),
		rewardTitle: varchar('reward_title', { length: 180 }).notNull(),
		rewardDescription: text('reward_description').notNull(),
		pointsCost: integer('points_cost').notNull(),
		status: varchar('status', { length: 24 }).notNull().default('pending'),
		customerNote: text('customer_note'),
		adminNote: text('admin_note'),
		processedBy: text('processed_by').references(() => user.id, { onDelete: 'set null' }),
		processedAt: timestamp('processed_at', { withTimezone: true }),
		refundedAt: timestamp('refunded_at', { withTimezone: true }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		index('point_claims_user_created_idx').on(table.userId, table.createdAt),
		index('point_claims_status_created_idx').on(table.status, table.createdAt)
	]
);

// ============================================================================
// Tabel Target Income Tahunan per Cabang (Diatur oleh Super Admin)
// ============================================================================

export const branchIncomeTargets = pgTable(
	'branch_income_targets',
	{
		id: uuid('id').defaultRandom().primaryKey(),
		branchId: uuid('branch_id')
			.notNull()
			.references(() => branches.id, { onDelete: 'cascade' }),
		year: integer('year').notNull(),
		targetAmount: bigint('target_amount', { mode: 'number' }).notNull().default(0),
		notes: text('notes'),
		updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true })
			.notNull()
			.defaultNow()
			.$onUpdate(() => new Date())
	},
	(table) => [
		uniqueIndex('branch_income_targets_branch_year_uidx').on(table.branchId, table.year),
		index('branch_income_targets_year_idx').on(table.year)
	]
);

// ============================================================================
// Tabel Keranjang Sewa Tersinkronisasi per User (Database-Persisted Cart)
// ============================================================================

export const userCarts = pgTable('user_carts', {
	userId: text('user_id')
		.primaryKey()
		.references(() => user.id, { onDelete: 'cascade' }),
	branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
	startDate: varchar('start_date', { length: 10 }).notNull(),
	endDate: varchar('end_date', { length: 10 }).notNull(),
	items: jsonb('items').$type<PersistedCartItem[]>().notNull().default([]),
	updatedAt: timestamp('updated_at', { withTimezone: true })
		.notNull()
		.defaultNow()
		.$onUpdate(() => new Date())
});

// ============================================================================
// Relasi Drizzle ORM
// ============================================================================

export const userRelations = relations(user, ({ many }) => ({
	sessions: many(session),
	accounts: many(account),
	orders: many(rentalOrders),
	pointTransactions: many(pointTransactions),
	pointClaims: many(pointClaims)
}));

export const sessionRelations = relations(session, ({ one }) => ({
	user: one(user, {
		fields: [session.userId],
		references: [user.id]
	})
}));

export const accountRelations = relations(account, ({ one }) => ({
	user: one(user, {
		fields: [account.userId],
		references: [user.id]
	})
}));

export const servicesRelations = relations(services, ({ many }) => ({
	portfolios: many(portfolios)
}));

export const portfoliosRelations = relations(portfolios, ({ one }) => ({
	service: one(services, {
		fields: [portfolios.serviceId],
		references: [services.id]
	})
}));

export const rentalCategoriesRelations = relations(rentalCategories, ({ many }) => ({
	items: many(rentalItems)
}));

export const rentalItemsRelations = relations(rentalItems, ({ one }) => ({
	category: one(rentalCategories, {
		fields: [rentalItems.categoryId],
		references: [rentalCategories.id]
	})
}));

export const rentalOrdersRelations = relations(rentalOrders, ({ one, many }) => ({
	user: one(user, {
		fields: [rentalOrders.userId],
		references: [user.id]
	}),
	items: many(rentalOrderItems)
}));

export const rentalOrderItemsRelations = relations(rentalOrderItems, ({ one }) => ({
	order: one(rentalOrders, {
		fields: [rentalOrderItems.orderId],
		references: [rentalOrders.id]
	}),
	rentalItem: one(rentalItems, {
		fields: [rentalOrderItems.rentalItemId],
		references: [rentalItems.id]
	})
}));

export const pointTransactionsRelations = relations(pointTransactions, ({ one }) => ({
	user: one(user, {
		fields: [pointTransactions.userId],
		references: [user.id]
	}),
	order: one(rentalOrders, {
		fields: [pointTransactions.orderId],
		references: [rentalOrders.id]
	})
}));

export const pointClaimsRelations = relations(pointClaims, ({ one }) => ({
	user: one(user, {
		fields: [pointClaims.userId],
		references: [user.id]
	}),
	processor: one(user, {
		fields: [pointClaims.processedBy],
		references: [user.id]
	})
}));

export const branchIncomeTargetsRelations = relations(branchIncomeTargets, ({ one }) => ({
	branch: one(branches, {
		fields: [branchIncomeTargets.branchId],
		references: [branches.id]
	})
}));

export const blogPostsRelations = relations(blogPosts, ({ one }) => ({
	author: one(user, {
		fields: [blogPosts.authorId],
		references: [user.id]
	})
}));

// ============================================================================
// Tipe Inferred
// ============================================================================

export type Service = typeof services.$inferSelect;
export type NewService = typeof services.$inferInsert;

export type Portfolio = typeof portfolios.$inferSelect;
export type NewPortfolio = typeof portfolios.$inferInsert;

export type BlogPost = typeof blogPosts.$inferSelect;
export type NewBlogPost = typeof blogPosts.$inferInsert;

export type CompanySettings = typeof companySettings.$inferSelect;
export type NewCompanySettings = typeof companySettings.$inferInsert;

export type RentalCategory = typeof rentalCategories.$inferSelect;
export type NewRentalCategory = typeof rentalCategories.$inferInsert;

export type RentalItem = typeof rentalItems.$inferSelect;
export type NewRentalItem = typeof rentalItems.$inferInsert;

export type RentalOrder = typeof rentalOrders.$inferSelect;
export type NewRentalOrder = typeof rentalOrders.$inferInsert;

export type RentalOrderItem = typeof rentalOrderItems.$inferSelect;
export type NewRentalOrderItem = typeof rentalOrderItems.$inferInsert;

export type PointTransaction = typeof pointTransactions.$inferSelect;
export type NewPointTransaction = typeof pointTransactions.$inferInsert;

export type PointClaim = typeof pointClaims.$inferSelect;
export type NewPointClaim = typeof pointClaims.$inferInsert;

export type BranchIncomeTarget = typeof branchIncomeTargets.$inferSelect;
export type NewBranchIncomeTarget = typeof branchIncomeTargets.$inferInsert;

export type PromoCode = typeof promoCodes.$inferSelect;
export type NewPromoCode = typeof promoCodes.$inferInsert;

export type Branch = typeof branches.$inferSelect;
export type NewBranch = typeof branches.$inferInsert;

export type BranchItemStock = typeof branchItemStocks.$inferSelect;
export type NewBranchItemStock = typeof branchItemStocks.$inferInsert;

export type UserCart = typeof userCarts.$inferSelect;
export type NewUserCart = typeof userCarts.$inferInsert;
