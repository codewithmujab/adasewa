<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { ApiResponse } from '#lib/types/api';
	import { ADMIN_BRANCH_LEVEL_TIERS } from '#lib/utils/branch-level';
	import { formatRupiah } from '#lib/utils/catalog';
	import { formatDateId, getOrderStatusMeta } from '#lib/utils/orders';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type BranchCardItem = PageData['branchBreakdown'][number];

	// Modal Atur Target Income Cabang (Super Admin)
	let targetBranch = $state<BranchCardItem | null>(null);
	let targetAmountInput = $state(0);
	let targetNotesInput = $state('');
	let savingTarget = $state(false);
	let targetError = $state<string | null>(null);
	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	function openTargetModal(br: BranchCardItem): void {
		targetBranch = br;
		targetAmountInput = br.performance.targetAmount;
		targetNotesInput = br.performance.targetNotes ?? '';
		targetError = null;
	}

	async function handleSaveTarget(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!targetBranch) return;
		savingTarget = true;
		targetError = null;
		try {
			const response = await fetch('/api/admin/branch-targets', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					branchId: targetBranch.id,
					year: data.selectedYear,
					targetAmount: Math.max(0, Math.trunc(Number(targetAmountInput) || 0)),
					notes: targetNotesInput.trim() || null
				})
			});
			const result = (await response.json()) as ApiResponse<unknown>;
			if (!response.ok || !result.success) {
				targetError = result.message || 'Gagal menyimpan target income cabang.';
				return;
			}
			targetBranch = null;
			toastVariant = 'success';
			toastMessage = result.message || 'Target income cabang berhasil diperbarui.';
			await invalidateAll();
		} catch {
			targetError = 'Gangguan jaringan saat menyimpan target income.';
		} finally {
			savingTarget = false;
		}
	}

	function handleYearChange(year: number): void {
		void goto(`/portal-asw?year=${year}`);
	}
</script>

<svelte:head>
	<title>Dashboard Admin — {data.companyName}</title>
</svelte:head>

<div class="space-y-8">
	<header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
			>
				{data.isSuperAdmin
					? 'Dashboard Owner · Semua Cabang'
					: `Dashboard ${data.assignedBranch?.name ?? 'Admin Cabang'}`}
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				Selamat datang, {data.user.name}
			</h1>
			<p class="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
				{#if data.isSuperAdmin}
					Pantau transaksi semua cabang, harga &amp; stok per cabang, pengembalian barang, dan
					pengaturan {data.companyName}.
				{:else}
					Pantau transaksi sewa, pengembalian barang, harga &amp; stok khusus
					{data.assignedBranch?.name ?? 'cabang Anda'}.
				{/if}
			</p>
		</div>

		<div class="flex flex-wrap gap-2.5">
			<a
				href="/portal-asw/orders"
				class="rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				Kelola Transaksi &amp; Pengembalian
			</a>
			<a
				href="/portal-asw/catalog"
				class="rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-bold text-neutral-800 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:hover:border-white"
			>
				{data.isSuperAdmin ? 'Katalog & Harga Cabang' : 'Atur Harga & Stok Cabang'}
			</a>
		</div>
	</header>

	<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Total Transaksi</p>
			<p class="mt-2 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				{data.stats.totalOrders}
			</p>
			<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
				{data.stats.activeOrders} sewa aktif · {data.stats.returnRequestedOrders} ajukan kembali
			</p>
		</div>

		<a
			href="/portal-asw/orders?tab=needs_verification"
			class="rounded-[2rem] border p-6 shadow-sm transition dark:shadow-none {data.stats
				.needsVerificationOrders > 0
				? 'border-emerald-300 bg-emerald-50 hover:border-emerald-500 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:hover:border-emerald-300'
				: 'border-neutral-200/90 bg-white hover:border-neutral-400 dark:border-white/15 dark:bg-[#0c0c0f] dark:hover:border-white/35'}"
		>
			<p class="text-sm font-medium text-neutral-600 dark:text-neutral-300">
				Perlu Verifikasi Bayar (WA)
			</p>
			<p class="mt-2 text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-300">
				{data.stats.needsVerificationOrders}
			</p>
			<p class="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
				{data.stats.waitingVerificationOrders} sudah kirim bukti WA · Klik untuk cek →
			</p>
		</a>

		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Katalog Barang</p>
			<p class="mt-2 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				{data.stats.totalCatalog}
			</p>
			<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
				{data.stats.publishedCatalog} terbit · {data.stats.totalCategories} kategori
			</p>
		</div>

		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">
				{data.isSuperAdmin ? 'Cabang Aktif' : 'Info Kios Cabang'}
			</p>
			<p class="mt-2 truncate text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
				{data.isSuperAdmin
					? `${data.branches.filter((b) => b.isActive).length} Cabang`
					: (data.assignedBranch?.name ?? data.companyName)}
			</p>
			<a
				href="/portal-asw/branches"
				class="mt-1 inline-block text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
			>
				Kelola cabang &amp; kios →
			</a>
		</div>
	</div>

	{#if !data.isSuperAdmin && data.ownBranchPerformance}
		{@const perf = data.ownBranchPerformance}
		{@const lvl = perf.level}
		{@const tp = perf.targetProgress}
		<section
			class="rounded-[2.25rem] border-2 bg-white p-6 shadow-sm sm:p-7 dark:bg-[#0c0c0f] dark:shadow-none {lvl.cardBorderClass}"
		>
			<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
				<div>
					<div class="flex flex-wrap items-center gap-2">
						<span
							class="inline-flex rounded-full border px-3 py-0.5 text-xs font-bold {lvl.badgeClass}"
						>
							★ Level {lvl.label}
						</span>
						<span class="text-xs font-semibold text-neutral-500 dark:text-neutral-400">
							{lvl.shortRange}
						</span>
					</div>
					<h2 class="mt-2.5 text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
						Level Admin &amp; Target Income {data.assignedBranch?.name ?? 'Cabang'} ({data.selectedYear})
					</h2>
					<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
						Level otomatis mengikuti omzet lunas tahunan cabang · Target income diatur oleh Super Admin.
					</p>
				</div>

				<div class="flex items-center gap-1.5">
					{#each data.selectableYears as yr (yr)}
						<button
							type="button"
							onclick={() => handleYearChange(yr)}
							class="rounded-full px-3.5 py-1.5 text-xs font-bold transition {yr ===
							data.selectedYear
								? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
								: 'border border-neutral-200 bg-surface text-neutral-600 hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-300'}"
						>
							{yr}
						</button>
					{/each}
				</div>
			</div>

			<div class="mt-5 grid gap-4 lg:grid-cols-2">
				<!-- Kartu Progres Level Admin -->
				<div
					class="rounded-[1.5rem] border border-neutral-200/80 bg-surface p-5 dark:border-white/15 dark:bg-black"
				>
					<div class="flex items-baseline justify-between gap-2">
						<p class="text-xs font-bold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
							Omzet Lunas Tahun {data.selectedYear}
						</p>
						<span class="text-xs font-bold {lvl.accentTextClass}">
							{perf.annualPaidOrderCount} transaksi lunas
						</span>
					</div>
					<p class="mt-1.5 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
						{formatRupiah(perf.annualPaidIncome)}
					</p>

					<div class="mt-4">
						<div class="flex items-center justify-between text-xs">
							<span class="text-neutral-600 dark:text-neutral-300">
								{#if lvl.nextLevelLabel}
									Progres menuju <strong>{lvl.nextLevelLabel}</strong>
								{:else}
									<strong>Puncak Glory (≥ Rp1 M) Tercapai!</strong>
								{/if}
							</span>
							<span class="font-bold text-neutral-950 dark:text-white"
								>{lvl.tierProgressPercent}%</span
							>
						</div>
						<div class="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-white/10">
							<div
								class="h-full rounded-full transition-all {lvl.barClass}"
								style={`width: ${lvl.tierProgressPercent}%`}
							></div>
						</div>
						{#if lvl.nextLevelLabel && lvl.remainingToNext > 0}
							<p class="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
								Kurang
								<strong class="text-neutral-950 dark:text-white"
									>{formatRupiah(lvl.remainingToNext)}</strong
								>
								lagi untuk mencapai {lvl.nextLevelLabel}.
							</p>
						{/if}
					</div>

					<div class="mt-4 grid grid-cols-2 gap-2 border-t border-neutral-200/80 pt-3 sm:grid-cols-4 dark:border-white/10">
						{#each ADMIN_BRANCH_LEVEL_TIERS as tier (tier.key)}
							<div
								class="rounded-xl border px-2.5 py-2 text-center {lvl.key === tier.key
									? tier.badgeClass
									: 'border-neutral-200/80 bg-white text-neutral-500 dark:border-white/10 dark:bg-[#0c0c0f] dark:text-neutral-400'}"
							>
								<p class="text-xs font-bold">{tier.label}</p>
								<p class="mt-0.5 text-[10px] leading-tight opacity-85">{tier.shortRange}</p>
							</div>
						{/each}
					</div>
				</div>

				<!-- Kartu Target Income Cabang (Dari Super Admin) -->
				<div
					class="flex flex-col justify-between rounded-[1.5rem] border border-neutral-200/80 bg-surface p-5 dark:border-white/15 dark:bg-black"
				>
					<div>
						<div class="flex items-baseline justify-between gap-2">
							<p
								class="text-xs font-bold tracking-wide text-neutral-500 uppercase dark:text-neutral-400"
							>
								Target Income Cabang {data.selectedYear}
							</p>
							{#if tp.hasTarget}
								<span
									class="rounded-full border px-2.5 py-0.5 text-xs font-bold {tp.isAchieved
										? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300'
										: 'border-neutral-200 bg-white text-neutral-700 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200'}"
								>
									{tp.isAchieved ? '✓ Target Tercapai' : `${tp.percent}% Tercapai`}
								</span>
							{/if}
						</div>

						{#if tp.hasTarget}
							<p class="mt-1.5 text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
								{formatRupiah(tp.targetAmount)}
							</p>
							<div class="mt-4">
								<div class="flex items-center justify-between text-xs">
									<span class="text-neutral-600 dark:text-neutral-300">
										Tercapai: <strong class="text-neutral-950 dark:text-white">{formatRupiah(tp.achievedAmount)}</strong>
									</span>
									<span class="font-bold text-neutral-950 dark:text-white">{tp.percent}%</span>
								</div>
								<div
									class="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-white/10"
								>
									<div
										class="h-full rounded-full transition-all {tp.isAchieved
											? 'bg-emerald-600 dark:bg-emerald-400'
											: 'bg-neutral-950 dark:bg-white'}"
										style={`width: ${tp.percent}%`}
									></div>
								</div>
								<p class="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
									{#if tp.isAchieved}
										<strong class="text-emerald-700 dark:text-emerald-400"
											>Selamat! Target tahunan cabang Anda sudah terlampaui.</strong
										>
									{:else}
										Sisa target yang perlu dikejar:
										<strong class="text-neutral-950 dark:text-white"
											>{formatRupiah(tp.remainingAmount)}</strong
										>
									{/if}
								</p>
							</div>
						{:else}
							<p class="mt-2 text-base font-bold text-neutral-700 dark:text-neutral-300">
								Belum diatur oleh Super Admin
							</p>
							<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
								Target income tahun {data.selectedYear} untuk cabang ini belum ditetapkan. Hubungi
								Owner / Super Admin untuk pengaturan target tahunan.
							</p>
						{/if}
					</div>

					{#if perf.targetNotes}
						<div
							class="mt-4 rounded-xl border border-neutral-200/80 bg-white px-3.5 py-2.5 text-xs text-neutral-600 dark:border-white/10 dark:bg-[#0c0c0f] dark:text-neutral-300"
						>
							<span class="font-bold text-neutral-950 dark:text-white">Catatan Super Admin:</span>
							{perf.targetNotes}
						</div>
					{/if}
				</div>
			</div>
		</section>
	{/if}

	{#if data.isSuperAdmin && data.stats.pendingPointClaims > 0}
		<a
			href="/portal-asw/points#klaim-masuk"
			class="flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border border-amber-300 bg-amber-50 px-6 py-4 transition hover:border-amber-500 dark:border-amber-400/35 dark:bg-amber-400/15 dark:hover:border-amber-300"
		>
			<div>
				<p class="text-sm font-bold text-amber-900 dark:text-amber-200">
					★ {data.stats.pendingPointClaims} Pengajuan Klaim Poin Menunggu Verifikasi
				</p>
				<p class="text-xs text-amber-800/85 dark:text-amber-200/85">
					Ada penyewa yang mengajukan Klaim 1 / Klaim 2 / Klaim 3. Klik untuk tinjau &amp; proses.
				</p>
			</div>
			<span
				class="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
			>
				Proses Klaim →
			</span>
		</a>
	{/if}

	{#if data.isSuperAdmin && data.branchBreakdown.length > 0}
		<section
			class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-7 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
				<div>
					<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
						Performa, Level Admin &amp; Target Income Per Cabang ({data.selectedYear})
					</h2>
					<p class="text-xs text-neutral-500 dark:text-neutral-400">
						Level otomatis: Epic (0–50jt) · Mytic (50–250jt) · Legend (250–500jt) · Glory (500jt–1M) / tahun.
					</p>
				</div>
				<div class="flex flex-wrap items-center gap-2">
					<div class="flex items-center gap-1">
						{#each data.selectableYears as yr (yr)}
							<button
								type="button"
								onclick={() => handleYearChange(yr)}
								class="rounded-full px-3 py-1 text-xs font-bold transition {yr ===
								data.selectedYear
									? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
									: 'border border-neutral-200 bg-surface text-neutral-600 hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-300'}"
							>
								{yr}
							</button>
						{/each}
					</div>
					<a
						href={`/portal-asw/branches?year=${data.selectedYear}`}
						class="text-xs font-bold text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
					>
						Kelola cabang →
					</a>
				</div>
			</div>
			<div class="mt-5 grid gap-4 sm:grid-cols-2">
				{#each data.branchBreakdown as br (br.id)}
					{@const perf = br.performance}
					{@const lvl = perf.level}
					{@const tp = perf.targetProgress}
					<div
						class="flex flex-col justify-between gap-4 rounded-[1.5rem] border border-neutral-200 bg-surface p-5 dark:border-white/15 dark:bg-black"
					>
						<div class="flex items-start justify-between gap-3">
							<div>
								<div class="flex flex-wrap items-center gap-2">
									<span
										class="rounded-full bg-neutral-950 px-2.5 py-0.5 font-mono text-xs font-semibold text-white dark:bg-white dark:text-black"
									>
										{br.code}
									</span>
									<span
										class="rounded-full border px-2.5 py-0.5 text-xs font-bold {lvl.badgeClass}"
									>
										Level {lvl.label}
									</span>
								</div>
								<p class="mt-2 text-sm font-bold text-neutral-950 dark:text-white">{br.name}</p>
								<p class="text-xs text-neutral-500 dark:text-neutral-400">
									WA CS: {br.phone} · Total: {br.orderCount} transaksi
								</p>
							</div>
							<button
								type="button"
								onclick={() => openTargetModal(br)}
								class="shrink-0 rounded-full border border-neutral-300 bg-white px-3 py-1 text-xs font-bold text-neutral-800 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
							>
								Atur Target
							</button>
						</div>

						<div class="space-y-2.5 border-t border-neutral-200/80 pt-3 text-xs dark:border-white/10">
							<div class="flex items-baseline justify-between gap-2">
								<span class="text-neutral-500 dark:text-neutral-400"
									>Omzet Lunas {data.selectedYear}</span
								>
								<strong class="text-sm text-emerald-700 dark:text-emerald-400">
									{formatRupiah(perf.annualPaidIncome)}
								</strong>
							</div>
							<div class="flex items-baseline justify-between gap-2">
								<span class="text-neutral-500 dark:text-neutral-400"
									>Target Income {data.selectedYear}</span
								>
								<strong class="text-neutral-950 dark:text-white">
									{tp.hasTarget ? formatRupiah(tp.targetAmount) : 'Belum diatur'}
								</strong>
							</div>
							{#if tp.hasTarget}
								<div>
									<div
										class="h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-white/10"
									>
										<div
											class="h-full rounded-full transition-all {tp.isAchieved
												? 'bg-emerald-600 dark:bg-emerald-400'
												: lvl.barClass}"
											style={`width: ${tp.percent}%`}
										></div>
									</div>
									<div class="mt-1 flex items-center justify-between text-[11px]">
										<span class="font-bold {tp.isAchieved ? 'text-emerald-700 dark:text-emerald-400' : 'text-neutral-600 dark:text-neutral-300'}">
											{tp.percent}% dari target
										</span>
										<span class="text-neutral-500 dark:text-neutral-400">
											{tp.isAchieved ? '✓ Tercapai' : `Kurang ${formatRupiah(tp.remainingAmount)}`}
										</span>
									</div>
								</div>
							{/if}
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<div class="grid gap-6 lg:grid-cols-2">
		<section
			class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex items-center justify-between">
				<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
					Transaksi Sewa Terbaru
				</h2>
				<a
					href="/portal-asw/orders"
					class="text-xs font-bold text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
				>
					Kelola semua →
				</a>
			</div>

			{#if data.recentOrders.length > 0}
				<ul class="mt-4 divide-y divide-neutral-200/80 dark:divide-white/10">
					{#each data.recentOrders as ord (ord.id)}
						{@const meta = getOrderStatusMeta(ord.orderStatus)}
						<li class="flex items-center justify-between gap-4 py-3.5">
							<div class="min-w-0">
								<p class="truncate text-sm font-bold text-neutral-950 dark:text-white">
									{ord.orderCode} · {ord.customerName}
								</p>
								<p class="truncate text-xs text-neutral-500 dark:text-neutral-400">
									{#if ord.branchName}
										<span class="font-bold text-emerald-700 dark:text-emerald-400"
											>{ord.branchName}</span
										> ·
									{/if}
									{formatDateId(ord.startDate)} – {formatDateId(ord.endDate)} ·
									{formatRupiah(ord.totalAmount)}
								</p>
							</div>
							<span
								class="shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-bold {meta.badgeClass}"
							>
								{meta.label}
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-6 text-sm text-neutral-500">Belum ada transaksi penyewaan yang masuk.</p>
			{/if}
		</section>

		<section
			class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex items-center justify-between">
				<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
					Katalog Barang Terbaru
				</h2>
				<a
					href="/portal-asw/catalog"
					class="text-xs font-bold text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
				>
					Lihat semua ({data.stats.totalCatalog}) →
				</a>
			</div>

			{#if data.recentCatalogItems.length > 0}
				<ul class="mt-4 divide-y divide-neutral-200/80 dark:divide-white/10">
					{#each data.recentCatalogItems as item (item.id)}
						<li class="flex items-center justify-between gap-4 py-3.5">
							<div class="min-w-0">
								<p class="truncate text-sm font-bold text-neutral-950 dark:text-white">
									{item.name}
								</p>
								<p class="truncate text-xs text-neutral-500 dark:text-neutral-400">
									{item.pricePerDay !== null
										? `${formatRupiah(item.pricePerDay)} / ${item.unitLabel}`
										: 'Tarif: Tanya CS'}
								</p>
							</div>
							<span
								class="shrink-0 rounded-full px-3 py-0.5 text-xs font-bold {item.isPublished
									? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300'
									: 'border border-neutral-200 bg-surface text-neutral-600 dark:border-white/15 dark:bg-white/10 dark:text-neutral-300'}"
							>
								{item.isPublished ? 'Terbit' : 'Draft'}
							</span>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-6 text-sm text-neutral-500">Belum ada barang katalog.</p>
			{/if}
		</section>
	</div>
</div>

<Modal
	open={Boolean(targetBranch)}
	title={targetBranch
		? `Atur Target Income — ${targetBranch.name} (${data.selectedYear})`
		: 'Atur Target Income Cabang'}
	subtitle="Target income tahunan ditetapkan oleh Super Admin dan tampil otomatis pada dashboard admin cabang."
	maxWidthClass="max-w-md"
	onClose={() => (targetBranch = null)}
>
	{#if targetBranch}
		<form onsubmit={handleSaveTarget} class="space-y-4">
			{#if targetError}
				<div
					role="alert"
					class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
				>
					{targetError}
				</div>
			{/if}

			<div
				class="rounded-2xl border border-neutral-200/80 bg-surface p-3.5 text-xs dark:border-white/10 dark:bg-black"
			>
				<p class="text-neutral-500 dark:text-neutral-400">
					Omzet Lunas {data.selectedYear} saat ini:
					<strong class="ml-1 text-emerald-700 dark:text-emerald-400"
						>{formatRupiah(targetBranch.performance.annualPaidIncome)}</strong
					>
				</p>
				<p class="mt-1 text-neutral-500 dark:text-neutral-400">
					Level saat ini:
					<strong class="ml-1 text-neutral-950 dark:text-white"
						>Level {targetBranch.performance.level.label}</strong
					>
				</p>
			</div>

			<div>
				<label
					for="dash-target-amt"
					class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
				>
					Target Income Tahunan {data.selectedYear} (Rp) *
				</label>
				<input
					id="dash-target-amt"
					type="number"
					min="0"
					max="100000000000"
					step="1000000"
					required
					bind:value={targetAmountInput}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
				<div class="mt-2 flex flex-wrap gap-1.5">
					{#each [
						{ label: '50 jt (Epic)', amount: 50_000_000 },
						{ label: '250 jt (Mytic)', amount: 250_000_000 },
						{ label: '500 jt (Legend)', amount: 500_000_000 },
						{ label: '1 M (Glory)', amount: 1_000_000_000 }
					] as preset (preset.amount)}
						<button
							type="button"
							onclick={() => (targetAmountInput = preset.amount)}
							class="rounded-full border border-neutral-200 bg-surface px-2.5 py-1 text-[11px] font-bold text-neutral-700 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200 dark:hover:border-white"
						>
							{preset.label}
						</button>
					{/each}
				</div>
			</div>

			<div>
				<label
					for="dash-target-note"
					class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
				>
					Catatan Target (Opsional)
				</label>
				<textarea
					id="dash-target-note"
					rows="2"
					maxlength="400"
					bind:value={targetNotesInput}
					placeholder="Mis. Fokus paket event kampus & korporat semester 2"
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>

			<div class="flex justify-end gap-2 pt-2">
				<button
					type="button"
					onclick={() => (targetBranch = null)}
					class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 dark:border-white/20 dark:text-neutral-200"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={savingTarget}
					class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{savingTarget ? 'Menyimpan...' : 'Simpan Target Income'}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
