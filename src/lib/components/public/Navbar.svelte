<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import type { Branch, CompanySettings } from '#lib/server/db/schema';
	import { rentalCart } from '#lib/stores/cart.svelte';

	interface CurrentUserSummary {
		id: string;
		name: string;
		email: string;
		role: string;
		branchId: string | null;
		pointBalance: number;
	}

	interface Props {
		settings: CompanySettings;
		branches: Branch[];
		isAuthenticated: boolean;
		currentUser: CurrentUserSummary | null;
	}

	let { settings, branches, isAuthenticated, currentUser }: Props = $props();
	let mobileOpen = $state(false);
	let signingOut = $state(false);

	const navItems = [
		{ href: '/', label: 'Beranda' },
		{ href: '/katalog', label: 'Katalog Barang' },
		{ href: '/#cara-sewa', label: 'Cara Sewa' },
		{ href: '/#area-layanan', label: 'Cabang' },
		{ href: '/about', label: 'Tentang' }
	] as const;

	let pathname = $derived(page.url.pathname);
	let isStaff = $derived(currentUser?.role === 'admin' || currentUser?.role === 'branch_admin');
	let activeBranchId = $derived(rentalCart.branchId ?? branches[0]?.id ?? '');

	function isActive(href: string): boolean {
		if (href.startsWith('/#')) return false;
		if (href === '/') return pathname === '/';
		return pathname === href || pathname.startsWith(`${href}/`);
	}

	function handleBranchChange(nextId: string): void {
		const target = branches.find((b) => b.id === nextId);
		if (target) {
			rentalCart.selectBranch(target);
		}
	}

	async function handleSignOut(): Promise<void> {
		if (signingOut) return;
		signingOut = true;
		try {
			await authClient.signOut();
			mobileOpen = false;
			await goto('/login', { refreshAll: true });
		} finally {
			signingOut = false;
		}
	}
</script>

<header
	class="sticky top-0 z-40 bg-surface/85 px-4 pt-3.5 pb-2 backdrop-blur-xl sm:px-6 dark:bg-black/80 print:hidden"
>
	<div
		class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 rounded-full border border-neutral-200/90 bg-white/95 px-3.5 shadow-lg shadow-neutral-950/[0.06] sm:px-5 lg:gap-3 xl:max-w-7xl dark:border-white/15 dark:bg-[#0b0b0e]/95 dark:shadow-2xl dark:shadow-black/70"
	>
		<div class="flex shrink-0 items-center gap-2.5 xl:gap-3">
			<a
				href="/"
				class="flex shrink-0 items-center gap-2.5 text-sm font-bold tracking-tight text-neutral-950 dark:text-white"
				onclick={() => (mobileOpen = false)}
			>
				<img
					src={settings.logoUrl || '/logo-adasewa.jpg'}
					alt={settings.companyName}
					class="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-neutral-200 dark:ring-2 dark:ring-white/25"
				/>
				<div class="flex flex-col leading-tight whitespace-nowrap">
					<span class="text-sm font-bold">{settings.companyName}</span>
					<span class="text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
						Pusat Sewa Barang
					</span>
				</div>
			</a>

			<!-- Pemilih Cabang Cepat -->
			{#if branches.length > 0}
				<div class="hidden shrink-0 items-center sm:flex">
					<label for="nav-branch-select" class="sr-only">Pilih cabang penyewaan</label>
					<select
						id="nav-branch-select"
						value={activeBranchId}
						onchange={(e) => handleBranchChange(e.currentTarget.value)}
						class="max-w-[165px] truncate rounded-full border border-neutral-200 bg-surface px-3 py-1.5 text-xs font-medium text-neutral-900 transition hover:border-neutral-400 focus:border-neutral-950 focus:outline-none xl:max-w-[185px] xl:text-[13px] dark:border-white/20 dark:bg-white/10 dark:text-white dark:hover:border-white/40 dark:focus:border-white"
					>
						{#each branches as br (br.id)}
							<option value={br.id} class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
								📍 {br.name}
							</option>
						{/each}
					</select>
				</div>
			{/if}
		</div>

		<nav aria-label="Navigasi utama" class="hidden min-w-0 items-center gap-0.5 lg:flex xl:gap-1">
			{#each navItems as item (item.href)}
				<a
					href={item.href}
					class="shrink-0 rounded-full px-2.5 py-1.5 text-[13px] whitespace-nowrap transition xl:px-3.5 xl:text-sm {isActive(item.href)
						? 'bg-neutral-950 font-semibold text-white dark:bg-white dark:text-black'
						: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white'}"
				>
					{item.label}
				</a>
			{/each}
		</nav>

		<div class="flex shrink-0 items-center gap-1.5 xl:gap-2">
			<ThemeToggle variant="icon" />

			<button
				type="button"
				onclick={() => rentalCart.openDrawer()}
				aria-label="Buka keranjang sewa"
				class="relative inline-flex shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-[13px] font-medium whitespace-nowrap text-neutral-900 transition hover:border-neutral-950 xl:gap-2 xl:px-3.5 xl:py-2 xl:text-sm dark:border-white/20 dark:bg-white/[0.07] dark:text-white dark:hover:border-white/45 dark:hover:bg-white/15"
			>
				<svg
					class="h-4 w-4 shrink-0"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					aria-hidden="true"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="M3 4h2l2.4 11.2a1.5 1.5 0 001.47 1.2h8.76a1.5 1.5 0 001.46-1.16L21 7.5H6"
					/>
					<circle cx="9.5" cy="20" r="1.25" />
					<circle cx="17.5" cy="20" r="1.25" />
				</svg>
				<span class="hidden sm:inline lg:hidden xl:inline">Keranjang</span>
				{#if rentalCart.totalUnits > 0}
					<span
						class="flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1.5 text-xs font-bold text-white dark:bg-emerald-500 dark:text-black"
					>
						{rentalCart.totalUnits}
					</span>
				{/if}
			</button>

			<div class="hidden shrink-0 items-center gap-1.5 lg:flex xl:gap-2">
				{#if isAuthenticated && currentUser}
					<a
						href="/akun#rekening-poin"
						title="Rekening Poin Sewa Anda"
						class="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-amber-800 transition hover:border-amber-400 xl:px-3 dark:border-amber-400/35 dark:bg-amber-400/15 dark:text-amber-300 dark:hover:border-amber-300"
					>
						<span aria-hidden="true">★</span>
						<span>{currentUser.pointBalance} Poin</span>
					</a>
					<a
						href="/akun"
						class="shrink-0 rounded-full bg-neutral-950 px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap text-white transition hover:bg-neutral-800 xl:px-4 xl:py-2 xl:text-sm dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Pesanan Saya
					</a>
					{#if isStaff}
						<a
							href="/admin"
							class="shrink-0 rounded-full border border-neutral-200 px-3 py-1.5 text-[13px] font-medium whitespace-nowrap text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 xl:px-3.5 xl:py-2 xl:text-sm dark:border-white/20 dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
						>
							Admin
						</a>
					{/if}
					<button
						type="button"
						disabled={signingOut}
						onclick={handleSignOut}
						title="Keluar dari akun"
						class="shrink-0 rounded-full border border-neutral-200 px-3 py-1.5 text-[13px] font-medium whitespace-nowrap text-neutral-600 transition hover:border-red-500 hover:bg-red-50 hover:text-red-600 disabled:opacity-50 xl:px-3.5 xl:py-2 xl:text-sm dark:border-white/20 dark:text-neutral-300 dark:hover:border-red-400 dark:hover:bg-red-500/15 dark:hover:text-red-300"
					>
						{signingOut ? 'Keluar...' : 'Keluar'}
					</button>
				{:else}
					<a
						href="/login"
						class="shrink-0 rounded-full bg-neutral-950 px-3.5 py-1.5 text-[13px] font-semibold whitespace-nowrap text-white transition hover:bg-neutral-800 xl:px-4 xl:py-2 xl:text-sm dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Masuk / Daftar
					</a>
				{/if}
			</div>

			<button
				type="button"
				onclick={() => (mobileOpen = !mobileOpen)}
				aria-label="Buka menu navigasi"
				aria-expanded={mobileOpen}
				class="inline-flex items-center justify-center rounded-full p-2 text-neutral-700 transition hover:bg-neutral-100 hover:text-neutral-950 lg:hidden dark:text-neutral-200 dark:hover:bg-white/10 dark:hover:text-white"
			>
				{#if mobileOpen}
					<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
						<path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
					</svg>
				{:else}
					<svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75">
						<path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M4 12h16M4 17h16" />
					</svg>
				{/if}
			</button>
		</div>
	</div>

	{#if mobileOpen}
		<div
			class="mx-auto mt-3 max-w-6xl rounded-[2rem] border border-neutral-200 bg-white p-6 shadow-xl shadow-neutral-950/10 lg:hidden dark:border-white/15 dark:bg-[#0b0b0e] dark:shadow-2xl"
		>
			{#if branches.length > 0}
				<div class="mb-4">
					<label
						for="mobile-branch-select"
						class="block text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400"
					>
						Cabang Penyewaan (Tarif &amp; Stok)
					</label>
					<select
						id="mobile-branch-select"
						value={activeBranchId}
						onchange={(e) => handleBranchChange(e.currentTarget.value)}
						class="mt-1.5 w-full rounded-2xl border border-neutral-200 bg-surface px-3.5 py-2.5 text-sm font-semibold text-neutral-950 dark:border-white/20 dark:bg-white/10 dark:text-white"
					>
						{#each branches as br (br.id)}
							<option value={br.id} class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
								📍 {br.name} — {br.city}
							</option>
						{/each}
					</select>
				</div>
			{/if}

			<nav class="flex flex-col gap-1.5">
				{#each navItems as item (item.href)}
					<a
						href={item.href}
						onclick={() => (mobileOpen = false)}
						class="rounded-2xl px-4 py-2.5 text-sm transition {isActive(item.href)
							? 'bg-neutral-950 font-bold text-white dark:bg-white dark:text-black'
							: 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-200 dark:hover:bg-white/10 dark:hover:text-white'}"
					>
						{item.label}
					</a>
				{/each}
				<div class="mt-3 flex flex-col gap-2 border-t border-neutral-200 pt-4 dark:border-white/10">
					<ThemeToggle variant="full" />
					<a
						href="/keranjang"
						onclick={() => (mobileOpen = false)}
						class="rounded-full border border-neutral-200 px-4 py-2.5 text-center text-sm font-semibold text-neutral-900 dark:border-white/20 dark:text-white"
					>
						Keranjang Sewa ({rentalCart.totalUnits})
					</a>
					{#if isAuthenticated && currentUser}
						<div
							class="rounded-2xl border border-neutral-200/80 bg-surface px-4 py-2.5 text-xs dark:border-white/10 dark:bg-black"
						>
							<p class="truncate font-bold text-neutral-950 dark:text-white">
								{currentUser.name}
								<span class="ml-1 font-normal text-neutral-500 dark:text-neutral-400">
									({currentUser.role === 'admin'
										? 'Owner'
										: currentUser.role === 'branch_admin'
											? 'Admin Cabang'
											: 'Pemesan'})
								</span>
							</p>
							<p class="truncate text-neutral-500 dark:text-neutral-400">{currentUser.email}</p>
						</div>
						<a
							href="/akun"
							onclick={() => (mobileOpen = false)}
							class="rounded-full bg-neutral-950 px-4 py-2.5 text-center text-sm font-bold text-white dark:bg-white dark:text-black"
						>
							Dashboard Pemesan
						</a>
						{#if isStaff}
							<a
								href="/admin"
								onclick={() => (mobileOpen = false)}
								class="rounded-full border border-neutral-200 px-4 py-2 text-center text-xs font-semibold text-neutral-700 dark:border-white/20 dark:text-neutral-200"
							>
								Dashboard Admin
							</a>
						{/if}
						<button
							type="button"
							disabled={signingOut}
							onclick={handleSignOut}
							class="rounded-full border border-red-200 bg-red-50 px-4 py-2.5 text-center text-sm font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25"
						>
							{signingOut ? 'Keluar...' : 'Keluar Akun'}
						</button>
					{:else}
						<a
							href="/login"
							onclick={() => (mobileOpen = false)}
							class="rounded-full bg-neutral-950 px-4 py-2.5 text-center text-sm font-bold text-white dark:bg-white dark:text-black"
						>
							Masuk / Daftar Pemesan
						</a>
					{/if}
				</div>
			</nav>
		</div>
	{/if}
</header>
