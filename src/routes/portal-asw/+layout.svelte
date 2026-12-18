<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { authClient } from '#lib/auth-client';
	import AdminSidebar from '#lib/components/admin/AdminSidebar.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import type { LayoutData } from './$types';

	interface Props {
		data: LayoutData;
		children: Snippet;
	}

	let { data, children }: Props = $props();
	let mobileDrawerOpen = $state(false);
	let signingOut = $state(false);

	async function handleMobileSignOut(): Promise<void> {
		if (signingOut) return;
		signingOut = true;
		try {
			await authClient.signOut();
			mobileDrawerOpen = false;
			await goto('/login', { refreshAll: true });
		} finally {
			signingOut = false;
		}
	}
</script>

<div class="min-h-screen bg-surface text-neutral-950 lg:flex dark:bg-black dark:text-white">
	<!-- Sidebar Desktop -->
	<aside
		class="hidden w-68 shrink-0 border-r border-neutral-200 bg-white lg:sticky lg:top-0 lg:block lg:h-screen dark:border-white/15 dark:bg-[#09090b]"
	>
		<AdminSidebar
			companyName={data.companyName}
			logoUrl={data.logoUrl}
			userName={data.user.name}
			userEmail={data.user.email}
			isSuperAdmin={data.isSuperAdmin}
			branchName={data.assignedBranch?.name ?? null}
			branchLevel={data.assignedBranchPerformance?.level ?? null}
		/>
	</aside>

	<!-- Header Mobile Sticky -->
	<header
		class="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-neutral-200 bg-white/90 px-4 backdrop-blur-xl lg:hidden dark:border-white/15 dark:bg-black/90"
	>
		<a
			href="/portal-asw"
			class="flex items-center gap-2.5 text-sm font-bold tracking-tight text-neutral-950 dark:text-white"
		>
			<img
				src={data.logoUrl}
				alt={data.companyName}
				class="h-8 w-8 rounded-full object-cover ring-1 ring-neutral-200 dark:ring-2 dark:ring-white/25"
			/>
			<span>{data.companyName}</span>
		</a>
		<div class="flex items-center gap-2">
			<ThemeToggle variant="icon" />
			<button
				type="button"
				disabled={signingOut}
				onclick={handleMobileSignOut}
				class="rounded-full border border-neutral-200 bg-surface px-3 py-1.5 text-xs font-bold text-neutral-700 transition hover:border-red-500 hover:text-red-600 disabled:opacity-50 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:border-red-400 dark:hover:text-red-300"
			>
				{signingOut ? '...' : 'Keluar'}
			</button>
			<button
				type="button"
				onclick={() => (mobileDrawerOpen = !mobileDrawerOpen)}
				aria-label="Buka menu admin"
				class="rounded-full border border-neutral-200 bg-surface p-2 text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
			>
				<svg
					class="h-5 w-5"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.75"
				>
					<path stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M4 12h16M4 17h16" />
				</svg>
			</button>
		</div>
	</header>

	{#if mobileDrawerOpen}
		<div class="fixed inset-0 z-40 flex lg:hidden">
			<button
				type="button"
				aria-label="Tutup sidebar"
				onclick={() => (mobileDrawerOpen = false)}
				class="fixed inset-0 bg-neutral-950/45 backdrop-blur-sm dark:bg-black/75"
			></button>
			<div
				class="relative z-10 h-full w-72 max-w-[85vw] border-r border-neutral-200 bg-white shadow-2xl dark:border-white/15 dark:bg-[#09090b]"
			>
				<AdminSidebar
					companyName={data.companyName}
					logoUrl={data.logoUrl}
					userName={data.user.name}
					userEmail={data.user.email}
					isSuperAdmin={data.isSuperAdmin}
					branchName={data.assignedBranch?.name ?? null}
					branchLevel={data.assignedBranchPerformance?.level ?? null}
					onNavigate={() => (mobileDrawerOpen = false)}
				/>
			</div>
		</div>
	{/if}

	<main class="min-w-0 flex-1 px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
		<div class="mx-auto max-w-5xl">
			{@render children()}
		</div>
	</main>
</div>
