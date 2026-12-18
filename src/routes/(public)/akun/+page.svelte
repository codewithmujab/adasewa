<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { authClient } from '#lib/auth-client';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { CmsPointClaimTier, PointClaim } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { formatRupiah } from '#lib/utils/catalog';
	import {
		formatDateId,
		formatDateTimeId,
		getOrderStatusMeta,
		getPaymentMethodInfo,
		getPaymentStatusMeta
	} from '#lib/utils/orders';
	import {
		calculatePointDiscountIdr,
		formatPointAccountNumber,
		getPointClaimStatusMeta,
		getPointTxMeta
	} from '#lib/utils/points';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let statusFilter = $state<'all' | 'pending' | 'active' | 'return' | 'done'>('all');
	let showAllMutations = $state(false);
	let signingOut = $state(false);

	// Modal Edit Profil & Alamat Tersimpan
	let profileModalOpen = $state(false);
	let profileName = $state('');
	let profilePhone = $state('');
	let profileEmergencyPhone = $state('');
	let profileDeliveryRegion = $state('');
	let profileDeliveryAddress = $state('');
	let savingProfile = $state(false);
	let profileError = $state<string | null>(null);
	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	// Modal Ajukan Klaim Poin Berjenjang (Klaim 1 / 2 / 3)
	let claimingTier = $state<CmsPointClaimTier | null>(null);
	let claimNote = $state('');
	let submittingClaim = $state(false);
	let claimError = $state<string | null>(null);

	let pointRules = $derived(data.cmsConfig.pointRules);
	let pointAccountNo = $derived(formatPointAccountNumber(data.user.id));
	let pointWorthIdr = $derived(calculatePointDiscountIdr(data.points.balance, pointRules));
	let visiblePointHistory = $derived(
		showAllMutations ? data.points.history : data.points.history.slice(0, 5)
	);

	function openClaimModal(tier: CmsPointClaimTier): void {
		claimingTier = tier;
		claimNote = '';
		claimError = null;
	}

	async function handleSubmitClaim(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!claimingTier) return;
		submittingClaim = true;
		claimError = null;
		try {
			const response = await fetch('/api/points/claims', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					tierKey: claimingTier.tierKey,
					customerNote: claimNote.trim() || null
				})
			});
			const result = (await response.json()) as ApiResponse<{
				claim: PointClaim;
				newBalance: number;
			}>;
			if (!response.ok || !result.success) {
				claimError = result.message || 'Gagal mengajukan klaim poin.';
				return;
			}
			claimingTier = null;
			toastVariant = 'success';
			toastMessage = result.message || 'Pengajuan klaim poin berhasil dikirim.';
			await invalidateAll();
		} catch {
			claimError = 'Gangguan jaringan saat mengajukan klaim poin.';
		} finally {
			submittingClaim = false;
		}
	}

	function openProfileModal(): void {
		profileName = data.user.name;
		profilePhone = data.user.phone ?? '';
		profileEmergencyPhone = data.user.emergencyPhone ?? '';
		profileDeliveryRegion =
			data.user.deliveryRegion ?? data.cmsConfig.deliveryRegions[0]?.value ?? '';
		profileDeliveryAddress = data.user.deliveryAddress ?? '';
		profileError = null;
		profileModalOpen = true;
	}

	async function handleSaveProfile(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		savingProfile = true;
		profileError = null;
		try {
			const response = await fetch('/api/profile', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: profileName.trim(),
					phone: profilePhone.trim() || null,
					emergencyPhone: profileEmergencyPhone.trim() || null,
					deliveryRegion: profileDeliveryRegion || null,
					deliveryAddress: profileDeliveryAddress.trim() || null
				})
			});
			const result = (await response.json()) as ApiResponse<unknown>;
			if (!response.ok || !result.success) {
				profileError = result.message || 'Gagal menyimpan profil.';
				return;
			}
			profileModalOpen = false;
			toastVariant = 'success';
			toastMessage = 'Profil & alamat pengiriman tersimpan ke akun Anda.';
			await invalidateAll();
		} catch {
			profileError = 'Gangguan jaringan saat menyimpan profil.';
		} finally {
			savingProfile = false;
		}
	}

	let activeReturnReminders = $derived(
		data.orders.filter(
			(o) => o.orderStatus === 'active_rental' || o.orderStatus === 'return_requested'
		)
	);

	let filteredOrders = $derived.by(() => {
		return data.orders.filter((order) => {
			if (statusFilter === 'pending') {
				return (
					order.orderStatus !== 'cancelled' &&
					(order.orderStatus === 'pending_payment' ||
						order.paymentStatus === 'unpaid' ||
						order.paymentStatus === 'waiting_verification' ||
						order.paymentStatus === 'failed')
				);
			}
			if (statusFilter === 'active') {
				return order.orderStatus === 'confirmed' || order.orderStatus === 'active_rental';
			}
			if (statusFilter === 'return') {
				return order.orderStatus === 'return_requested';
			}
			if (statusFilter === 'done') {
				return order.orderStatus === 'returned';
			}
			return true;
		});
	});

	async function handleSignOut(): Promise<void> {
		signingOut = true;
		try {
			await authClient.signOut();
			await goto('/', { refreshAll: true });
		} finally {
			signingOut = false;
		}
	}
</script>

<svelte:head>
	<title>Dashboard Pemesan — {data.settings.companyName}</title>
</svelte:head>

<section class="bg-surface py-10 pb-24 sm:py-14 dark:bg-black">
	<div class="mx-auto max-w-6xl px-6">
		<!-- Header Profil Pemesan -->
		<header
			class="flex flex-col justify-between gap-5 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div>
				<span
					class="inline-flex rounded-full border border-neutral-200 bg-surface px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
				>
					Dashboard Pemesan
				</span>
				<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
					Halo, {data.user.name}
				</h1>
				<p class="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
					{data.user.email} · Pantau Rekening Poin, transaksi sewa &amp; pengembalian barang Anda.
				</p>
			</div>

			<div class="flex flex-wrap items-center gap-2.5">
				<a
					href="/katalog"
					class="rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					+ Sewa Barang Baru
				</a>
				<button
					type="button"
					onclick={openProfileModal}
					class="rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white/15"
				>
					Edit Profil &amp; Alamat
				</button>
				{#if data.user.role === 'admin' || data.user.role === 'branch_admin'}
					<a
						href="/portal-asw/orders"
						class="rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white/15"
					>
						Admin Transaksi
					</a>
				{/if}
				<button
					type="button"
					disabled={signingOut}
					onclick={handleSignOut}
					class="rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-700 transition hover:border-red-500 hover:text-red-600 disabled:opacity-60 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-red-400 dark:hover:text-red-300"
				>
					{signingOut ? 'Keluar...' : 'Keluar'}
				</button>
			</div>
		</header>

		<!-- Kartu Rekening Poin Sewa + Mutasi -->
		<section id="rekening-poin" class="mt-6 scroll-mt-24 grid gap-6 lg:grid-cols-12">
			<!-- Digital Point Account Card -->
			<div
				class="flex flex-col justify-between rounded-[2.25rem] border-2 border-amber-300 bg-[radial-gradient(ellipse_at_top_right,rgba(251,191,36,0.22),#ffffff_65%)] p-6 text-neutral-950 shadow-sm sm:p-7 lg:col-span-5 dark:border-amber-400/35 dark:bg-[radial-gradient(ellipse_at_top_right,rgba(251,191,36,0.16),#0d0d11_60%)] dark:text-white dark:shadow-none"
			>
				<div>
					<div class="flex items-center justify-between gap-2">
						<span class="text-xs font-semibold tracking-wide text-amber-700 uppercase dark:text-amber-300">
							★ Rekening Poin Sewa
						</span>
						<span
							class="rounded-full border border-neutral-300 bg-white/80 px-3 py-0.5 font-mono text-xs font-bold text-neutral-700 dark:border-white/20 dark:bg-black/60 dark:text-neutral-200"
						>
							{pointAccountNo}
						</span>
					</div>

					<p class="mt-5 text-xs text-neutral-500 dark:text-neutral-400">Saldo Poin Aktif</p>
					<div class="mt-1 flex items-baseline gap-2.5">
						<p class="text-3xl font-bold tracking-tight text-neutral-950 dark:text-white">
							{data.points.balance.toLocaleString('id-ID')}
						</p>
						<span class="text-sm font-bold text-amber-700 dark:text-amber-300">Poin</span>
					</div>
					<p class="mt-1.5 text-xs text-neutral-600 dark:text-neutral-300">
						Setara potongan <strong class="text-neutral-950 dark:text-white">{formatRupiah(pointWorthIdr)}</strong> untuk
						transaksi sewa berikutnya
					</p>
				</div>

				<div class="mt-6 space-y-3 border-t border-neutral-200 pt-4 dark:border-white/15">
					<div class="grid grid-cols-2 gap-3 text-xs">
						<div class="rounded-2xl border border-neutral-200/80 bg-surface p-3.5 dark:border-white/10 dark:bg-black/60">
							<p class="text-xs font-bold text-neutral-500 uppercase dark:text-neutral-400">Total Poin Masuk</p>
							<p class="mt-1 text-base font-semibold text-emerald-700 dark:text-emerald-400">+{data.points.totalEarned}</p>
						</div>
						<div class="rounded-2xl border border-neutral-200/80 bg-surface p-3.5 dark:border-white/10 dark:bg-black/60">
							<p class="text-xs font-bold text-neutral-500 uppercase dark:text-neutral-400">Total Poin Dipakai</p>
							<p class="mt-1 text-base font-semibold text-amber-700 dark:text-amber-300">
								−{data.points.totalRedeemed}
							</p>
						</div>
					</div>
					<p class="text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
						Rumus poin otomatis:
						<strong class="text-neutral-800 dark:text-neutral-200">
							Harga barang / {formatRupiah(pointRules.earnBaseIdr)} × {pointRules.earnMultiplier.toLocaleString('id-ID')}
						</strong>
						(contoh: Rp100.000 = 2 poin, Rp1.000.000 = 20 poin, Rp50.000.000 = 1.000 poin) setelah barang
						dikembalikan baik. Poin bisa diklaim via tier hadiah di bawah atau dipakai potongan checkout (1 Poin =
						{formatRupiah(pointRules.valueIdr)}).
					</p>
				</div>
			</div>

			<!-- Buku Mutasi Rekening Poin -->
			<div
				class="flex flex-col rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm lg:col-span-7 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
							Mutasi Rekening Poin
						</h2>
						<p class="text-xs text-neutral-500 dark:text-neutral-400">
							Riwayat poin masuk dari pengembalian barang &amp; pemakaian potongan checkout.
						</p>
					</div>
					{#if data.points.balance > 0}
						<a
							href="/katalog"
							class="rounded-full bg-amber-500 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-600 dark:bg-amber-400 dark:text-black dark:hover:bg-amber-300"
						>
							Pakai Poin di Sewa Berikutnya →
						</a>
					{/if}
				</div>

				{#if visiblePointHistory.length > 0}
					<div class="mt-4 flex-1 overflow-x-auto">
						<table class="w-full text-left text-sm">
							<thead class="border-b border-neutral-200/80 text-xs text-neutral-500 dark:border-white/10 dark:text-neutral-400">
								<tr>
									<th class="py-2.5 pr-3 font-semibold">Waktu &amp; Keterangan</th>
									<th class="px-2 py-2.5 font-semibold">Jenis</th>
									<th class="px-2 py-2.5 text-right font-semibold">Mutasi</th>
									<th class="py-2.5 pl-2 text-right font-semibold">Saldo</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
								{#each visiblePointHistory as tx (tx.id)}
									{@const meta = getPointTxMeta(tx.type)}
									<tr>
										<td class="py-3 pr-3">
											<p class="font-semibold text-neutral-950 dark:text-white">{tx.description}</p>
											<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
												{formatDateTimeId(tx.createdAt)}
												{#if tx.orderCode}
													·
													<a
														href={`/akun/pesanan/${tx.orderCode}`}
														class="font-mono text-neutral-700 underline dark:text-neutral-200"
													>
														{tx.orderCode}
													</a>
												{/if}
											</p>
										</td>
										<td class="px-2 py-3">
											<span
												class="inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold {meta.badgeClass}"
											>
												{meta.label}
											</span>
										</td>
										<td
											class="px-2 py-3 text-right font-mono font-semibold {tx.points >= 0
												? 'text-emerald-700 dark:text-emerald-400'
												: 'text-amber-700 dark:text-amber-300'}"
										>
											{tx.points >= 0 ? `+${tx.points}` : tx.points}
										</td>
										<td class="py-3 pl-2 text-right font-mono font-bold text-neutral-700 dark:text-neutral-200">
											{tx.balanceAfter}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>

					{#if data.points.history.length > 5}
						<div class="mt-3 border-t border-neutral-200/80 pt-3 text-center dark:border-white/10">
							<button
								type="button"
								onclick={() => (showAllMutations = !showAllMutations)}
								class="text-xs font-bold text-neutral-600 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
							>
								{showAllMutations
									? 'Tampilkan lebih ringkas'
									: `Lihat semua ${data.points.history.length} mutasi poin`}
							</button>
						</div>
					{/if}
				{:else}
					<div
						class="mt-4 flex flex-1 flex-col items-center justify-center rounded-[1.5rem] border border-neutral-200/80 bg-surface p-8 text-center dark:border-white/10 dark:bg-black/60"
					>
						<p class="text-sm font-bold text-neutral-950 dark:text-white">Belum ada mutasi Rekening Poin</p>
						<p class="mt-1 max-w-sm text-xs text-neutral-500 dark:text-neutral-400">
							Selesaikan penyewaan dan kembalikan barang dalam kondisi baik untuk langsung mendapat
							poin pertama Anda!
						</p>
					</div>
				{/if}
			</div>
		</section>

		<!-- Klaim Poin Berjenjang (Klaim 1: 250, Klaim 2: 500, Klaim 3: 1.000) -->
		<section
			id="klaim-poin"
			class="mt-6 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-7 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
				<div>
					<span
						class="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-0.5 text-xs font-bold tracking-wide text-amber-800 uppercase dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300"
					>
						Klaim Reward Poin
					</span>
					<h2 class="mt-2 text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
						Klaim Poin Berjenjang
					</h2>
					<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
						Tukarkan akumulasi poin Anda pada tier Klaim 1, Klaim 2, atau Klaim 3. Pengajuan akan
						diverifikasi dan diproses oleh Super Admin.
					</p>
				</div>
				<p class="text-xs font-semibold text-neutral-600 dark:text-neutral-300">
					Saldo Anda:
					<strong class="text-amber-700 dark:text-amber-300"
						>★ {data.points.balance.toLocaleString('id-ID')} Poin</strong
					>
				</p>
			</div>

			<div class="mt-5 grid gap-4 md:grid-cols-3">
				{#each pointRules.claimTiers as tier (tier.tierKey)}
					{@const canClaim = data.points.balance >= tier.pointsRequired}
					{@const progressPct = Math.min(
						100,
						Math.round((data.points.balance / Math.max(1, tier.pointsRequired)) * 100)
					)}
					{@const missingPoints = Math.max(0, tier.pointsRequired - data.points.balance)}
					<div
						class="flex flex-col justify-between rounded-[1.75rem] border p-5 transition {canClaim
							? 'border-amber-300 bg-amber-50/70 dark:border-amber-400/40 dark:bg-amber-400/10'
							: 'border-neutral-200/90 bg-surface dark:border-white/15 dark:bg-black/60'}"
					>
						<div>
							<div class="flex items-center justify-between gap-2">
								<span
									class="rounded-full bg-neutral-950 px-3 py-0.5 text-xs font-bold text-white dark:bg-white dark:text-black"
								>
									{tier.label}
								</span>
								<span class="font-mono text-sm font-bold text-amber-700 dark:text-amber-300">
									{tier.pointsRequired.toLocaleString('id-ID')} Poin
								</span>
							</div>
							<h3 class="mt-3 text-base font-bold text-neutral-950 dark:text-white">
								{tier.rewardTitle}
							</h3>
							<p class="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
								{tier.rewardDescription}
							</p>
						</div>

						<div class="mt-5 space-y-3">
							<div>
								<div class="flex items-center justify-between text-xs">
									<span class="font-semibold text-neutral-500 dark:text-neutral-400">
										Progress Poin
									</span>
									<span class="font-bold text-neutral-900 dark:text-white">{progressPct}%</span>
								</div>
								<div
									class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-white/10"
								>
									<div
										class="h-full rounded-full transition-all {canClaim
											? 'bg-emerald-600 dark:bg-emerald-400'
											: 'bg-amber-500 dark:bg-amber-400'}"
										style={`width: ${progressPct}%`}
									></div>
								</div>
								<p class="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
									{#if canClaim}
										<span class="font-bold text-emerald-700 dark:text-emerald-400"
											>✓ Saldo poin mencukupi untuk klaim!</span
										>
									{:else}
										Kurang
										<strong class="text-neutral-900 dark:text-white"
											>{missingPoints.toLocaleString('id-ID')} poin</strong
										> lagi
									{/if}
								</p>
							</div>

							<button
								type="button"
								disabled={!canClaim}
								onclick={() => openClaimModal(tier)}
								class="w-full rounded-full px-4 py-2 text-xs font-semibold transition {canClaim
									? 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200'
									: 'cursor-not-allowed border border-neutral-200 bg-white/70 text-neutral-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-neutral-500'}"
							>
								{canClaim ? `Ajukan ${tier.label} →` : `Butuh ${tier.pointsRequired.toLocaleString('id-ID')} Poin`}
							</button>
						</div>
					</div>
				{/each}
			</div>

			{#if data.points.claims.length > 0}
				<div class="mt-6 border-t border-neutral-200/80 pt-5 dark:border-white/10">
					<h3 class="text-sm font-bold text-neutral-950 dark:text-white">
						Riwayat Pengajuan Klaim Poin ({data.points.claims.length})
					</h3>
					<div class="mt-3 overflow-x-auto">
						<table class="w-full text-left text-xs sm:text-sm">
							<thead
								class="border-b border-neutral-200/80 text-xs text-neutral-500 dark:border-white/10 dark:text-neutral-400"
							>
								<tr>
									<th class="py-2 pr-3 font-semibold">Kode &amp; Waktu</th>
									<th class="px-2 py-2 font-semibold">Tier &amp; Hadiah</th>
									<th class="px-2 py-2 text-right font-semibold">Poin</th>
									<th class="py-2 pl-2 font-semibold">Status &amp; Catatan</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
								{#each data.points.claims as claim (claim.id)}
									{@const claimMeta = getPointClaimStatusMeta(claim.status)}
									<tr>
										<td class="py-3 pr-3 whitespace-nowrap">
											<p class="font-mono text-xs font-bold text-neutral-950 dark:text-white">
												{claim.claimCode}
											</p>
											<p class="text-xs text-neutral-500 dark:text-neutral-400">
												{formatDateTimeId(claim.createdAt)}
											</p>
										</td>
										<td class="px-2 py-3">
											<p class="font-bold text-neutral-950 dark:text-white">
												{claim.tierLabel} · {claim.rewardTitle}
											</p>
											{#if claim.customerNote}
												<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
													Catatan Anda: {claim.customerNote}
												</p>
											{/if}
										</td>
										<td
											class="px-2 py-3 text-right font-mono font-bold text-amber-700 dark:text-amber-300"
										>
											−{claim.pointsCost.toLocaleString('id-ID')}
										</td>
										<td class="py-3 pl-2">
											<span
												class="inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold {claimMeta.badgeClass}"
											>
												{claimMeta.label}
											</span>
											{#if claim.adminNote}
												<p class="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
													Admin: {claim.adminNote}
												</p>
											{/if}
										</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</div>
				</div>
			{/if}
		</section>

		<!-- KPI Cards Transaksi -->
		<div class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
			<div class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
				<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Total Transaksi</p>
				<p class="mt-2 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
					{data.stats.totalOrders}
				</p>
				<p class="mt-1 text-xs text-neutral-500">Riwayat seluruh pesanan sewa</p>
			</div>

			<div class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
				<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Menunggu Bayar</p>
				<p class="mt-2 text-2xl font-bold tracking-tight text-amber-700 dark:text-amber-300">
					{data.stats.pendingPayment}
				</p>
				<p class="mt-1 text-xs text-neutral-500">Perlu konfirmasi pembayaran</p>
			</div>

			<div class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
				<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Sedang Disewa</p>
				<p class="mt-2 text-2xl font-bold tracking-tight text-sky-700 dark:text-sky-300">
					{data.stats.activeRentals + data.stats.returnInProgress}
				</p>
				<p class="mt-1 text-xs text-neutral-500">
					{data.stats.returnInProgress > 0
						? `${data.stats.returnInProgress} dalam proses pengembalian`
						: 'Unit aktif / perlu dikembalikan'}
				</p>
			</div>

			<div class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
				<p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">Selesai Dikembalikan</p>
				<p class="mt-2 text-2xl font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
					{data.stats.completedReturned}
				</p>
				<p class="mt-1 text-xs text-neutral-500">Barang kembali &amp; poin masuk</p>
			</div>
		</div>

		<!-- Alert Jadwal Pengembalian Aktif -->
		{#if activeReturnReminders.length > 0}
			<div class="mt-6 rounded-[2rem] border border-indigo-200 bg-indigo-50 p-5 sm:p-6 dark:border-indigo-400/30 dark:bg-indigo-500/15">
				<p class="text-xs font-bold tracking-wider text-indigo-700 uppercase dark:text-indigo-300">
					Jadwal Pengembalian Barang Aktif
				</p>
				<div class="mt-3 space-y-2.5">
					{#each activeReturnReminders as activeOrder (activeOrder.id)}
						<div
							class="flex flex-col justify-between gap-3 rounded-[1.5rem] border border-indigo-200/80 bg-white p-4 shadow-sm sm:flex-row sm:items-center dark:border-white/15 dark:bg-black/80 dark:shadow-none"
						>
							<div>
								<p class="text-sm font-semibold text-neutral-950 dark:text-white">
									{activeOrder.orderCode}
									{#if activeOrder.branchName}
										<span
											class="ml-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
										>
											📍 {activeOrder.branchName}
										</span>
									{/if}
									<span class="ml-1.5 font-normal text-neutral-500 dark:text-neutral-400">
										({activeOrder.items.length} jenis barang)
									</span>
								</p>
								<p class="mt-1 text-xs text-neutral-600 dark:text-neutral-300">
									Batas pengembalian:
									<strong class="text-indigo-700 dark:text-indigo-300">{formatDateId(activeOrder.endDate)}</strong>
									{#if activeOrder.orderStatus === 'return_requested'}
										· <span class="font-bold text-violet-700 dark:text-violet-300">Pengembalian sudah diajukan</span>
									{/if}
								</p>
							</div>
							<a
								href={`/akun/pesanan/${activeOrder.orderCode}`}
								class="inline-flex shrink-0 items-center justify-center rounded-full bg-neutral-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
							>
								{activeOrder.orderStatus === 'return_requested'
									? 'Pantau Pengembalian →'
									: 'Ajukan Pengembalian →'}
							</a>
						</div>
					{/each}
				</div>
			</div>
		{/if}

		<!-- Filter & Daftar Transaksi -->
		<div class="mt-10">
			<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
				<h2 class="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
					Riwayat Transaksi &amp; Pengembalian
				</h2>

				<div class="flex flex-wrap gap-1.5">
					{#each [
						{ id: 'all', label: `Semua (${data.stats.totalOrders})` },
						{ id: 'pending', label: 'Menunggu Bayar' },
						{ id: 'active', label: 'Aktif / Disewa' },
						{ id: 'return', label: 'Proses Kembali' },
						{ id: 'done', label: 'Selesai' }
					] as tab (tab.id)}
						<button
							type="button"
							onclick={() =>
								(statusFilter = tab.id as 'all' | 'pending' | 'active' | 'return' | 'done')}
							class="rounded-full px-4 py-1.5 text-xs font-bold transition {statusFilter ===
							tab.id
								? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
								: 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/15 dark:bg-[#0c0c0f] dark:text-neutral-300 dark:hover:border-white/40 dark:hover:text-white'}"
						>
							{tab.label}
						</button>
					{/each}
				</div>
			</div>

			{#if filteredOrders.length > 0}
				<div class="mt-5 space-y-4">
					{#each filteredOrders as order (order.id)}
						{@const orderMeta = getOrderStatusMeta(order.orderStatus)}
						{@const payMeta = getPaymentStatusMeta(order.paymentStatus)}
						{@const payMethod = getPaymentMethodInfo(order.paymentMethod)}
						<div
							class="rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm transition hover:border-neutral-400 sm:p-6 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/35"
						>
							<div
								class="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-200/80 pb-4 dark:border-white/10"
							>
								<div>
									<div class="flex flex-wrap items-center gap-2">
										<span class="font-mono text-sm font-semibold text-neutral-950 dark:text-white">
											{order.orderCode}
										</span>
										{#if order.branchName}
											<span
												class="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
											>
												📍 {order.branchName}
											</span>
										{/if}
										<span
											class="rounded-full border px-2.5 py-0.5 text-xs font-bold {orderMeta.badgeClass}"
										>
											{orderMeta.label}
										</span>
										<span
											class="rounded-full border px-2.5 py-0.5 text-xs font-bold {payMeta.badgeClass}"
										>
											Bayar: {payMeta.label}
										</span>
										{#if order.pointsEarned > 0}
											<span
												class="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300"
											>
												★ +{order.pointsEarned} Poin
											</span>
										{/if}
									</div>
									<p class="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
										Jadwal sewa:
										<strong class="text-neutral-950 dark:text-white">
											{formatDateId(order.startDate)} – {formatDateId(order.endDate)}
										</strong>
										({order.durationDays} hari) · {payMethod.label}
									</p>
								</div>

								<div class="text-left sm:text-right">
									<p class="text-xs text-neutral-500 dark:text-neutral-400">Total Transaksi</p>
									<p class="text-lg font-bold text-neutral-950 dark:text-white">
										{formatRupiah(order.totalAmount)}
									</p>
								</div>
							</div>

							<div class="mt-4 space-y-2">
								{#each order.items.slice(0, 3) as line (line.id)}
									<div class="flex items-center justify-between gap-3 text-sm">
										<div class="min-w-0">
											<span class="font-semibold text-neutral-950 dark:text-white">{line.itemName}</span>
											{#if line.variant}
												<span class="ml-1.5 text-xs text-neutral-500 dark:text-neutral-400">({line.variant})</span>
											{/if}
											<span class="ml-1.5 text-xs text-neutral-500">× {line.quantity} unit</span>
										</div>
										<span class="shrink-0 text-xs font-bold text-neutral-700 dark:text-neutral-200">
											{formatRupiah(line.lineTotal)}
										</span>
									</div>
								{/each}
								{#if order.items.length > 3}
									<p class="text-xs text-neutral-500">
										+ {order.items.length - 3} barang lainnya dalam pesanan ini
									</p>
								{/if}
							</div>

							<div
								class="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200/80 pt-4 dark:border-white/10"
							>
								<div class="text-xs text-neutral-500 dark:text-neutral-400">
									{#if order.orderStatus === 'returned'}
										<span class="font-bold text-emerald-700 dark:text-emerald-400">
											✓ Dikembalikan {formatDateId(order.returnedAt)}
											{#if order.pointsEarned > 0}
												· +{order.pointsEarned} Poin masuk rekening
											{/if}
										</span>
									{:else if order.orderStatus === 'return_requested'}
										<span class="font-bold text-violet-700 dark:text-violet-300">
											⏳ Pengembalian diajukan ({order.returnMethod === 'pickup_courier'
												? 'Dijemput Kurir'
												: 'Antar ke Kios'})
										</span>
									{:else if order.orderStatus !== 'cancelled'}
										<span>
											Jatuh tempo pengembalian:
											<strong class="text-neutral-950 dark:text-white">{formatDateId(order.endDate)}</strong>
										</span>
									{/if}
								</div>

								<a
									href={`/akun/pesanan/${order.orderCode}`}
									class="inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-sm font-semibold transition {order.paymentStatus !==
										'paid' && order.orderStatus !== 'cancelled'
										? 'bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400'
										: 'bg-neutral-950 text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200'}"
								>
									{#if order.paymentStatus === 'waiting_verification'}
										Cek Status Verifikasi Bayar →
									{:else if order.paymentStatus !== 'paid' && order.orderStatus !== 'cancelled'}
										Bayar &amp; Kirim Bukti via WA →
									{:else}
										Detail &amp; Pengembalian →
									{/if}
								</a>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<div class="mt-5 rounded-[2.25rem] border border-neutral-200/90 bg-white p-14 text-center shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
					<p class="text-base font-bold text-neutral-950 dark:text-white">Belum ada transaksi penyewaan</p>
					<p class="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
						Pilih barang di katalog, masukkan ke keranjang, dan lakukan checkout untuk mulai
						menyewa.
					</p>
					<a
						href="/katalog"
						class="mt-6 inline-flex rounded-full bg-neutral-950 px-7 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Jelajahi Katalog Barang
					</a>
				</div>
			{/if}
		</div>
	</div>
</section>

<Modal open={profileModalOpen} title="Edit Profil & Alamat Pengiriman" onClose={() => (profileModalOpen = false)}>
	<form onsubmit={handleSaveProfile} class="space-y-4">
		{#if profileError}
			<div
				role="alert"
				class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
			>
				{profileError}
			</div>
		{/if}

		<div>
			<label for="pf-name" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
				Nama Lengkap *
			</label>
			<input
				id="pf-name"
				type="text"
				required
				minlength="2"
				bind:value={profileName}
				class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>

		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label for="pf-phone" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					No. HP / WhatsApp
				</label>
				<input
					id="pf-phone"
					type="tel"
					bind:value={profilePhone}
					placeholder="0812xxxxxxxx"
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="pf-emg" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					No. HP Darurat
				</label>
				<input
					id="pf-emg"
					type="tel"
					bind:value={profileEmergencyPhone}
					placeholder="08xxxxxxxxxx"
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
			</div>
		</div>

		<div>
			<label for="pf-region" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
				Wilayah Pengiriman Default
			</label>
			<select
				id="pf-region"
				bind:value={profileDeliveryRegion}
				class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
			>
				<option value="">— Pilih Wilayah —</option>
				{#each data.cmsConfig.deliveryRegions as reg (reg.value)}
					<option value={reg.value}>{reg.label} — {reg.areas}</option>
				{/each}
			</select>
		</div>

		<div>
			<label for="pf-addr" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
				Alamat Pengiriman Default
			</label>
			<textarea
				id="pf-addr"
				rows="3"
				bind:value={profileDeliveryAddress}
				placeholder="Nama jalan, nomor rumah/gedung, kecamatan & kota..."
				class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			></textarea>
		</div>

		<div class="flex justify-end gap-2 pt-2">
			<button
				type="button"
				onclick={() => (profileModalOpen = false)}
				class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 hover:border-neutral-950 dark:border-white/20 dark:text-neutral-200"
			>
				Batal
			</button>
			<button
				type="submit"
				disabled={savingProfile}
				class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				{savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
			</button>
		</div>
	</form>
</Modal>

<Modal
	open={Boolean(claimingTier)}
	title={claimingTier ? `Ajukan ${claimingTier.label}` : 'Ajukan Klaim Poin'}
	subtitle="Saldo poin akan terpotong otomatis saat pengajuan dikirim. Jika ditolak admin, poin akan dikembalikan penuh."
	maxWidthClass="max-w-md"
	onClose={() => (claimingTier = null)}
>
	{#if claimingTier}
		<form onsubmit={handleSubmitClaim} class="space-y-4">
			{#if claimError}
				<div
					role="alert"
					class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
				>
					{claimError}
				</div>
			{/if}

			<div
				class="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs dark:border-amber-400/30 dark:bg-amber-400/10"
			>
				<p class="font-bold text-amber-900 dark:text-amber-200">
					{claimingTier.label} — {claimingTier.rewardTitle}
				</p>
				<p class="mt-1 text-neutral-700 dark:text-neutral-300">{claimingTier.rewardDescription}</p>
				<div
					class="mt-3 flex items-center justify-between border-t border-amber-200/80 pt-2.5 dark:border-amber-400/20"
				>
					<span class="text-neutral-600 dark:text-neutral-300">Poin yang ditukar:</span>
					<strong class="font-mono text-sm text-amber-800 dark:text-amber-300">
						−{claimingTier.pointsRequired.toLocaleString('id-ID')} Poin
					</strong>
				</div>
				<div class="mt-1 flex items-center justify-between">
					<span class="text-neutral-600 dark:text-neutral-300">Estimasi sisa saldo:</span>
					<strong class="font-mono text-xs text-neutral-950 dark:text-white">
						{Math.max(0, data.points.balance - claimingTier.pointsRequired).toLocaleString('id-ID')} Poin
					</strong>
				</div>
			</div>

			<div>
				<label for="clm-note" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					Catatan / Info Kontak Penerimaan Hadiah (Opsional)
				</label>
				<textarea
					id="clm-note"
					rows="3"
					maxlength="500"
					bind:value={claimNote}
					placeholder="Mis. No. WA aktif atau alamat pengiriman hadiah..."
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>

			<div class="flex justify-end gap-2 pt-2">
				<button
					type="button"
					onclick={() => (claimingTier = null)}
					class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 hover:border-neutral-950 dark:border-white/20 dark:text-neutral-200"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={submittingClaim}
					class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{submittingClaim ? 'Mengirim...' : `Konfirmasi ${claimingTier.label}`}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
