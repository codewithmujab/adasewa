<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { Branch } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { ADMIN_BRANCH_LEVEL_TIERS } from '#lib/utils/branch-level';
	import { formatRupiah } from '#lib/utils/catalog';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	type BranchRow = PageData['branchList'][number];
	type StaffRow = PageData['allStaff'][number];

	let branchRows = $state<BranchRow[]>([]);
	let modalOpen = $state(false);
	let editingBranch = $state<BranchRow | null>(null);
	let saving = $state(false);
	let formError = $state<string | null>(null);

	// Modal Manajemen Staf (Owner only)
	let staffCreateOpen = $state(false);
	let staffName = $state('');
	let staffEmail = $state('');
	let staffPassword = $state('');
	let staffRole = $state<'branch_admin' | 'admin'>('branch_admin');
	let staffBranchId = $state('');
	let staffSaving = $state(false);
	let staffError = $state<string | null>(null);

	let editingStaff = $state<StaffRow | null>(null);
	let editStaffRole = $state<'admin' | 'branch_admin' | 'customer'>('branch_admin');
	let editStaffBranchId = $state('');

	// Form state
	let code = $state('');
	let name = $state('');
	let city = $state('');
	let address = $state('');
	let phone = $state('');
	let whatsapp = $state('');
	let deliveryFeeDefault = $state(35000);
	let operatingHours = $state('Senin – Minggu, 08.00 – 21.00 WIB');
	let isActive = $state(true);
	let sortOrder = $state(0);
	let annualIncomeTarget = $state(50_000_000);

	// Modal Atur Target Income Cabang (Super Admin only)
	let targetingBranch = $state<BranchRow | null>(null);
	let targetYear = $state(2026);
	let targetAmount = $state(0);
	let targetNotes = $state('');
	let targetSaving = $state(false);
	let targetError = $state<string | null>(null);

	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	$effect(() => {
		branchRows = data.branchList;
	});

	function showToast(message: string, variant: 'success' | 'error' | 'info' = 'success'): void {
		toastVariant = variant;
		toastMessage = message;
	}

	function openCreate(): void {
		editingBranch = null;
		code = '';
		name = '';
		city = '';
		address = '';
		phone = '';
		whatsapp = '';
		deliveryFeeDefault = 35000;
		operatingHours = 'Senin – Minggu, 08.00 – 21.00 WIB';
		isActive = true;
		sortOrder = branchRows.length + 1;
		annualIncomeTarget = 50_000_000;
		formError = null;
		modalOpen = true;
	}

	function openEdit(branch: BranchRow): void {
		editingBranch = branch;
		code = branch.code;
		name = branch.name;
		city = branch.city;
		address = branch.address;
		phone = branch.phone;
		whatsapp = branch.whatsapp;
		deliveryFeeDefault = branch.deliveryFeeDefault;
		operatingHours = branch.operatingHours;
		isActive = branch.isActive;
		sortOrder = branch.sortOrder;
		annualIncomeTarget = branch.performance.targetAmount;
		formError = null;
		modalOpen = true;
	}

	function openTargetModal(branch: BranchRow): void {
		targetingBranch = branch;
		targetYear = data.selectedYear;
		targetAmount = branch.performance.targetAmount;
		targetNotes = branch.performance.targetNotes ?? '';
		targetError = null;
	}

	async function handleSaveTarget(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!targetingBranch) return;
		targetSaving = true;
		targetError = null;
		try {
			const response = await fetch('/api/admin/branch-targets', {
				method: 'PUT',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					branchId: targetingBranch.id,
					year: targetYear,
					targetAmount: Math.max(0, Math.trunc(Number(targetAmount) || 0)),
					notes: targetNotes.trim() || null
				})
			});
			const result = (await response.json()) as ApiResponse<unknown>;
			if (!response.ok || !result.success) {
				targetError = result.message || 'Gagal menyimpan target income cabang.';
				return;
			}
			targetingBranch = null;
			showToast(result.message || 'Target income cabang berhasil disimpan.');
			await invalidateAll();
		} catch {
			targetError = 'Gangguan jaringan saat menyimpan target income.';
		} finally {
			targetSaving = false;
		}
	}

	function handleYearChange(year: number): void {
		void goto(`/portal-asw/branches?year=${year}`);
	}

	async function handleSave(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		saving = true;
		formError = null;

		const payload = {
			code: code.trim().toUpperCase(),
			name: name.trim(),
			city: city.trim(),
			address: address.trim(),
			phone: phone.trim(),
			whatsapp: whatsapp.trim(),
			deliveryFeeDefault: Math.max(0, Math.trunc(Number(deliveryFeeDefault) || 0)),
			operatingHours: operatingHours.trim(),
			isActive,
			sortOrder: Math.max(0, Math.trunc(Number(sortOrder) || 0)),
			...(data.isSuperAdmin
				? { annualIncomeTarget: Math.max(0, Math.trunc(Number(annualIncomeTarget) || 0)) }
				: {})
		};

		try {
			const isEdit = Boolean(editingBranch);
			const endpoint =
				isEdit && editingBranch ? `/api/branches/${editingBranch.id}` : '/api/branches';
			const response = await fetch(endpoint, {
				method: isEdit ? 'PATCH' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});
			const result = (await response.json()) as ApiResponse<Branch>;
			if (!response.ok || !result.success || !result.data) {
				formError = result.message || 'Gagal menyimpan data cabang.';
				return;
			}

			const saved = result.data;
			if (isEdit) {
				showToast(result.message || `Informasi ${saved.name} berhasil diperbarui.`);
			} else {
				showToast(result.message || `${saved.name} berhasil ditambahkan.`);
			}
			modalOpen = false;
			editingBranch = null;
			await invalidateAll();
		} catch {
			formError = 'Gangguan jaringan saat menyimpan cabang.';
		} finally {
			saving = false;
		}
	}
	function openCreateStaff(defaultBranchId = ''): void {
		staffName = '';
		staffEmail = '';
		staffPassword = '';
		staffRole = 'branch_admin';
		staffBranchId = defaultBranchId || branchRows[0]?.id || '';
		staffError = null;
		staffCreateOpen = true;
	}

	function openEditStaff(member: StaffRow): void {
		editingStaff = member;
		editStaffRole =
			member.role === 'admin' || member.role === 'branch_admin' ? member.role : 'customer';
		editStaffBranchId = member.branchId ?? branchRows[0]?.id ?? '';
		staffError = null;
	}

	async function handleCreateStaff(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		staffSaving = true;
		staffError = null;
		try {
			const response = await fetch('/api/admin/staff', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: staffName.trim(),
					email: staffEmail.trim(),
					password: staffPassword,
					role: staffRole,
					branchId: staffRole === 'branch_admin' ? staffBranchId || null : null
				})
			});
			const result = (await response.json()) as ApiResponse<StaffRow>;
			if (!response.ok || !result.success) {
				staffError = result.message || 'Gagal menambah akun staf.';
				return;
			}
			staffCreateOpen = false;
			showToast(result.message || 'Akun staf baru berhasil dibuat.');
			await invalidateAll();
		} catch {
			staffError = 'Gangguan jaringan saat menambah staf.';
		} finally {
			staffSaving = false;
		}
	}

	async function handleUpdateStaff(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!editingStaff) return;
		staffSaving = true;
		staffError = null;
		try {
			const response = await fetch(`/api/admin/staff/${editingStaff.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					role: editStaffRole,
					branchId: editStaffRole === 'branch_admin' ? editStaffBranchId || null : null
				})
			});
			const result = (await response.json()) as ApiResponse<StaffRow>;
			if (!response.ok || !result.success) {
				staffError = result.message || 'Gagal memperbarui penugasan staf.';
				return;
			}
			editingStaff = null;
			showToast(result.message || 'Peran staf berhasil diperbarui.');
			await invalidateAll();
		} catch {
			staffError = 'Gangguan jaringan saat memperbarui staf.';
		} finally {
			staffSaving = false;
		}
	}
</script>

<svelte:head>
	<title>{data.isSuperAdmin ? 'Cabang & Kios' : 'Info Cabang & Kios'} — Admin {data.companyName}</title>
</svelte:head>

<div class="space-y-6">
	<header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
			>
				Manajemen Multi-Cabang
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				{data.isSuperAdmin
					? 'Cabang & Kios Penyewaan'
					: `Info ${data.assignedBranch?.name ?? 'Cabang'}`}
			</h1>
			<p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
				Atur alamat kios, nomor WhatsApp CS, jam operasional, dan ongkir dasar masing-masing
				cabang.
			</p>
		</div>

		{#if data.isSuperAdmin}
			<div class="flex flex-wrap gap-2">
				<button
					type="button"
					onclick={() => openCreateStaff()}
					class="inline-flex items-center justify-center rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-black dark:text-white dark:hover:border-white dark:hover:bg-white/10"
				>
					+ Tambah Admin Cabang
				</button>
				<button
					type="button"
					onclick={openCreate}
					class="inline-flex items-center justify-center rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					+ Tambah Cabang Baru
				</button>
			</div>
		{/if}
	</header>

	<!-- Info Rekening Terpusat -->
	<div
		class="rounded-[2rem] border border-sky-200 bg-sky-50 p-5 text-xs text-sky-900 dark:border-sky-400/30 dark:bg-sky-400/10 dark:text-sky-100"
	>
		<p class="font-semibold text-sky-800 dark:text-sky-300">
			🏦 Kebijakan Rekening Terpusat &amp; Operasional Per Cabang
		</p>
		<p class="mt-1 leading-relaxed text-neutral-700 dark:text-neutral-300">
			Setiap cabang mengelola
			<strong class="text-neutral-950 dark:text-white"
				>harga sewa, stok unit, alamat kios, nomor WhatsApp CS, dan transaksi operasionalnya
				sendiri</strong
			>. Seluruh pembayaran manual (transfer/QRIS/e-wallet via WhatsApp) dari semua cabang tetap masuk ke
			<strong class="text-neutral-950 dark:text-white"
				>Rekening Pembayaran Terpusat {data.companyName}</strong
			>.
		</p>
	</div>

	<!-- Info Level Admin & Tahun Target Income -->
	<div
		class="flex flex-col justify-between gap-4 rounded-[2rem] border border-neutral-200/90 bg-white p-5 shadow-sm sm:flex-row sm:items-center dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<div>
			<p class="text-xs font-bold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
				Skala Level Admin Cabang (Omzet Lunas / Tahun)
			</p>
			<div class="mt-2 flex flex-wrap gap-2">
				{#each ADMIN_BRANCH_LEVEL_TIERS as tier (tier.key)}
					<span class="rounded-full border px-3 py-1 text-xs font-bold {tier.badgeClass}">
						{tier.label}: {tier.shortRange}
					</span>
				{/each}
			</div>
		</div>
		<div class="flex items-center gap-1.5">
			<span class="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Tahun:</span>
			{#each data.selectableYears as yr (yr)}
				<button
					type="button"
					onclick={() => handleYearChange(yr)}
					class="rounded-full px-3.5 py-1.5 text-xs font-bold transition {yr === data.selectedYear
						? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
						: 'border border-neutral-200 bg-surface text-neutral-600 hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-300'}"
				>
					{yr}
				</button>
			{/each}
		</div>
	</div>

	<!-- Kartu Cabang -->
	<div class="grid gap-6 md:grid-cols-2">
		{#each branchRows as branch (branch.id)}
			{@const perf = branch.performance}
			{@const lvl = perf.level}
			{@const tp = perf.targetProgress}
			<div
				class="flex flex-col justify-between rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
			>
				<div>
					<div class="flex items-start justify-between gap-3">
						<div>
							<div class="flex flex-wrap items-center gap-2">
								<span
									class="rounded-full bg-neutral-950 px-3 py-0.5 font-mono text-xs font-semibold text-white dark:bg-white dark:text-black"
								>
									{branch.code}
								</span>
								<span
									class="rounded-full border px-3 py-0.5 text-xs font-bold {lvl.badgeClass}"
								>
									★ Level {lvl.label}
								</span>
								<span
									class="rounded-full px-3 py-0.5 text-xs font-bold {branch.isActive
										? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300'
										: 'border border-neutral-200 bg-surface text-neutral-500 dark:border-white/15 dark:bg-white/10 dark:text-neutral-400'}"
								>
									{branch.isActive ? 'Aktif' : 'Nonaktif'}
								</span>
							</div>
							<h2 class="mt-3 text-xl font-bold text-neutral-950 dark:text-white">{branch.name}</h2>
							<p class="text-xs text-neutral-500 dark:text-neutral-400">
								Kota {branch.city} · Slug:
								<span class="font-mono text-neutral-700 dark:text-neutral-300">/{branch.slug}</span>
							</p>
						</div>

						<button
							type="button"
							onclick={() => openEdit(branch)}
							class="rounded-full border border-neutral-300 bg-white px-4 py-1.5 text-xs font-bold text-neutral-800 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-black dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
						>
							Edit Info
						</button>
					</div>

					<dl
						class="mt-5 space-y-2.5 border-t border-neutral-200/80 pt-4 text-xs dark:border-white/10"
					>
						<div>
							<dt class="text-neutral-500 dark:text-neutral-400">Alamat Kios</dt>
							<dd class="mt-0.5 font-semibold text-neutral-950 dark:text-white">
								{branch.address}
							</dd>
						</div>
						<div class="grid grid-cols-2 gap-3">
							<div>
								<dt class="text-neutral-500 dark:text-neutral-400">Telepon / Display</dt>
								<dd class="mt-0.5 font-bold text-neutral-950 dark:text-white">{branch.phone}</dd>
							</div>
							<div>
								<dt class="text-neutral-500 dark:text-neutral-400">WhatsApp CS (wa.me)</dt>
								<dd class="mt-0.5 font-mono font-bold text-emerald-700 dark:text-emerald-400">
									+{branch.whatsapp}
								</dd>
							</div>
						</div>
						<div class="grid grid-cols-2 gap-3">
							<div>
								<dt class="text-neutral-500 dark:text-neutral-400">Ongkir Dasar Delivery</dt>
								<dd class="mt-0.5 font-bold text-neutral-950 dark:text-white">
									{formatRupiah(branch.deliveryFeeDefault)}
								</dd>
							</div>
							<div>
								<dt class="text-neutral-500 dark:text-neutral-400">Jam Operasional</dt>
								<dd class="mt-0.5 font-medium text-neutral-700 dark:text-neutral-200">
									{branch.operatingHours}
								</dd>
							</div>
						</div>
					</dl>
				</div>

				<div class="mt-5 space-y-3 border-t border-neutral-200/80 pt-4 dark:border-white/10">
					<div
						class="grid grid-cols-2 gap-3 rounded-2xl border border-neutral-200/80 bg-surface p-4 text-xs dark:border-white/10 dark:bg-black"
					>
						<div>
							<p class="text-neutral-500 dark:text-neutral-400">
								Omzet Lunas {data.selectedYear}
							</p>
							<p class="mt-0.5 text-lg font-bold text-emerald-700 dark:text-emerald-400">
								{formatRupiah(perf.annualPaidIncome)}
							</p>
							<p class="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
								Total semua waktu: {formatRupiah(branch.totalRevenue)} ({branch.orderCount} trx)
							</p>
						</div>
						<div>
							<div class="flex items-center justify-between gap-1">
								<p class="text-neutral-500 dark:text-neutral-400">
									Target Income {data.selectedYear}
								</p>
								{#if data.isSuperAdmin}
									<button
										type="button"
										onclick={() => openTargetModal(branch)}
										class="text-[11px] font-bold text-emerald-700 hover:underline dark:text-emerald-400"
									>
										Atur ✎
									</button>
								{/if}
							</div>
							<p class="mt-0.5 text-lg font-bold text-neutral-950 dark:text-white">
								{tp.hasTarget ? formatRupiah(tp.targetAmount) : 'Belum diatur'}
							</p>
							<p class="mt-0.5 text-[11px] font-semibold {lvl.accentTextClass}">
								Level {lvl.label} ({lvl.shortRange})
							</p>
						</div>

						{#if tp.hasTarget}
							<div class="col-span-2 border-t border-neutral-200/80 pt-2.5 dark:border-white/10">
								<div class="flex items-center justify-between text-[11px]">
									<span class="font-bold text-neutral-700 dark:text-neutral-200">
										Pencapaian Target: {tp.percent}%
									</span>
									<span class="text-neutral-500 dark:text-neutral-400">
										{tp.isAchieved
											? '✓ Target tercapai!'
											: `Kurang ${formatRupiah(tp.remainingAmount)}`}
									</span>
								</div>
								<div
									class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-white/10"
								>
									<div
										class="h-full rounded-full transition-all {tp.isAchieved
											? 'bg-emerald-600 dark:bg-emerald-400'
											: lvl.barClass}"
										style={`width: ${tp.percent}%`}
									></div>
								</div>
								{#if perf.targetNotes}
									<p class="mt-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
										Catatan: {perf.targetNotes}
									</p>
								{/if}
							</div>
						{/if}
					</div>

					<div class="text-xs">
						<div class="flex items-center justify-between gap-2">
							<p class="font-semibold text-neutral-500 dark:text-neutral-400">
								Admin Cabang Ditugaskan:
							</p>
							{#if data.isSuperAdmin}
								<button
									type="button"
									onclick={() => openCreateStaff(branch.id)}
									class="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
								>
									+ Tambah
								</button>
							{/if}
						</div>
						{#if branch.staff.length > 0}
							<div class="mt-1.5 flex flex-wrap gap-1.5">
								{#each branch.staff as st (st.id)}
									{#if data.isSuperAdmin}
										<button
											type="button"
											onclick={() => openEditStaff(st)}
											class="rounded-full border border-neutral-200 bg-surface px-3 py-1 text-xs font-semibold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200 dark:hover:border-white"
										>
											{st.name} ({st.email}) ✎
										</button>
									{:else}
										<span
											class="rounded-full border border-neutral-200 bg-surface px-3 py-1 text-xs font-semibold text-neutral-700 dark:border-white/15 dark:bg-black dark:text-neutral-200"
										>
											{st.name} ({st.email})
										</span>
									{/if}
								{/each}
							</div>
						{:else}
							<p class="mt-1 text-xs text-neutral-400 dark:text-neutral-500">
								Belum ada admin cabang ditugaskan.
							</p>
						{/if}
					</div>
				</div>
			</div>
		{/each}
	</div>

	{#if data.isSuperAdmin && data.allStaff.length > 0}
		<section
			class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 class="text-base font-bold text-neutral-950 dark:text-white">
						Daftar Staf &amp; Hak Akses ({data.allStaff.length})
					</h2>
					<p class="text-xs text-neutral-500 dark:text-neutral-400">
						Kelola akun Owner dan penugasan Admin Cabang secara langsung dari database.
					</p>
				</div>
				<button
					type="button"
					onclick={() => openCreateStaff()}
					class="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					+ Tambah Staf
				</button>
			</div>

			<div class="mt-4 overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead
						class="border-b border-neutral-200/80 text-xs text-neutral-600 dark:border-white/10 dark:text-neutral-400"
					>
						<tr>
							<th class="py-2.5 pr-3 font-semibold">Nama &amp; Email</th>
							<th class="px-3 py-2.5 font-semibold">Peran</th>
							<th class="px-3 py-2.5 font-semibold">Penugasan Cabang &amp; Level</th>
							<th class="py-2.5 pl-3 text-right font-semibold">Aksi</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
						{#each data.allStaff as member (member.id)}
							{@const assigned = branchRows.find((b) => b.id === member.branchId)}
							<tr>
								<td class="py-3 pr-3">
									<p class="font-bold text-neutral-950 dark:text-white">
										{member.name}
										{#if member.id === data.user.id}
											<span class="ml-1 text-xs font-normal text-neutral-500">(Anda)</span>
										{/if}
									</p>
									<p class="text-xs text-neutral-500 dark:text-neutral-400">{member.email}</p>
								</td>
								<td class="px-3 py-3 text-xs">
									<span
										class="rounded-full border px-2.5 py-0.5 font-bold {member.role === 'admin'
											? 'border-neutral-900 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
											: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300'}"
									>
										{member.role === 'admin' ? 'Owner / Super Admin' : 'Admin Cabang'}
									</span>
								</td>
								<td class="px-3 py-3 text-xs text-neutral-600 dark:text-neutral-300">
									{#if member.role === 'admin'}
										Semua Cabang
									{:else if assigned}
										<div class="flex flex-wrap items-center gap-1.5">
											<span class="font-semibold text-neutral-950 dark:text-white"
												>{assigned.name}</span
											>
											<span
												class="rounded-full border px-2 py-0.5 text-[11px] font-bold {assigned.performance.level.badgeClass}"
											>
												Level {assigned.performance.level.label}
											</span>
										</div>
									{:else}
										Belum dipilih
									{/if}
								</td>
								<td class="py-3 pl-3 text-right">
									<button
										type="button"
										onclick={() => openEditStaff(member)}
										class="rounded-full border border-neutral-300 bg-white px-3.5 py-1 text-xs font-bold text-neutral-800 transition hover:border-neutral-950 dark:border-white/20 dark:bg-black dark:text-white dark:hover:border-white"
									>
										Ubah Peran
									</button>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}
</div>

<Modal
	open={modalOpen}
	title={editingBranch ? `Edit ${editingBranch.name}` : 'Tambah Cabang Penyewaan Baru'}
	subtitle="Nomor WA CS, alamat kios, dan ongkir dasar langsung tampil di website publik & invoice."
	onClose={() => {
		modalOpen = false;
		editingBranch = null;
	}}
>
	<form onsubmit={handleSave} class="space-y-4">
		{#if formError}
			<div
				class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
			>
				{formError}
			</div>
		{/if}

		<div class="grid gap-4 sm:grid-cols-3">
			<div>
				<label
					for="br-code"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
					>Kode Cabang *</label
				>
				<input
					id="br-code"
					type="text"
					required
					disabled={Boolean(editingBranch) && !data.isSuperAdmin}
					bind:value={code}
					placeholder="BGR / DPK"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm font-bold text-neutral-950 uppercase placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none disabled:opacity-50 dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div class="sm:col-span-2">
				<label
					for="br-name"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
					>Nama Cabang *</label
				>
				<input
					id="br-name"
					type="text"
					required
					bind:value={name}
					placeholder="Cabang Bogor"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label
					for="br-city"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300">Kota *</label
				>
				<input
					id="br-city"
					type="text"
					required
					bind:value={city}
					placeholder="Bogor"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label
					for="br-fee"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
				>
					Ongkir Dasar Delivery (Rp) *
				</label>
				<input
					id="br-fee"
					type="number"
					min="0"
					step="5000"
					required
					bind:value={deliveryFeeDefault}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
			</div>
		</div>

		<div>
			<label
				for="br-addr"
				class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
			>
				Alamat Kios Lengkap *
			</label>
			<textarea
				id="br-addr"
				rows="2"
				required
				bind:value={address}
				placeholder="Jl. Pajajaran No. 88, Bogor Tengah, Kota Bogor..."
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
			></textarea>
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label
					for="br-phone"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
				>
					Nomor Telepon / Display *
				</label>
				<input
					id="br-phone"
					type="text"
					required
					bind:value={phone}
					placeholder="0857-xxxx-xxxx"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label
					for="br-wa"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
				>
					Nomor WhatsApp CS *
				</label>
				<input
					id="br-wa"
					type="text"
					required
					bind:value={whatsapp}
					placeholder="62857xxxxxxxx"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
		</div>

		<div>
			<label
				for="br-hours"
				class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
			>
				Jam Operasional *
			</label>
			<input
				id="br-hours"
				type="text"
				required
				bind:value={operatingHours}
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>

		{#if data.isSuperAdmin}
			<div>
				<label
					for="br-target"
					class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
				>
					Target Income Tahunan {data.selectedYear} (Rp)
				</label>
				<input
					id="br-target"
					type="number"
					min="0"
					max="100000000000"
					step="1000000"
					bind:value={annualIncomeTarget}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
				<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
					Hanya Super Admin yang dapat menentukan target income cabang (contoh: 50jt Epic, 250jt Mytic, 500jt Legend, 1M Glory).
				</p>
			</div>

			<div
				class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral-200/80 bg-surface px-4 py-3 text-xs dark:border-white/10 dark:bg-black"
			>
				<label class="flex cursor-pointer items-center gap-2 text-neutral-700 dark:text-neutral-200">
					<input
						type="checkbox"
						bind:checked={isActive}
						class="h-4 w-4 accent-neutral-950 dark:accent-white"
					/>
					<span>Cabang Aktif &amp; Tampil di Website Publik</span>
				</label>
				<label class="flex items-center gap-2 text-neutral-500 dark:text-neutral-400">
					<span>Urutan:</span>
					<input
						type="number"
						min="0"
						max="999"
						bind:value={sortOrder}
						class="w-16 rounded-xl border border-neutral-300 bg-white px-2 py-1 text-center text-xs font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-[#121216] dark:text-white dark:focus:border-white"
					/>
				</label>
			</div>
		{/if}

		<div class="flex justify-end gap-2.5 border-t border-neutral-200/80 pt-4 dark:border-white/10">
			<button
				type="button"
				onclick={() => {
					modalOpen = false;
					editingBranch = null;
				}}
				class="rounded-full border border-neutral-300 bg-white px-5 py-2 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
			>
				Batal
			</button>
			<button
				type="submit"
				disabled={saving}
				class="rounded-full bg-neutral-950 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				{saving ? 'Menyimpan...' : editingBranch ? 'Simpan Perubahan' : 'Tambah Cabang'}
			</button>
		</div>
	</form>
</Modal>

<Modal
	open={staffCreateOpen}
	title="Tambah Akun Staf / Admin Cabang"
	subtitle="Akun baru dibuat di sistem autentikasi tanpa mengganti sesi login Anda."
	maxWidthClass="max-w-md"
	onClose={() => (staffCreateOpen = false)}
>
	<form onsubmit={handleCreateStaff} class="space-y-4">
		{#if staffError}
			<div
				class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
			>
				{staffError}
			</div>
		{/if}
		<div>
			<label for="stf-name" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
				Nama Lengkap *
			</label>
			<input
				id="stf-name"
				type="text"
				required
				minlength="2"
				bind:value={staffName}
				placeholder="Nama Admin Cabang"
				class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>
		<div>
			<label for="stf-email" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
				Email Login *
			</label>
			<input
				id="stf-email"
				type="email"
				required
				bind:value={staffEmail}
				placeholder="cabang@adasewa.id"
				class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>
		<div>
			<label for="stf-pass" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
				Kata Sandi Awal (min. 8 karakter) *
			</label>
			<input
				id="stf-pass"
				type="password"
				required
				minlength="8"
				bind:value={staffPassword}
				class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div>
				<label for="stf-role" class="block text-xs font-bold text-neutral-700 dark:text-neutral-300">
					Peran *
				</label>
				<select
					id="stf-role"
					bind:value={staffRole}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
				>
					<option value="branch_admin">Admin Cabang</option>
					<option value="admin">Owner / Super Admin</option>
				</select>
			</div>
			{#if staffRole === 'branch_admin'}
				<div>
					<label
						for="stf-branch"
						class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
					>
						Ditugaskan ke Cabang *
					</label>
					<select
						id="stf-branch"
						required
						bind:value={staffBranchId}
						class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
					>
						{#each branchRows as br (br.id)}
							<option value={br.id}>{br.name} ({br.code})</option>
						{/each}
					</select>
				</div>
			{/if}
		</div>
		<div class="flex justify-end gap-2 pt-2">
			<button
				type="button"
				onclick={() => (staffCreateOpen = false)}
				class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 dark:border-white/20 dark:text-neutral-200"
			>
				Batal
			</button>
			<button
				type="submit"
				disabled={staffSaving}
				class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				{staffSaving ? 'Membuat...' : 'Buat Akun Staf'}
			</button>
		</div>
	</form>
</Modal>

<Modal
	open={Boolean(editingStaff)}
	title={editingStaff ? `Ubah Peran — ${editingStaff.name}` : 'Ubah Peran Staf'}
	subtitle={editingStaff ? editingStaff.email : undefined}
	maxWidthClass="max-w-md"
	onClose={() => (editingStaff = null)}
>
	{#if editingStaff}
		<form onsubmit={handleUpdateStaff} class="space-y-4">
			{#if staffError}
				<div
					class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
				>
					{staffError}
				</div>
			{/if}
			<div>
				<label
					for="estf-role"
					class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
				>
					Peran Akses
				</label>
				<select
					id="estf-role"
					bind:value={editStaffRole}
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
				>
					<option value="branch_admin">Admin Cabang</option>
					<option value="admin">Owner / Super Admin</option>
					<option value="customer">Cabut Akses Admin (Jadikan Customer)</option>
				</select>
			</div>
			{#if editStaffRole === 'branch_admin'}
				<div>
					<label
						for="estf-branch"
						class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
					>
						Cabang Ditugaskan
					</label>
					<select
						id="estf-branch"
						required
						bind:value={editStaffBranchId}
						class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
					>
						{#each branchRows as br (br.id)}
							<option value={br.id}>{br.name} ({br.code})</option>
						{/each}
					</select>
				</div>
			{/if}
			<div class="flex justify-end gap-2 pt-2">
				<button
					type="button"
					onclick={() => (editingStaff = null)}
					class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 dark:border-white/20 dark:text-neutral-200"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={staffSaving}
					class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{staffSaving ? 'Menyimpan...' : 'Simpan Peran'}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Modal
	open={Boolean(targetingBranch)}
	title={targetingBranch
		? `Atur Target Income — ${targetingBranch.name} (${targetYear})`
		: 'Atur Target Income Cabang'}
	subtitle="Target income tahunan cabang ditetapkan Super Admin dan menjadi acuan performa admin cabang."
	maxWidthClass="max-w-md"
	onClose={() => (targetingBranch = null)}
>
	{#if targetingBranch}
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
					Omzet Lunas {targetYear}:
					<strong class="ml-1 text-emerald-700 dark:text-emerald-400"
						>{formatRupiah(targetingBranch.performance.annualPaidIncome)}</strong
					>
				</p>
				<p class="mt-1 text-neutral-500 dark:text-neutral-400">
					Level Cabang:
					<strong class="ml-1 text-neutral-950 dark:text-white"
						>Level {targetingBranch.performance.level.label}</strong
					>
					({targetingBranch.performance.level.shortRange})
				</p>
			</div>

			<div>
				<label
					for="br-tgt-amt"
					class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
				>
					Target Income Tahun {targetYear} (Rp) *
				</label>
				<input
					id="br-tgt-amt"
					type="number"
					min="0"
					max="100000000000"
					step="1000000"
					required
					bind:value={targetAmount}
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
							onclick={() => (targetAmount = preset.amount)}
							class="rounded-full border border-neutral-200 bg-surface px-2.5 py-1 text-[11px] font-bold text-neutral-700 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200 dark:hover:border-white"
						>
							{preset.label}
						</button>
					{/each}
				</div>
			</div>

			<div>
				<label
					for="br-tgt-notes"
					class="block text-xs font-bold text-neutral-700 dark:text-neutral-300"
				>
					Catatan Target (Opsional)
				</label>
				<textarea
					id="br-tgt-notes"
					rows="2"
					maxlength="400"
					bind:value={targetNotes}
					placeholder="Mis. Target Q1–Q4 termasuk musim wisuda & event instansi"
					class="mt-1.5 w-full rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>

			<div class="flex justify-end gap-2 pt-2">
				<button
					type="button"
					onclick={() => (targetingBranch = null)}
					class="rounded-full border border-neutral-300 px-4 py-2 text-xs font-bold text-neutral-700 dark:border-white/20 dark:text-neutral-200"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={targetSaving}
					class="rounded-full bg-neutral-950 px-5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{targetSaving ? 'Menyimpan...' : 'Simpan Target'}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
