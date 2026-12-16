<script lang="ts">
	import { goto } from '$app/navigation';
	import type { Branch, CompanySettings } from '#lib/server/db/schema';
	import { rentalCart } from '#lib/stores/cart.svelte';
	import { resolveCmsConfig, type ResolvedCmsConfig } from '#lib/utils/cms';

	interface Props {
		settings: CompanySettings;
		branches?: Branch[];
		cmsConfig?: ResolvedCmsConfig;
		totalItems: number;
		totalCategories: number;
	}

	let { settings, branches = [], cmsConfig, totalItems, totalCategories }: Props = $props();
	let searchQuery = $state('');

	let resolvedCms = $derived(cmsConfig ?? resolveCmsConfig(settings));
	let branchCitiesLabel = $derived(
		branches.length > 0 ? `Cabang ${branches.map((b) => b.city).join(' & ')}` : settings.companyName
	);
	let regionShortList = $derived(
		resolvedCms.deliveryRegions.map((r) => r.label).join(' · ')
	);

	function handleSearch(event: SubmitEvent): void {
		event.preventDefault();
		const q = searchQuery.trim();
		void goto(q ? `/katalog?q=${encodeURIComponent(q)}` : '/katalog');
	}
</script>

<section class="relative overflow-hidden bg-surface pt-10 pb-20 sm:pt-14 sm:pb-24 dark:bg-black">
	<!-- Subtle ambient depth behind hero card -->
	<div
		class="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[radial-gradient(ellipse_65%_50%_at_50%_0%,rgba(10,10,10,0.045),transparent_70%)] dark:bg-[radial-gradient(ellipse_65%_50%_at_50%_0%,rgba(255,255,255,0.08),transparent_70%)]"
	></div>

	<div class="relative mx-auto max-w-6xl px-6">
		<!-- Main Sculpted Hero Canvas -->
		<div
			class="rounded-[2.5rem] border border-neutral-200/90 bg-white px-6 py-14 shadow-xl shadow-neutral-950/[0.04] sm:rounded-[3rem] sm:px-12 sm:py-20 dark:border-white/15 dark:bg-[#09090b] dark:shadow-2xl dark:shadow-black"
		>
			<div class="mx-auto max-w-3xl text-center">
				<span
					class="inline-flex items-center gap-2.5 rounded-full border border-neutral-200 bg-surface px-4 py-1.5 text-xs font-semibold tracking-wide text-neutral-800 dark:border-white/20 dark:bg-white/[0.06] dark:text-white"
				>
					<span
						class="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)] dark:bg-emerald-400 dark:shadow-[0_0_8px_#34d399]"
					></span>
					{branchCitiesLabel}{#if regionShortList} · Delivery {regionShortList}{/if}
				</span>

				<h1
					class="mt-6 text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl sm:leading-tight dark:text-white"
				>
					{settings.tagline}
				</h1>

				<p class="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
					{settings.aboutShort}
				</p>

				<!-- Instant Catalog Search -->
				<form
					onsubmit={handleSearch}
					class="mx-auto mt-9 flex max-w-2xl flex-col gap-2.5 rounded-[2rem] border-2 border-neutral-200 bg-surface p-2 shadow-sm transition focus-within:border-neutral-950 sm:flex-row sm:items-center sm:rounded-full dark:border-white/20 dark:bg-black dark:shadow-xl dark:shadow-black/50 dark:focus-within:border-white"
				>
					<div class="relative flex flex-1 items-center">
						<svg
							class="pointer-events-none absolute left-4 h-4 w-4 text-neutral-400"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
						>
							<circle cx="11" cy="11" r="7" />
							<path stroke-linecap="round" d="M20 20l-3.5-3.5" />
						</svg>
						<label for="hero-catalog-search" class="sr-only">Cari barang yang ingin disewa</label>
						<input
							id="hero-catalog-search"
							type="search"
							bind:value={searchQuery}
							placeholder="Cari proyektor, sound system, iPhone, laptop ROG, tenda, toga..."
							class="w-full rounded-full bg-transparent py-3 pr-4 pl-11 text-sm text-neutral-950 placeholder:text-neutral-400 focus:outline-none dark:text-white dark:placeholder:text-neutral-500"
						/>
					</div>
					<button
						type="submit"
						class="shrink-0 rounded-full bg-neutral-950 px-7 py-3 text-sm font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Cari Barang
					</button>
				</form>

				<!-- Popular Search Chips (Dinamis dari DB CMS) -->
				{#if resolvedCms.popularSearches.length > 0}
					<div class="mt-5 flex flex-wrap items-center justify-center gap-2">
						<span class="mr-1 text-xs font-medium text-neutral-500 dark:text-neutral-400">
							Populer:
						</span>
						{#each resolvedCms.popularSearches as term (term)}
							<a
								href={`/katalog?q=${encodeURIComponent(term)}`}
								class="rounded-full border border-neutral-200 bg-surface px-3.5 py-1.5 text-xs font-medium text-neutral-700 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/15 dark:bg-white/[0.04] dark:text-neutral-200 dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
							>
								{term}
							</a>
						{/each}
					</div>
				{/if}

				<div class="mt-9 flex flex-wrap items-center justify-center gap-3">
					<a
						href="/katalog"
						class="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Jelajahi {totalItems > 0 ? `${totalItems}+` : 'Semua'} Katalog Barang
						<svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
							<path
								fill-rule="evenodd"
								d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
								clip-rule="evenodd"
							/>
						</svg>
					</a>
					<a
						href="/keranjang"
						class="inline-flex items-center gap-2 rounded-full border-2 border-neutral-300 bg-white px-7 py-3.5 text-sm font-semibold text-neutral-950 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-black dark:text-white dark:hover:border-white dark:hover:bg-white/10"
					>
						Lihat Keranjang Sewa
						{#if rentalCart.totalUnits > 0}
							<span
								class="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white dark:bg-emerald-400 dark:text-black"
							>
								{rentalCart.totalUnits}
							</span>
						{/if}
					</a>
				</div>
			</div>
		</div>

		<!-- Bento Metrics Row -->
		<div class="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-4">
			<div
				class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm transition hover:border-neutral-300 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/35"
			>
				<p class="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
					Pilihan Unit
				</p>
				<p class="mt-2.5 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
					{totalItems > 0 ? `${totalItems}+` : 'Lengkap'}
				</p>
				<p class="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
					Sewa 1 atau banyak barang sekaligus dalam satu keranjang.
				</p>
			</div>

			<div
				class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm transition hover:border-neutral-300 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/35"
			>
				<p class="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
					Estimasi Transparan
				</p>
				<p class="mt-2.5 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
					Real-Time
				</p>
				<p class="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
					Tarif &amp; stok {branchCitiesLabel} langsung terhitung otomatis.
				</p>
			</div>

			<div
				class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm transition hover:border-neutral-300 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/35"
			>
				<p class="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
					Area Delivery
				</p>
				<p class="mt-2.5 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
					{resolvedCms.deliveryRegions.length} Wilayah
				</p>
				<p class="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
					Antar-jemput {regionShortList} atau ambil langsung di kios.
				</p>
			</div>

			<div
				class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm transition hover:border-neutral-300 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/35"
			>
				<p class="text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
					Loyalitas Sewa
				</p>
				<p class="mt-2.5 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
					{totalCategories} Kategori
				</p>
				<p class="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
					Bonus Rekening Poin otomatis tiap pengembalian + voucher promo.
				</p>
			</div>
		</div>
	</div>
</section>
