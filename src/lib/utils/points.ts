import { DEFAULT_POINT_RULES, type ResolvedPointRules } from '#lib/utils/cms';

export const POINT_EARN_BASE_IDR = DEFAULT_POINT_RULES.earnBaseIdr;
export const POINT_EARN_MULTIPLIER = DEFAULT_POINT_RULES.earnMultiplier;
export const POINT_EARN_UNIT_IDR = DEFAULT_POINT_RULES.earnUnitIdr;
export const POINT_VALUE_IDR = DEFAULT_POINT_RULES.valueIdr;
export const MAX_REDEEM_RATIO = DEFAULT_POINT_RULES.maxRedeemRatio;

/**
 * Rumus poin sewa: Harga barang / 50.000.000 × 1.000 (atau sesuai pengaturan basis & pengali).
 * Contoh default:
 * - Rp50.000.000 => 1.000 poin
 * - Rp10.000.000 => 200 poin
 * - Rp1.000.000  => 20 poin
 * - Rp100.000    => 2 poin
 */
export function calculateEarnedPoints(
	subtotalAmount: number,
	returnCondition?: string | null,
	rules: Partial<ResolvedPointRules> = {}
): number {
	if (!Number.isFinite(subtotalAmount) || subtotalAmount <= 0) return 0;
	if (returnCondition === 'damaged' || returnCondition === 'missing_part') {
		return 0;
	}
	const earnBaseIdr =
		rules.earnBaseIdr && rules.earnBaseIdr >= 1000
			? Math.trunc(rules.earnBaseIdr)
			: DEFAULT_POINT_RULES.earnBaseIdr;
	const earnMultiplier =
		rules.earnMultiplier && rules.earnMultiplier >= 1
			? Math.trunc(rules.earnMultiplier)
			: DEFAULT_POINT_RULES.earnMultiplier;

	return Math.max(0, Math.floor((subtotalAmount * earnMultiplier) / earnBaseIdr));
}

export function getPointCalculationExamples(
	rules: Partial<ResolvedPointRules> = {}
): Array<{ amount: number; points: number }> {
	const samples = [50_000_000, 10_000_000, 1_000_000, 100_000];
	return samples.map((amount) => ({
		amount,
		points: calculateEarnedPoints(amount, null, rules)
	}));
}

export function calculateMaxRedeemablePoints(
	subtotalAmount: number,
	availableBalance: number,
	rules: Partial<ResolvedPointRules> = {}
): number {
	if (subtotalAmount <= 0 || availableBalance <= 0) return 0;
	const ratio =
		rules.maxRedeemRatio && rules.maxRedeemRatio > 0 && rules.maxRedeemRatio <= 1
			? rules.maxRedeemRatio
			: DEFAULT_POINT_RULES.maxRedeemRatio;
	const valueIdr =
		rules.valueIdr && rules.valueIdr >= 100 ? rules.valueIdr : DEFAULT_POINT_RULES.valueIdr;

	const maxDiscountIdr = Math.floor(subtotalAmount * ratio);
	const maxPointsBySubtotal = Math.floor(maxDiscountIdr / valueIdr);
	return Math.max(0, Math.min(Math.trunc(availableBalance), maxPointsBySubtotal));
}

export function calculatePointDiscountIdr(
	points: number,
	rules: Partial<ResolvedPointRules> = {}
): number {
	const valueIdr =
		rules.valueIdr && rules.valueIdr >= 100 ? rules.valueIdr : DEFAULT_POINT_RULES.valueIdr;
	return Math.max(0, Math.trunc(points)) * valueIdr;
}

export function formatPointAccountNumber(userId: string): string {
	const cleaned = userId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
	return `ASW-PT-${cleaned.padEnd(8, '0')}`;
}

export function getPointTxMeta(type: string): { label: string; badgeClass: string } {
	switch (type) {
		case 'earn_return':
			return {
				label: 'Poin Pengembalian',
				badgeClass:
					'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30'
			};
		case 'redeem_checkout':
			return {
				label: 'Potongan Checkout',
				badgeClass:
					'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/30'
			};
		case 'refund_cancel':
			return {
				label: 'Pengembalian Poin',
				badgeClass:
					'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30'
			};
		case 'admin_adjust':
			return {
				label: 'Penyesuaian Admin',
				badgeClass:
					'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-400/15 dark:text-violet-300 dark:border-violet-400/30'
			};
		case 'claim_reward':
			return {
				label: 'Klaim Reward',
				badgeClass:
					'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-400/15 dark:text-rose-300 dark:border-rose-400/30'
			};
		case 'refund_claim':
			return {
				label: 'Refund Klaim',
				badgeClass:
					'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30'
			};
		default:
			return {
				label: type,
				badgeClass:
					'bg-neutral-100 text-neutral-700 border-neutral-200 dark:bg-white/10 dark:text-neutral-300 dark:border-white/15'
			};
	}
}

export function getPointClaimStatusMeta(status: string): { label: string; badgeClass: string } {
	switch (status) {
		case 'pending':
			return {
				label: 'Menunggu Verifikasi',
				badgeClass:
					'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/30'
			};
		case 'approved':
			return {
				label: 'Disetujui · Diproses',
				badgeClass:
					'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30'
			};
		case 'fulfilled':
			return {
				label: 'Selesai Diterima',
				badgeClass:
					'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30'
			};
		case 'rejected':
			return {
				label: 'Ditolak (Poin Kembali)',
				badgeClass:
					'bg-red-50 text-red-700 border-red-200 dark:bg-red-400/15 dark:text-red-300 dark:border-red-400/30'
			};
		default:
			return {
				label: status,
				badgeClass:
					'bg-neutral-100 text-neutral-700 border-neutral-200 dark:bg-white/10 dark:text-neutral-300 dark:border-white/15'
			};
	}
}
