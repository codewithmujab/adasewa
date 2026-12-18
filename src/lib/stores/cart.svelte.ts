import type { Branch, PersistedCartItem, UserCart } from '#lib/server/db/schema';
import type { ApiResponse } from '#lib/types/api';
import type { BranchStockSnapshot } from '#lib/utils/catalog';
import {
	addDaysIsoDate,
	calculateDurationDays,
	getTodayIsoDate
} from '#lib/utils/orders';

export interface CartLineItem {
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
	branchStocks?: Record<string, BranchStockSnapshot>;
}

export interface AddToCartPayload {
	itemId: string;
	slug: string;
	name: string;
	categoryName: string;
	imageUrl: string | null;
	variant?: string | null;
	pricePerDay: number;
	unitLabel: string;
	minDurationDays?: number;
	quantity?: number;
	stockQty: number;
	requiresDeposit: boolean;
	startDate?: string;
	endDate?: string;
	branchStocks?: Record<string, BranchStockSnapshot>;
}

interface PersistedCart {
	branchId: string | null;
	branchSlug: string | null;
	branchName: string | null;
	branchCode: string | null;
	items: CartLineItem[];
	startDate: string;
	endDate: string;
}

const STORAGE_KEY = 'adasewa_rental_cart_v2';

function safePositiveInt(value: unknown, fallback = 1): number {
	const n = typeof value === 'number' ? value : Number(value);
	if (!Number.isFinite(n)) return fallback;
	const t = Math.trunc(n);
	return t >= 1 ? t : fallback;
}

function safeNonNegativeInt(value: unknown, fallback = 0): number {
	const n = typeof value === 'number' ? value : Number(value);
	if (!Number.isFinite(n)) return fallback;
	const t = Math.trunc(n);
	return t >= 0 ? t : fallback;
}

function buildCartKey(itemId: string, variant: string | null | undefined): string {
	const normalized = variant?.trim() ?? '';
	return `${itemId}::${normalized}`;
}

function getDefaultDates(): { startDate: string; endDate: string } {
	const startDate = addDaysIsoDate(getTodayIsoDate(), 1);
	const endDate = startDate;
	return { startDate, endDate };
}

function createRentalCart() {
	const defaults = getDefaultDates();

	let branchId = $state<string | null>(null);
	let branchSlug = $state<string | null>(null);
	let branchName = $state<string | null>(null);
	let branchCode = $state<string | null>(null);
	let items = $state<CartLineItem[]>([]);
	let startDate = $state<string>(defaults.startDate);
	let endDate = $state<string>(defaults.endDate);
	let drawerOpen = $state<boolean>(false);
	let hydrated = $state<boolean>(false);
	let isAuthenticated = false;
	let syncTimer: ReturnType<typeof setTimeout> | null = null;

	function toPersistedItems(): PersistedCartItem[] {
		return items.map((entry) => ({
			key: entry.key,
			itemId: entry.itemId,
			slug: entry.slug,
			name: entry.name,
			categoryName: entry.categoryName,
			imageUrl: entry.imageUrl,
			variant: entry.variant,
			pricePerDay: safeNonNegativeInt(entry.pricePerDay, 0),
			unitLabel: entry.unitLabel || 'hari',
			minDurationDays: safePositiveInt(entry.minDurationDays, 1),
			quantity: safePositiveInt(entry.quantity, 1),
			stockQty: safeNonNegativeInt(entry.stockQty, 1),
			requiresDeposit: Boolean(entry.requiresDeposit)
		}));
	}

	function scheduleServerSync(): void {
		if (!isAuthenticated || typeof window === 'undefined') return;
		if (syncTimer) clearTimeout(syncTimer);
		syncTimer = setTimeout(() => {
			void fetch('/api/cart', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					branchId,
					startDate,
					endDate: endDate >= startDate ? endDate : startDate,
					items: toPersistedItems()
				})
			}).catch(() => {
				// Abaikan gangguan jaringan sementara saat sinkronisasi keranjang
			});
		}, 400);
	}

	function persist(syncRemote = true): void {
		if (typeof window === 'undefined') return;
		try {
			const payload: PersistedCart = {
				branchId,
				branchSlug,
				branchName,
				branchCode,
				items,
				startDate,
				endDate
			};
			window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
		} catch {
			// Abaikan jika storage penuh
		}
		if (syncRemote) {
			scheduleServerSync();
		}
	}

	function recalculateItemsForBranch(targetBranchId: string): void {
		if (items.length === 0) return;
		items = items
			.map((entry) => {
				const branchPrice = entry.branchStocks?.[targetBranchId];
				if (branchPrice) {
					if (!branchPrice.isAvailable || branchPrice.stockQty <= 0) {
						return null;
					}
					const maxStock = safePositiveInt(branchPrice.stockQty, 1);
					return {
						...entry,
						imageUrl: branchPrice.imageUrl || entry.imageUrl,
						pricePerDay: safeNonNegativeInt(branchPrice.pricePerDay, entry.pricePerDay),
						stockQty: maxStock,
						quantity: Math.min(safePositiveInt(entry.quantity, 1), maxStock)
					};
				}
				return entry;
			})
			.filter((entry): entry is CartLineItem => entry !== null);
	}

	function ensureMinimumDurationForCart(): void {
		const minReq = items.reduce((max, item) => Math.max(max, safePositiveInt(item.minDurationDays, 1)), 1);
		if (calculateDurationDays(startDate, endDate) < minReq) {
			endDate = addDaysIsoDate(startDate, minReq - 1);
		}
	}

	function ensureDefaultBranch(availableBranches: Branch[]): void {
		if (availableBranches.length === 0) return;
		const previousBranchId = branchId;
		const matched = branchId
			? availableBranches.find((b) => b.id === branchId)
			: branchSlug
				? availableBranches.find((b) => b.slug === branchSlug)
				: null;
		const chosen = matched ?? availableBranches[0];
		if (!chosen) return;
		branchId = chosen.id;
		branchSlug = chosen.slug;
		branchName = chosen.name;
		branchCode = chosen.code;

		if (previousBranchId && previousBranchId !== chosen.id) {
			recalculateItemsForBranch(chosen.id);
		}
	}

	async function syncWithServerOnAuth(availableBranches: Branch[]): Promise<void> {
		if (!isAuthenticated || typeof window === 'undefined') return;
		try {
			const res = await fetch('/api/cart');
			if (!res.ok) return;
			const result = (await res.json()) as ApiResponse<UserCart | null>;
			if (!result.success) return;

			const serverCart = result.data;
			const today = getTodayIsoDate();

			if (items.length === 0 && serverCart && Array.isArray(serverCart.items) && serverCart.items.length > 0) {
				// Muat keranjang dari database jika keranjang lokal kosong (lintas perangkat)
				if (serverCart.branchId) {
					const matchedBranch = availableBranches.find((b) => b.id === serverCart.branchId);
					if (matchedBranch) {
						branchId = matchedBranch.id;
						branchSlug = matchedBranch.slug;
						branchName = matchedBranch.name;
						branchCode = matchedBranch.code;
					}
				}
				if (serverCart.startDate >= today) {
					startDate = serverCart.startDate;
				}
				endDate = serverCart.endDate >= startDate ? serverCart.endDate : startDate;
				items = serverCart.items.map((row) => ({
					...row,
					minDurationDays: safePositiveInt(row.minDurationDays, 1),
					quantity: safePositiveInt(row.quantity, 1),
					pricePerDay: safeNonNegativeInt(row.pricePerDay, 0),
					stockQty: safePositiveInt(row.stockQty, 1)
				}));
				ensureMinimumDurationForCart();
				persist(false);
			} else if (items.length > 0) {
				// Dorong keranjang lokal yang sedang aktif ke database
				scheduleServerSync();
			}
		} catch {
			// Abaikan jika gagal mengambil keranjang dari server
		}
	}

	function setAuthState(authenticated: boolean, availableBranches: Branch[] = []): void {
		const prev = isAuthenticated;
		isAuthenticated = authenticated;
		if (authenticated && !prev && hydrated) {
			void syncWithServerOnAuth(availableBranches);
		}
	}

	function hydrate(availableBranches: Branch[] = [], authenticated = false): void {
		isAuthenticated = authenticated;
		if (hydrated || typeof window === 'undefined') return;
		hydrated = true;
		try {
			const raw = window.localStorage.getItem(STORAGE_KEY);
			if (raw) {
				const parsed = JSON.parse(raw) as Partial<PersistedCart>;
				if (typeof parsed.branchId === 'string') branchId = parsed.branchId;
				if (typeof parsed.branchSlug === 'string') branchSlug = parsed.branchSlug;
				if (typeof parsed.branchName === 'string') branchName = parsed.branchName;
				if (typeof parsed.branchCode === 'string') branchCode = parsed.branchCode;

				if (Array.isArray(parsed.items)) {
					items = parsed.items
						.filter(
							(entry): entry is CartLineItem =>
								typeof entry === 'object' &&
								entry !== null &&
								typeof entry.itemId === 'string' &&
								typeof entry.name === 'string' &&
								Number.isFinite(entry.quantity) &&
								entry.quantity > 0
						)
						.map((entry) => ({
							...entry,
							pricePerDay: safeNonNegativeInt(entry.pricePerDay, 0),
							minDurationDays: safePositiveInt(entry.minDurationDays, 1),
							quantity: safePositiveInt(entry.quantity, 1),
							stockQty: safePositiveInt(entry.stockQty, 1)
						}));
				}
				const today = getTodayIsoDate();
				if (typeof parsed.startDate === 'string' && parsed.startDate >= today) {
					startDate = parsed.startDate;
				}
				if (typeof parsed.endDate === 'string' && parsed.endDate >= startDate) {
					endDate = parsed.endDate;
				} else {
					endDate = startDate;
				}
			}
		} catch {
			// Abaikan JSON rusak
		}
		ensureDefaultBranch(availableBranches);
		ensureMinimumDurationForCart();
		persist(false);

		if (isAuthenticated) {
			void syncWithServerOnAuth(availableBranches);
		}
	}

	function selectBranch(branch: Branch): void {
		if (branchId === branch.id) return;
		branchId = branch.id;
		branchSlug = branch.slug;
		branchName = branch.name;
		branchCode = branch.code;

		recalculateItemsForBranch(branch.id);
		persist();
	}

	function addItem(payload: AddToCartPayload, openDrawerAfter = true): void {
		const variant = payload.variant?.trim() ? payload.variant.trim() : null;
		const key = buildCartKey(payload.itemId, variant);
		const addQty = safePositiveInt(payload.quantity, 1);
		const cleanStock = safePositiveInt(payload.stockQty, 1);
		const cleanPrice = safeNonNegativeInt(payload.pricePerDay, 0);
		const cleanMinDays = safePositiveInt(payload.minDurationDays, 1);

		if (payload.startDate) {
			startDate = payload.startDate;
			if (payload.endDate && payload.endDate >= payload.startDate) {
				endDate = payload.endDate;
			} else if (endDate < payload.startDate) {
				endDate = payload.startDate;
			}
		}

		const existingIndex = items.findIndex((i) => i.key === key);
		if (existingIndex >= 0) {
			const current = items[existingIndex];
			if (current) {
				const maxAllowed = Math.max(1, cleanStock || current.stockQty || 99);
				items = items.map((entry, idx) =>
					idx === existingIndex
						? {
								...entry,
								pricePerDay: cleanPrice,
								minDurationDays: cleanMinDays,
								stockQty: maxAllowed,
								branchStocks: payload.branchStocks ?? entry.branchStocks,
								quantity: Math.min(maxAllowed, safePositiveInt(entry.quantity, 1) + addQty)
							}
						: entry
				);
			}
		} else {
			items = [
				...items,
				{
					key,
					itemId: payload.itemId,
					slug: payload.slug,
					name: payload.name,
					categoryName: payload.categoryName,
					imageUrl: payload.imageUrl,
					variant,
					pricePerDay: cleanPrice,
					unitLabel: payload.unitLabel || 'hari',
					minDurationDays: cleanMinDays,
					quantity: Math.min(Math.max(1, cleanStock), addQty),
					stockQty: cleanStock,
					requiresDeposit: payload.requiresDeposit,
					branchStocks: payload.branchStocks
				}
			];
		}

		ensureMinimumDurationForCart();
		persist();
		if (openDrawerAfter) {
			drawerOpen = true;
		}
	}

	function updateQuantity(key: string, nextQty: number): void {
		if (!Number.isFinite(nextQty)) return;
		const cleanQty = Math.trunc(nextQty);
		if (cleanQty <= 0) {
			removeItem(key);
			return;
		}
		items = items.map((entry) =>
			entry.key === key
				? { ...entry, quantity: Math.min(safePositiveInt(entry.stockQty, 99), cleanQty) }
				: entry
		);
		persist();
	}

	function removeItem(key: string): void {
		items = items.filter((entry) => entry.key !== key);
		persist();
	}

	function setDates(nextStart: string, nextEnd: string): void {
		if (nextStart) {
			startDate = nextStart;
		}
		if (nextEnd && nextEnd >= startDate) {
			endDate = nextEnd;
		} else {
			endDate = startDate;
		}
		ensureMinimumDurationForCart();
		persist();
	}

	function clear(): void {
		items = [];
		const nextDefaults = getDefaultDates();
		startDate = nextDefaults.startDate;
		endDate = nextDefaults.endDate;
		persist(false);
		if (isAuthenticated && typeof window !== 'undefined') {
			void fetch('/api/cart', { method: 'DELETE' }).catch(() => {});
		}
	}

	function openDrawer(): void {
		drawerOpen = true;
	}

	function closeDrawer(): void {
		drawerOpen = false;
	}

	return {
		get branchId(): string | null {
			return branchId;
		},
		get branchSlug(): string | null {
			return branchSlug;
		},
		get branchName(): string | null {
			return branchName;
		},
		get branchCode(): string | null {
			return branchCode;
		},
		get items(): CartLineItem[] {
			return items;
		},
		get startDate(): string {
			return startDate;
		},
		get endDate(): string {
			return endDate;
		},
		get drawerOpen(): boolean {
			return drawerOpen;
		},
		get hydrated(): boolean {
			return hydrated;
		},
		get distinctCount(): number {
			return items.length;
		},
		get totalUnits(): number {
			return items.reduce((acc, item) => acc + safePositiveInt(item.quantity, 1), 0);
		},
		get requiredMinDurationDays(): number {
			return items.reduce((max, item) => Math.max(max, safePositiveInt(item.minDurationDays, 1)), 1);
		},
		get durationDays(): number {
			return calculateDurationDays(startDate, endDate);
		},
		get subtotalPerDay(): number {
			return items.reduce(
				(acc, item) => acc + safeNonNegativeInt(item.pricePerDay, 0) * safePositiveInt(item.quantity, 1),
				0
			);
		},
		get estimatedSubtotal(): number {
			const days = calculateDurationDays(startDate, endDate);
			return items.reduce(
				(acc, item) =>
					acc + safeNonNegativeInt(item.pricePerDay, 0) * safePositiveInt(item.quantity, 1) * days,
				0
			);
		},
		get hasDepositItems(): boolean {
			return items.some((item) => item.requiresDeposit);
		},
		ensureDefaultBranch,
		hydrate,
		setAuthState,
		selectBranch,
		addItem,
		updateQuantity,
		removeItem,
		setDates,
		clear,
		openDrawer,
		closeDrawer
	};
}

export const rentalCart = createRentalCart();
