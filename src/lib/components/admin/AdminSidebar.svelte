<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { authClient } from '#lib/auth-client';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import type { ResolvedBranchLevel } from '#lib/utils/branch-level';

	interface Props {
		companyName: string;
		logoUrl?: string | null;
		userName: string;
		userEmail: string;
		isSuperAdmin?: boolean;
		branchName?: string | null;
		branchLevel?: ResolvedBranchLevel | null;
		onNavigate?: () => void;
	}

	let {
		companyName,
		logoUrl = '/logo-adasewa.jpg',
		userName,
		userEmail,
		isSuperAdmin = true,
		branchName = null,
		branchLevel = null,
		onNavigate
	}: Props = $props();
	let signingOut = $state(false);

	let links = $derived.by(() => {
		const base = [
			{ href: '/portal-asw', label: 'Ringkasan', exact: true },
			{ href: '/portal-asw/orders', label: 'Transaksi & Pengembalian', exact: false },
			{
				href: '/portal-asw/catalog',
				label: isSuperAdmin ? 'Katalog & Harga Cabang' : 'Harga & Stok Cabang',
				exact: false
			},
			{ href: '/portal-asw/promos', label: 'Promo & Diskon', exact: false },
			{
				href: '/portal-asw/branches',
				label: isSuperAdmin ? 'Cabang & Kios' : 'Info Cabang & Kios',
				exact: false
			}
		];

		if (isSuperAdmin) {
			return [
				base[0]!,
				base[1]!,
				{ href: '/portal-asw/payment', label: 'Pembayaran & QRIS', exact: false },
				...base.slice(2),
				{ href: '/portal-asw/points', label: 'Rekening Poin', exact: false },
				{ href: '/portal-asw/blog', label: 'Blog & Artikel SEO', exact: false },
				{ href: '/portal-asw/services', label: 'Paket Layanan', exact: false },
				{ href: '/portal-asw/portfolios', label: 'Dokumentasi Acara', exact: false },
				{ href: '/portal-asw/settings', label: 'Pengaturan Perusahaan', exact: false }
			];
		}

		return base;
	});

	let pathname = $derived(page.url.pathname);

	function isActive(href: string, exact: boolean): boolean {
		if (exact) return pathname === href;
		return pathname === href || pathname.startsWith(`${href}/`);
	}

	async function handleSignOut(): Promise<void> {
		signingOut = true;
		try {
			await authClient.signOut();
			await goto('/login', { refreshAll: true });
		} finally {
			signingOut = false;
		}
	}
</script>

<div
	class="flex h-full flex-col overflow-hidden bg-white px-5 py-5 text-neutral-950 dark:bg-[#09090b] dark:text-white"
>
	<div class="shrink-0">
		<a
			href="/portal-asw"
			onclick={onNavigate}
			class="flex items-center gap-3 px-2 text-sm font-bold tracking-tight text-neutral-950 dark:text-white"
		>
			<img
				src={logoUrl || '/logo-adasewa.jpg'}
				alt={companyName}
				class="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-neutral-200 dark:ring-2 dark:ring-white/25"
			/>
			<div class="min-w-0">
				<p class="truncate text-sm font-semibold text-neutral-950 dark:text-white">
					{companyName}
				</p>
				<p
					class="truncate text-xs font-semibold {isSuperAdmin
						? 'text-neutral-500 dark:text-neutral-400'
						: 'text-emerald-700 dark:text-emerald-400'}"
				>
					{isSuperAdmin ? 'Owner · Semua Cabang' : `📍 ${branchName ?? 'Admin Cabang'}`}
				</p>
				{#if !isSuperAdmin && branchLevel}
					<span
						class="mt-1 inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold {branchLevel.badgeClass}"
					>
						Level {branchLevel.label}
					</span>
				{/if}
			</div>
		</a>
	</div>

	<nav aria-label="Menu admin" class="mt-5 min-h-0 flex-1 space-y-1 overflow-y-auto pr-1 pb-3">
		{#each links as item (item.href)}
			<a
				href={item.href}
				onclick={onNavigate}
				class="flex items-center justify-between rounded-full px-4 py-2 text-[13.5px] whitespace-nowrap transition {isActive(
					item.href,
					item.exact
				)
					? 'bg-neutral-950 font-semibold text-white dark:bg-white dark:text-black'
					: 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-950 dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white'}"
			>
				<span class="truncate">{item.label}</span>
			</a>
		{/each}
	</nav>

	<div class="shrink-0 space-y-2.5 border-t border-neutral-200 pt-4 dark:border-white/10">
		<ThemeToggle variant="full" />

		<a
			href="/"
			target="_blank"
			rel="noopener noreferrer"
			class="flex items-center justify-between rounded-full border border-neutral-200 bg-surface px-4 py-2 text-xs font-bold text-neutral-800 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
		>
			<span>Lihat Situs Publik</span>
			<span aria-hidden="true">↗</span>
		</a>

		<div
			class="rounded-[1.25rem] border border-neutral-200 bg-surface p-3.5 dark:border-white/15 dark:bg-black"
		>
			<p class="truncate text-xs font-bold text-neutral-950 dark:text-white">{userName}</p>
			<p class="truncate text-[11px] text-neutral-500 dark:text-neutral-400">{userEmail}</p>
			<button
				type="button"
				disabled={signingOut}
				onclick={handleSignOut}
				class="mt-2.5 w-full rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:border-red-500 hover:bg-red-100 disabled:opacity-50 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:border-red-400 dark:hover:bg-red-500/25"
			>
				{signingOut ? 'Keluar...' : 'Keluar Akun'}
			</button>
		</div>
	</div>
</div>
