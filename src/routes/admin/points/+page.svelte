<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { CmsPointClaimTier, PointTransaction } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { formatRupiah } from '#lib/utils/catalog';
	import { resolvePointRules } from '#lib/utils/cms';
	import { formatDateTimeId } from '#lib/utils/orders';
	import {
		calculatePointDiscountIdr,
		formatPointAccountNumber,
		getPointCalculationExamples,
		getPointClaimStatusMeta,
		getPointTxMeta
	} from '#lib/utils/points';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type AccountRow = PageData['accounts'][number];
	type ClaimRow = PageData['claims'][number];

	let accounts = $state<AccountRow[]>([]);
	let transactions = $state<PointTransaction[]>([]);
	let claims = $state<ClaimRow[]>([]);
	let totalTransactionsCount = $state(0);
	let search = $state('');
	let claimStatusFilter = $state<'all' | 'pending' | 'approved' | 'fulfilled' | 'rejected'>('all');

	let adjustingAccount = $state<AccountRow | null>(null);
	let adjustMode = $state<'add' | 'deduct'>('add');
	let adjustAmount = $state(10);
	let adjustDesc = $state('');
	let busy = $state(false);

	// Modal Proses Klaim Poin Penyewa
	let processingClaim = $state<ClaimRow | null>(null);
	let nextClaimStatus = $state<'approved' | 'fulfilled' | 'rejected'>('approved');
	let claimAdminNote = $state('');
	let processingClaimBusy = $state(false);

	// Modal Atur Aturan Poin & Tier Klaim (DB company_settings.cms_config.pointRules)
	let rulesModalOpen = $state(false);
	let ruleEarnBaseIdr = $state(50_000_000);
	let ruleEarnMultiplier = $state(1000);
	let ruleValueIdr = $state(500);
	let ruleMaxRedeemPercent = $state(50);
	let ruleClaimTiers = $state<CmsPointClaimTier[]>([]);
	let savingRules = $state(false);

	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	let pointRules = $derived(resolvePointRules(data.settings));
	let formulaExamples = $derived(getPointCalculationExamples(pointRules));
	let modalFormulaExamples = $derived(
		getPointCalculationExamples({
			earnBaseIdr: Math.max(1000, Math.trunc(Number(ruleEarnBaseIdr) || 50_000_000)),
			earnMultiplier: Math.max(1, Math.trunc(Number(ruleEarnMultiplier) || 1000))
		})
	);
	let pendingClaimsCount = $derived(claims.filter((c) => c.status === 'pending').length);
	let filteredClaims = $derived(
		claimStatusFilter === 'all' ? claims : claims.filter((c) => c.status === claimStatusFilter)
	);

	$effect(() => {
		accounts = data.accounts;
		transactions = data.recentTransactions;
		claims = data.claims;
		totalTransactionsCount = data.totalTransactionsCount;
	});

	function openRulesModal(): void {
		ruleEarnBaseIdr = pointRules.earnBaseIdr;
		ruleEarnMultiplier = pointRules.earnMultiplier;
		ruleValueIdr = pointRules.valueIdr;
		ruleMaxRedeemPercent = Math.round(pointRules.maxRedeemRatio * 100);
		ruleClaimTiers = pointRules.claimTiers.map((t) => ({ ...t }));
		rulesModalOpen = true;
	}

	function openProcessClaimModal(claim: ClaimRow): void {
		processingClaim = claim;
		nextClaimStatus = claim.status === 'pending' ? 'approved' : 'fulfilled';
		claimAdminNote = claim.adminNote ?? '';
	}

	async function handleProcessClaim(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!processingClaim) return;
		processingClaimBusy = true;
		try {
			const response = await fetch(`/api/admin/points/claims/${processingClaim.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					status: nextClaimStatus,
					adminNote: claimAdminNote.trim() || null
				})
			});
			const result = (await response.json()) as ApiResponse<unknown>;
			if (!response.ok || !result.success) {
				toastVariant = 'error';
				toastMessage = result.message || 'Gagal memproses klaim poin.';
				return;
			}
			processingClaim = null;
			toastVariant = 'success';
			toastMessage = result.message || 'Status klaim poin berhasil diperbarui.';
			await invalidateAll();
		} catch {
			toastVariant = 'error';
			toastMessage = 'Gangguan jaringan saat memproses klaim poin.';
		} finally {
			processingClaimBusy = false;
		}
	}

	async function handleSaveRules(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		savingRules = true;
		try {
			const cleanBase = Math.max(1000, Math.trunc(Number(ruleEarnBaseIdr) || 50_000_000));
			const cleanMultiplier = Math.max(1, Math.trunc(Number(ruleEarnMultiplier) || 1000));
			const derivedUnit = Math.max(1000, Math.round(cleanBase / cleanMultiplier));
			const ratio = Math.max(0.05, Math.min(1, (Number(ruleMaxRedeemPercent) || 50) / 100));
			const cleanTiers = ruleClaimTiers.map((t) => ({
				tierKey: t.tierKey,
				label: t.label.trim(),
				pointsRequired: Math.max(1, Math.trunc(Number(t.pointsRequired) || 1)),
				rewardTitle: t.rewardTitle.trim(),
				rewardDescription: t.rewardDescription.trim()
			}));
			const response = await fetch('/api/settings', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					companyName: data.settings.companyName,
					tagline: data.settings.tagline,
					aboutShort: data.settings.aboutShort,
					aboutFull: data.settings.aboutFull,
					vision: data.settings.vision,
					mission: data.settings.mission,
					email: data.settings.email,
					phone: data.settings.phone,
					address: data.settings.address,
					logoKey: data.settings.logoKey,
					logoUrl: data.settings.logoUrl,
					imageKey: data.settings.imageKey,
					imageUrl: data.settings.imageUrl,
					socialLinks: data.settings.socialLinks,
					cmsConfig: {
						...(data.settings.cmsConfig ?? {}),
						pointRules: {
							earnBaseIdr: cleanBase,
							earnMultiplier: cleanMultiplier,
							earnUnitIdr: derivedUnit,
							valueIdr: Math.max(100, Math.trunc(Number(ruleValueIdr) || 500)),
							maxRedeemRatio: ratio,
							claimTiers: cleanTiers
						}
					},
					metaTitle: data.settings.metaTitle,
					metaDescription: data.settings.metaDescription
				})
			});
			const result = (await response.json()) as ApiResponse<unknown>;
			if (!response.ok || !result.success) {
				toastVariant = 'error';
				toastMessage = result.message || 'Gagal menyimpan aturan poin.';
				return;
			}
			rulesModalOpen = false;
			toastVariant = 'success';
			toastMessage = 'Aturan rumus poin & tier klaim berhasil disimpan ke database.';
			await invalidateAll();
		} catch {
			toastVariant = 'error';
			toastMessage = 'Gangguan jaringan saat menyimpan aturan poin.';
		} finally {
			savingRules = false;
		}
	}

	let accountNameById = $derived(new Map<string, string>(accounts.map((a) => [a.id, a.name])));

	let totalPointsCirculating = $derived(
		accounts.reduce((acc, row) => acc + row.pointBalance, 0)
	);

	let filteredAccounts = $derived.by(() => {
		const q = search.trim().toLowerCase();
		if (!q) return accounts;
		return accounts.filter(
			(a) =>
				a.name.toLowerCase().includes(q) ||
				a.email.toLowerCase().includes(q) ||
				formatPointAccountNumber(a.id).toLowerCase().includes(q)
		);
	});

	function openAdjust(acc: AccountRow): void {
		adjustingAccount = acc;
		adjustMode = 'add';
		adjustAmount = 10;
		adjustDesc = '';
	}

	async function handleAdjustSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!adjustingAccount) return;

		const cleanAmount = Math.max(1, Math.trunc(Number(adjustAmount) || 0));
		const delta = adjustMode === 'add' ? cleanAmount : -cleanAmount;

		busy = true;
		try {
			const response = await fetch('/api/admin/points', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					userId: adjustingAccount.id,
					delta,
					description: adjustDesc.trim()
				})
			});

			const result = (await response.json()) as ApiResponse<{
				userId: string;
				newBalance: number;
				transaction: PointTransaction;
			}>;

			if (!response.ok || !result.success || !result.data) {
				toastVariant = 'error';
				toastMessage = result.message || 'Gagal menyesuaikan saldo poin.';
				return;
			}

			const { userId, newBalance, transaction } = result.data;
			accounts = accounts.map((a) =>
				a.id === userId ? { ...a, pointBalance: newBalance } : a
			);
			transactions = [transaction, ...transactions];
			totalTransactionsCount += 1;
			adjustingAccount = null;
			toastVariant = 'success';
			toastMessage = result.message || 'Saldo Rekening Poin berhasil diperbarui.';
		} catch {
			toastVariant = 'error';
			toastMessage = 'Gangguan jaringan saat menyesuaikan poin.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Rekening Poin Penyewa — Admin {data.companyName}</title>
</svelte:head>

<div class="space-y-6">
	<header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
			>
				Loyalitas Penyewa
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				Rekening Poin Sewa
			</h1>
			<p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
				Rumus aktif:
				<strong class="text-neutral-950 dark:text-white">
					Harga barang / {formatRupiah(pointRules.earnBaseIdr)} × {pointRules.earnMultiplier.toLocaleString('id-ID')}
				</strong>
				· Tukar checkout:
				<strong class="text-neutral-950 dark:text-white"
					>1 Poin = {formatRupiah(pointRules.valueIdr)}</strong
				>
				(maks. <strong class="text-neutral-950 dark:text-white">{Math.round(pointRules.maxRedeemRatio * 100)}%</strong>).
			</p>
		</div>

		<button
			type="button"
			onclick={openRulesModal}
			class="inline-flex items-center justify-center rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-black dark:text-white dark:hover:border-white dark:hover:bg-white/10"
		>
			⚙ Atur Rumus &amp; Tier Klaim
		</button>
	</header>

	<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Total Poin Beredar</p>
			<p class="mt-2 text-2xl font-bold text-neutral-950 dark:text-white">
				{totalPointsCirculating.toLocaleString('id-ID')}
				<span class="text-sm font-bold text-amber-700 dark:text-amber-300">Poin</span>
			</p>
			<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
				Nilai tukar: {formatRupiah(calculatePointDiscountIdr(totalPointsCirculating, pointRules))}
			</p>
		</div>

		<div
			class="rounded-[2rem] border p-5 shadow-sm dark:shadow-none {pendingClaimsCount > 0
				? 'border-amber-300 bg-amber-50 dark:border-amber-400/35 dark:bg-amber-400/15'
				: 'border-neutral-200/90 bg-white dark:border-white/15 dark:bg-[#0c0c0f]'}"
		>
			<p class="text-sm font-medium text-neutral-600 dark:text-neutral-300">
				Klaim Poin Menunggu
			</p>
			<p class="mt-2 text-2xl font-bold text-amber-700 dark:text-amber-300">
				{pendingClaimsCount}
			</p>
			<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
				Total {claims.length} pengajuan klaim tercatat
			</p>
		</div>

		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">
				Rekening Poin Terdaftar
			</p>
			<p class="mt-2 text-2xl font-bold text-neutral-950 dark:text-white">{accounts.length}</p>
			<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">Akun penyewa &amp; admin</p>
		</div>

		<div
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">
				Total Mutasi Tercatat
			</p>
			<p class="mt-2 text-2xl font-bold text-neutral-950 dark:text-white">
				{totalTransactionsCount.toLocaleString('id-ID')}
			</p>
			<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
				Masuk, klaim, tukar &amp; koreksi
			</p>
		</div>
	</div>

	<!-- Ringkasan Rumus Perhitungan & Tier Klaim Aktif -->
	<div class="grid gap-4 lg:grid-cols-12">
		<section
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm lg:col-span-5 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<h2 class="text-sm font-bold text-neutral-950 dark:text-white">Contoh Perhitungan Poin</h2>
			<p class="mt-0.5 font-mono text-xs text-neutral-500 dark:text-neutral-400">
				Harga barang / {pointRules.earnBaseIdr.toLocaleString('id-ID')} × {pointRules.earnMultiplier.toLocaleString('id-ID')}
			</p>
			<ul class="mt-3 space-y-1.5 text-xs">
				{#each formulaExamples as ex (ex.amount)}
					<li
						class="flex items-center justify-between rounded-xl border border-neutral-200/80 bg-surface px-3.5 py-2 dark:border-white/10 dark:bg-black"
					>
						<span class="text-neutral-600 dark:text-neutral-300"
							>Jika harga barang <strong class="text-neutral-950 dark:text-white"
								>{formatRupiah(ex.amount)}</strong
							></span
						>
						<span class="font-mono font-bold text-emerald-700 dark:text-emerald-400"
							>{ex.points.toLocaleString('id-ID')} Poin</span
						>
					</li>
				{/each}
			</ul>
		</section>

		<section
			class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm lg:col-span-7 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex items-center justify-between gap-2">
				<h2 class="text-sm font-bold text-neutral-950 dark:text-white">
					Tier Klaim Poin Aktif
				</h2>
				<button
					type="button"
					onclick={openRulesModal}
					class="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
				>
					Edit Hadiah ✎
				</button>
			</div>
			<div class="mt-3 grid gap-3 sm:grid-cols-3">
				{#each pointRules.claimTiers as tier (tier.tierKey)}
					<div
						class="rounded-2xl border border-neutral-200/80 bg-surface p-3.5 dark:border-white/10 dark:bg-black"
					>
						<div class="flex items-center justify-between gap-1">
							<span
								class="rounded-full bg-neutral-950 px-2.5 py-0.5 text-[11px] font-bold text-white dark:bg-white dark:text-black"
							>
								{tier.label}
							</span>
							<span class="font-mono text-xs font-bold text-amber-700 dark:text-amber-300">
								{tier.pointsRequired.toLocaleString('id-ID')} poin
							</span>
						</div>
						<p class="mt-2 text-xs font-bold text-neutral-950 dark:text-white">
							{tier.rewardTitle}
						</p>
						<p class="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
							{tier.rewardDescription}
						</p>
					</div>
				{/each}
			</div>
		</section>
	</div>

	<!-- Pengajuan Klaim Poin Penyewa -->
	<section
		id="klaim-masuk"
		class="scroll-mt-24 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
			<div>
				<h2 class="text-base font-bold text-neutral-950 dark:text-white">
					Pengajuan Klaim Poin Penyewa ({claims.length})
				</h2>
				<p class="text-xs text-neutral-500 dark:text-neutral-400">
					Verifikasi klaim hadiah Klaim 1 / Klaim 2 / Klaim 3. Menolak klaim otomatis mengembalikan
					poin penyewa.
				</p>
			</div>
			<div class="flex flex-wrap gap-1.5">
				{#each [
					{ id: 'all', label: `Semua (${claims.length})` },
					{ id: 'pending', label: `Menunggu (${pendingClaimsCount})` },
					{ id: 'approved', label: 'Disetujui' },
					{ id: 'fulfilled', label: 'Selesai' },
					{ id: 'rejected', label: 'Ditolak' }
				] as tab (tab.id)}
					<button
						type="button"
						onclick={() =>
							(claimStatusFilter = tab.id as
								| 'all'
								| 'pending'
								| 'approved'
								| 'fulfilled'
								| 'rejected')}
						class="rounded-full px-3.5 py-1.5 text-xs font-bold transition {claimStatusFilter ===
						tab.id
							? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
							: 'border border-neutral-200 bg-surface text-neutral-600 hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-300'}"
					>
						{tab.label}
					</button>
				{/each}
			</div>
		</div>

		{#if filteredClaims.length > 0}
			<div class="mt-4 overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead
						class="border-b border-neutral-200/80 text-xs text-neutral-600 dark:border-white/10 dark:text-neutral-400"
					>
						<tr>
							<th class="py-2.5 pr-3 font-semibold">Kode &amp; Waktu</th>
							<th class="px-2 py-2.5 font-semibold">Penyewa</th>
							<th class="px-2 py-2.5 font-semibold">Tier &amp; Hadiah</th>
							<th class="px-2 py-2.5 text-right font-semibold">Poin</th>
							<th class="px-2 py-2.5 font-semibold">Status</th>
							<th class="py-2.5 pl-2 text-right font-semibold">Aksi</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
						{#each filteredClaims as claim (claim.id)}
							{@const meta = getPointClaimStatusMeta(claim.status)}
							<tr class="transition hover:bg-surface/80 dark:hover:bg-white/[0.03]">
								<td class="py-3 pr-3 whitespace-nowrap">
									<p class="font-mono text-xs font-bold text-neutral-950 dark:text-white">
										{claim.claimCode}
									</p>
									<p class="text-xs text-neutral-500 dark:text-neutral-400">
										{formatDateTimeId(claim.createdAt)}
									</p>
								</td>
								<td class="px-2 py-3">
									<p class="font-bold text-neutral-950 dark:text-white">{claim.customerName}</p>
									<p class="text-xs text-neutral-500 dark:text-neutral-400">{claim.customerEmail}</p>
								</td>
								<td class="px-2 py-3">
									<p class="font-semibold text-neutral-950 dark:text-white">
										{claim.tierLabel} · {claim.rewardTitle}
									</p>
									{#if claim.customerNote}
										<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
											Catatan penyewa: {claim.customerNote}
										</p>
									{/if}
									{#if claim.adminNote}
										<p class="mt-0.5 text-xs text-sky-700 dark:text-sky-300">
											Catatan admin: {claim.adminNote}
										</p>
									{/if}
								</td>
								<td
									class="px-2 py-3 text-right font-mono font-bold text-amber-700 dark:text-amber-300"
								>
									{claim.pointsCost.toLocaleString('id-ID')}
								</td>
								<td class="px-2 py-3">
									<span
										class="inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold {meta.badgeClass}"
									>
										{meta.label}
									</span>
								</td>
								<td class="py-3 pl-2 text-right">
									{#if claim.status === 'pending' || claim.status === 'approved'}
										<button
											type="button"
											onclick={() => openProcessClaimModal(claim)}
											class="rounded-full bg-neutral-950 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
										>
											Proses
										</button>
									{:else}
										<span class="text-xs text-neutral-400 dark:text-neutral-500">Selesai</span>
									{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="mt-4 text-sm text-neutral-500 dark:text-neutral-400">
				Belum ada pengajuan klaim poin pada filter ini.
			</p>
		{/if}
	</section>

	<!-- Daftar Rekening Poin Penyewa -->
	<section
		class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<div class="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
			<h2 class="text-base font-bold text-neutral-950 dark:text-white">
				Saldo Rekening Poin Penyewa
			</h2>
			<input
				type="search"
				bind:value={search}
				placeholder="Cari nama, email, atau no. rekening poin..."
				class="w-full rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none sm:max-w-xs dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
			/>
		</div>

		<div class="mt-4 overflow-x-auto">
			<table class="w-full text-left text-sm">
				<thead
					class="border-b border-neutral-200/80 text-xs text-neutral-600 dark:border-white/10 dark:text-neutral-400"
				>
					<tr>
						<th class="py-3 pr-4 font-semibold">Pemilik Rekening</th>
						<th class="px-3 py-3 font-semibold">No. Rekening Poin</th>
						<th class="px-3 py-3 font-semibold">Saldo Poin</th>
						<th class="py-3 pl-3 text-right font-semibold">Aksi</th>
					</tr>
				</thead>
				<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
					{#each filteredAccounts as acc (acc.id)}
						<tr class="transition hover:bg-surface/80 dark:hover:bg-white/[0.03]">
							<td class="py-3.5 pr-4">
								<p class="font-bold text-neutral-950 dark:text-white">
									{acc.name}
									{#if acc.role === 'admin' || acc.role === 'branch_admin'}
										<span
											class="ml-1.5 rounded-full border border-neutral-200 bg-surface px-2 py-0.5 text-xs font-bold text-neutral-700 dark:border-white/15 dark:bg-white/10 dark:text-neutral-200"
										>
											{acc.role === 'admin' ? 'Owner' : 'Admin Cabang'}
										</span>
									{/if}
								</p>
								<p class="text-xs text-neutral-500 dark:text-neutral-400">{acc.email}</p>
							</td>
							<td class="px-3 py-3.5 font-mono text-xs text-neutral-600 dark:text-neutral-300">
								{formatPointAccountNumber(acc.id)}
							</td>
							<td class="px-3 py-3.5">
								<p class="text-sm font-semibold text-amber-700 dark:text-amber-300">
									★ {acc.pointBalance.toLocaleString('id-ID')} Poin
								</p>
								<p class="text-xs text-neutral-500 dark:text-neutral-400">
									≈ {formatRupiah(calculatePointDiscountIdr(acc.pointBalance, pointRules))}
								</p>
							</td>
							<td class="py-3.5 pl-3 text-right">
								<button
									type="button"
									onclick={() => openAdjust(acc)}
									class="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
								>
									Sesuaikan Poin
								</button>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<!-- Riwayat Mutasi Poin Global -->
	<section
		class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<h2 class="text-base font-bold text-neutral-950 dark:text-white">Mutasi Poin Terbaru</h2>
		{#if transactions.length > 0}
			<div class="mt-4 overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead
						class="border-b border-neutral-200/80 text-xs text-neutral-600 dark:border-white/10 dark:text-neutral-400"
					>
						<tr>
							<th class="py-2.5 pr-3 font-semibold">Waktu</th>
							<th class="px-2 py-2.5 font-semibold">Penyewa</th>
							<th class="px-2 py-2.5 font-semibold">Jenis</th>
							<th class="px-2 py-2.5 font-semibold">Keterangan</th>
							<th class="px-2 py-2.5 text-right font-semibold">Mutasi</th>
							<th class="py-2.5 pl-2 text-right font-semibold">Saldo Akhir</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
						{#each transactions as tx (tx.id)}
							{@const meta = getPointTxMeta(tx.type)}
							<tr class="transition hover:bg-surface/80 dark:hover:bg-white/[0.03]">
								<td class="py-3 pr-3 whitespace-nowrap text-neutral-500 dark:text-neutral-400">
									{formatDateTimeId(tx.createdAt)}
								</td>
								<td class="px-2 py-3 font-bold text-neutral-950 dark:text-white">
									{accountNameById.get(tx.userId) ?? tx.userId.slice(0, 8)}
								</td>
								<td class="px-2 py-3">
									<span
										class="inline-block rounded-full border px-2 py-0.5 text-xs font-bold {meta.badgeClass}"
									>
										{meta.label}
									</span>
								</td>
								<td class="px-2 py-3 text-neutral-600 dark:text-neutral-300">{tx.description}</td>
								<td
									class="px-2 py-3 text-right font-mono font-semibold {tx.points >= 0
										? 'text-emerald-700 dark:text-emerald-400'
										: 'text-amber-700 dark:text-amber-300'}"
								>
									{tx.points >= 0 ? `+${tx.points}` : tx.points}
								</td>
								<td
									class="py-3 pl-2 text-right font-mono font-bold text-neutral-700 dark:text-neutral-200"
								>
									{tx.balanceAfter}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="mt-4 text-sm text-neutral-500">Belum ada riwayat mutasi poin.</p>
		{/if}
	</section>
</div>

<Modal
	open={Boolean(adjustingAccount)}
	title={adjustingAccount ? `Sesuaikan Poin — ${adjustingAccount.name}` : 'Sesuaikan Poin'}
	subtitle="Setiap penambahan atau pengurangan otomatis tercatat di mutasi Rekening Poin penyewa."
	maxWidthClass="max-w-md"
	onClose={() => (adjustingAccount = null)}
>
	{#if adjustingAccount}
		<form onsubmit={handleAdjustSubmit} class="space-y-4">
			<div
				class="rounded-2xl border border-neutral-200/80 bg-surface p-3.5 text-xs dark:border-white/10 dark:bg-black"
			>
				<span class="text-neutral-500 dark:text-neutral-400">Saldo saat ini:</span>
				<strong class="ml-1 text-amber-700 dark:text-amber-300"
					>{adjustingAccount.pointBalance} Poin</strong
				>
			</div>

			<div
				class="grid grid-cols-2 gap-2 rounded-full border border-neutral-200 bg-surface p-1 text-xs font-bold dark:border-white/15 dark:bg-black"
			>
				<button
					type="button"
					onclick={() => (adjustMode = 'add')}
					class="rounded-full py-2 transition {adjustMode === 'add'
						? 'bg-emerald-600 text-white dark:bg-emerald-400 dark:text-black'
						: 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
				>
					+ Tambah Poin
				</button>
				<button
					type="button"
					onclick={() => (adjustMode = 'deduct')}
					class="rounded-full py-2 transition {adjustMode === 'deduct'
						? 'bg-amber-600 text-white dark:bg-amber-400 dark:text-black'
						: 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
				>
					− Kurangi Poin
				</button>
			</div>

			<div>
				<label
					for="adj-pts"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
					>Jumlah Poin *</label
				>
				<input
					id="adj-pts"
					type="number"
					min="1"
					max="100000"
					required
					bind:value={adjustAmount}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
			</div>

			<div>
				<label
					for="adj-desc"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
				>
					Alasan / Keterangan *
				</label>
				<input
					id="adj-desc"
					type="text"
					required
					minlength="3"
					bind:value={adjustDesc}
					placeholder="Mis. Bonus pelanggan loyal / koreksi transaksi"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>

			<div class="flex justify-end gap-2 border-t border-neutral-200/80 pt-4 dark:border-white/10">
				<button
					type="button"
					onclick={() => (adjustingAccount = null)}
					class="rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={busy}
					class="rounded-full bg-neutral-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{busy ? 'Menyimpan...' : 'Simpan Mutasi Poin'}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Modal
	open={Boolean(processingClaim)}
	title={processingClaim ? `Proses ${processingClaim.tierLabel} — ${processingClaim.claimCode}` : 'Proses Klaim Poin'}
	subtitle="Perbarui status pengajuan klaim hadiah penyewa."
	maxWidthClass="max-w-md"
	onClose={() => (processingClaim = null)}
>
	{#if processingClaim}
		<form onsubmit={handleProcessClaim} class="space-y-4">
			<div
				class="rounded-2xl border border-neutral-200/80 bg-surface p-4 text-xs dark:border-white/10 dark:bg-black"
			>
				<p class="font-bold text-neutral-950 dark:text-white">
					{processingClaim.customerName} ({processingClaim.customerEmail})
				</p>
				<p class="mt-1 font-semibold text-amber-700 dark:text-amber-300">
					{processingClaim.tierLabel} · {processingClaim.rewardTitle} ({processingClaim.pointsCost.toLocaleString('id-ID')}
					Poin)
				</p>
				{#if processingClaim.customerNote}
					<p class="mt-1.5 text-neutral-600 dark:text-neutral-300">
						Catatan penyewa: {processingClaim.customerNote}
					</p>
				{/if}
			</div>

			<div>
				<label
					for="clm-status"
					class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
				>
					Keputusan Status *
				</label>
				<select
					id="clm-status"
					bind:value={nextClaimStatus}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark]"
				>
					{#if processingClaim.status === 'pending'}
						<option value="approved">Setujui (Sedang Diproses / Disiapkan)</option>
					{/if}
					<option value="fulfilled">Selesai Diserahkan / Diterima Penyewa</option>
					<option value="rejected">Tolak Klaim (Otomatis Kembalikan Poin)</option>
				</select>
			</div>

			<div>
				<label
					for="clm-admin-note"
					class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
				>
					Catatan Admin (Tampil ke Penyewa)
				</label>
				<textarea
					id="clm-admin-note"
					rows="3"
					maxlength="500"
					bind:value={claimAdminNote}
					placeholder="Mis. Hadiah dikirim via kurir / resi pengiriman / alasan penolakan..."
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white"
				></textarea>
			</div>

			<div class="flex justify-end gap-2 pt-2">
				<button
					type="button"
					onclick={() => (processingClaim = null)}
					class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 dark:border-white/20 dark:text-neutral-200"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={processingClaimBusy}
					class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{processingClaimBusy ? 'Memproses...' : 'Simpan Keputusan'}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Modal
	open={rulesModalOpen}
	title="Pengaturan Rumus Poin & Tier Klaim"
	subtitle="Perubahan langsung diterapkan pada perhitungan reward pengembalian barang, checkout, dan kartu Klaim 1/2/3."
	maxWidthClass="max-w-2xl"
	onClose={() => (rulesModalOpen = false)}
>
	<form onsubmit={handleSaveRules} class="space-y-5">
		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label for="pr-base" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					Basis Harga Barang (Rp) *
				</label>
				<input
					id="pr-base"
					type="number"
					min="1000"
					max="1000000000"
					step="100000"
					required
					bind:value={ruleEarnBaseIdr}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-bold text-neutral-950 dark:border-white/20 dark:bg-black dark:text-white"
				/>
				<p class="mt-1 text-[11px] text-neutral-500">Default: Rp50.000.000</p>
			</div>

			<div>
				<label for="pr-mult" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					Pengali Poin *
				</label>
				<input
					id="pr-mult"
					type="number"
					min="1"
					max="1000000"
					step="1"
					required
					bind:value={ruleEarnMultiplier}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-bold text-neutral-950 dark:border-white/20 dark:bg-black dark:text-white"
				/>
				<p class="mt-1 text-[11px] text-neutral-500">Default: 1.000 (Harga / 50jt × 1.000)</p>
			</div>
		</div>

		<div
			class="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-400/25 dark:bg-emerald-500/10"
		>
			<p class="font-bold text-emerald-800 dark:text-emerald-300">
				Simulasi Contoh Perhitungan (Harga barang / {Number(ruleEarnBaseIdr || 0).toLocaleString('id-ID')} × {Number(ruleEarnMultiplier || 0).toLocaleString('id-ID')}):
			</p>
			<div class="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
				{#each modalFormulaExamples as ex (ex.amount)}
					<div class="rounded-xl bg-white px-2.5 py-1.5 text-center dark:bg-black/70">
						<p class="text-[11px] text-neutral-500 dark:text-neutral-400">
							{formatRupiah(ex.amount)}
						</p>
						<p class="font-mono text-xs font-bold text-neutral-950 dark:text-white">
							{ex.points.toLocaleString('id-ID')} poin
						</p>
					</div>
				{/each}
			</div>
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label for="pr-val" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					Nilai Tukar 1 Poin di Checkout (Rp) *
				</label>
				<input
					id="pr-val"
					type="number"
					min="100"
					max="1000000"
					step="100"
					required
					bind:value={ruleValueIdr}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-bold text-neutral-950 dark:border-white/20 dark:bg-black dark:text-white"
				/>
			</div>

			<div>
				<label for="pr-ratio" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					Maksimal Potongan Checkout (% Subtotal) *
				</label>
				<input
					id="pr-ratio"
					type="number"
					min="5"
					max="100"
					required
					bind:value={ruleMaxRedeemPercent}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-bold text-neutral-950 dark:border-white/20 dark:bg-black dark:text-white"
				/>
			</div>
		</div>

		<div class="space-y-3 border-t border-neutral-200/80 pt-4 dark:border-white/10">
			<p class="text-xs font-bold tracking-wide text-neutral-600 uppercase dark:text-neutral-300">
				Konfigurasi Tier Klaim Poin (Klaim 1 / 2 / 3)
			</p>
			{#each ruleClaimTiers as tier, idx (tier.tierKey)}
				<div
					class="space-y-2.5 rounded-2xl border border-neutral-200/80 bg-surface p-3.5 dark:border-white/10 dark:bg-black"
				>
					<div class="grid gap-3 sm:grid-cols-3">
						<div>
							<label
								for={`tier-label-${idx}`}
								class="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400"
							>
								Label Tier *
							</label>
							<input
								id={`tier-label-${idx}`}
								type="text"
								required
								bind:value={tier.label}
								class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white"
							/>
						</div>
						<div>
							<label
								for={`tier-pts-${idx}`}
								class="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400"
							>
								Poin Dibutuhkan *
							</label>
							<input
								id={`tier-pts-${idx}`}
								type="number"
								min="1"
								max="1000000"
								required
								bind:value={tier.pointsRequired}
								class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white"
							/>
						</div>
						<div>
							<label
								for={`tier-title-${idx}`}
								class="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400"
							>
								Judul Hadiah *
							</label>
							<input
								id={`tier-title-${idx}`}
								type="text"
								required
								bind:value={tier.rewardTitle}
								class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white"
							/>
						</div>
					</div>
					<div>
						<label
							for={`tier-desc-${idx}`}
							class="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400"
						>
							Deskripsi Hadiah *
						</label>
						<input
							id={`tier-desc-${idx}`}
							type="text"
							required
							bind:value={tier.rewardDescription}
							class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white"
						/>
					</div>
				</div>
			{/each}
		</div>

		<div class="flex justify-end gap-2 pt-2">
			<button
				type="button"
				onclick={() => (rulesModalOpen = false)}
				class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 dark:border-white/20 dark:text-neutral-200"
			>
				Batal
			</button>
			<button
				type="submit"
				disabled={savingRules}
				class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				{savingRules ? 'Menyimpan...' : 'Simpan Aturan & Tier'}
			</button>
		</div>
	</form>
</Modal>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
