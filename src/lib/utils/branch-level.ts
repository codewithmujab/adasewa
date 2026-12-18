export type AdminBranchLevelKey = 'epic' | 'mytic' | 'legend' | 'glory';

export interface AdminBranchLevelTier {
	key: AdminBranchLevelKey;
	label: string;
	shortRange: string;
	minIncome: number;
	maxIncome: number;
	badgeClass: string;
	cardBorderClass: string;
	barClass: string;
	accentTextClass: string;
}

export const ADMIN_BRANCH_LEVEL_TIERS: readonly AdminBranchLevelTier[] = [
	{
		key: 'epic',
		label: 'Epic',
		shortRange: 'Rp0 – Rp50 jt / tahun',
		minIncome: 0,
		maxIncome: 50_000_000,
		badgeClass:
			'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200',
		cardBorderClass: 'border-violet-300/80 dark:border-violet-400/35',
		barClass: 'bg-violet-600 dark:bg-violet-400',
		accentTextClass: 'text-violet-700 dark:text-violet-300'
	},
	{
		key: 'mytic',
		label: 'Mytic',
		shortRange: 'Rp50 jt – Rp250 jt / tahun',
		minIncome: 50_000_000,
		maxIncome: 250_000_000,
		badgeClass:
			'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200',
		cardBorderClass: 'border-sky-300/80 dark:border-sky-400/35',
		barClass: 'bg-sky-600 dark:bg-sky-400',
		accentTextClass: 'text-sky-700 dark:text-sky-300'
	},
	{
		key: 'legend',
		label: 'Legend',
		shortRange: 'Rp250 jt – Rp500 jt / tahun',
		minIncome: 250_000_000,
		maxIncome: 500_000_000,
		badgeClass:
			'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200',
		cardBorderClass: 'border-amber-300/80 dark:border-amber-400/35',
		barClass: 'bg-amber-500 dark:bg-amber-400',
		accentTextClass: 'text-amber-700 dark:text-amber-300'
	},
	{
		key: 'glory',
		label: 'Glory',
		shortRange: 'Rp500 jt – Rp1 M / tahun',
		minIncome: 500_000_000,
		maxIncome: 1_000_000_000,
		badgeClass:
			'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-200',
		cardBorderClass: 'border-rose-300/80 dark:border-rose-400/35',
		barClass: 'bg-rose-600 dark:bg-rose-400',
		accentTextClass: 'text-rose-700 dark:text-rose-300'
	}
] as const;

export interface ResolvedBranchLevel {
	key: AdminBranchLevelKey;
	label: string;
	shortRange: string;
	annualIncome: number;
	minIncome: number;
	maxIncome: number;
	badgeClass: string;
	cardBorderClass: string;
	barClass: string;
	accentTextClass: string;
	nextLevelLabel: string | null;
	nextLevelMinIncome: number | null;
	remainingToNext: number;
	tierProgressPercent: number;
}

export function resolveBranchLevel(annualIncome: number): ResolvedBranchLevel {
	const safeIncome = Math.max(0, Math.trunc(Number(annualIncome) || 0));
	const epic = ADMIN_BRANCH_LEVEL_TIERS[0]!;
	const mytic = ADMIN_BRANCH_LEVEL_TIERS[1]!;
	const legend = ADMIN_BRANCH_LEVEL_TIERS[2]!;
	const glory = ADMIN_BRANCH_LEVEL_TIERS[3]!;

	if (safeIncome >= glory.minIncome) {
		const span = glory.maxIncome - glory.minIncome;
		const progress = Math.min(100, Math.round(((safeIncome - glory.minIncome) / span) * 100));
		return {
			...glory,
			annualIncome: safeIncome,
			nextLevelLabel: safeIncome >= glory.maxIncome ? null : 'Puncak Glory (1M)',
			nextLevelMinIncome: safeIncome >= glory.maxIncome ? null : glory.maxIncome,
			remainingToNext: Math.max(0, glory.maxIncome - safeIncome),
			tierProgressPercent: progress
		};
	}

	if (safeIncome >= legend.minIncome) {
		const span = glory.minIncome - legend.minIncome;
		const progress = Math.min(100, Math.round(((safeIncome - legend.minIncome) / span) * 100));
		return {
			...legend,
			annualIncome: safeIncome,
			nextLevelLabel: glory.label,
			nextLevelMinIncome: glory.minIncome,
			remainingToNext: Math.max(0, glory.minIncome - safeIncome),
			tierProgressPercent: progress
		};
	}

	if (safeIncome >= mytic.minIncome) {
		const span = legend.minIncome - mytic.minIncome;
		const progress = Math.min(100, Math.round(((safeIncome - mytic.minIncome) / span) * 100));
		return {
			...mytic,
			annualIncome: safeIncome,
			nextLevelLabel: legend.label,
			nextLevelMinIncome: legend.minIncome,
			remainingToNext: Math.max(0, legend.minIncome - safeIncome),
			tierProgressPercent: progress
		};
	}

	const span = mytic.minIncome - epic.minIncome;
	const progress = Math.min(100, Math.round(((safeIncome - epic.minIncome) / span) * 100));
	return {
		...epic,
		annualIncome: safeIncome,
		nextLevelLabel: mytic.label,
		nextLevelMinIncome: mytic.minIncome,
		remainingToNext: Math.max(0, mytic.minIncome - safeIncome),
		tierProgressPercent: progress
	};
}

export interface BranchTargetProgress {
	targetAmount: number;
	achievedAmount: number;
	remainingAmount: number;
	percent: number;
	isAchieved: boolean;
	hasTarget: boolean;
}

export function calculateBranchTargetProgress(
	annualIncome: number,
	targetAmount: number
): BranchTargetProgress {
	const achieved = Math.max(0, Math.trunc(Number(annualIncome) || 0));
	const target = Math.max(0, Math.trunc(Number(targetAmount) || 0));
	if (target <= 0) {
		return {
			targetAmount: 0,
			achievedAmount: achieved,
			remainingAmount: 0,
			percent: 0,
			isAchieved: false,
			hasTarget: false
		};
	}
	const rawPercent = Math.round((achieved / target) * 100);
	return {
		targetAmount: target,
		achievedAmount: achieved,
		remainingAmount: Math.max(0, target - achieved),
		percent: Math.min(100, rawPercent),
		isAchieved: achieved >= target,
		hasTarget: true
	};
}

export function getCurrentWibYear(now = new Date()): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: 'Asia/Jakarta',
		year: 'numeric'
	}).formatToParts(now);
	const yearStr = parts.find((p) => p.type === 'year')?.value;
	const parsed = Number(yearStr);
	return Number.isFinite(parsed) && parsed >= 2020 ? parsed : now.getUTCFullYear();
}

export function getSelectableTargetYears(currentYear = getCurrentWibYear()): number[] {
	return [currentYear - 1, currentYear, currentYear + 1];
}
