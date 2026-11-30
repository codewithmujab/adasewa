<script lang="ts">
	import ServiceCard from '#lib/components/public/ServiceCard.svelte';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	let searchQuery = $state('');

	let filteredServices = $derived.by(() => {
		const q = searchQuery.trim().toLowerCase();
		if (!q) return data.services;
		return data.services.filter(
			(item) =>
				item.title.toLowerCase().includes(q) ||
				item.shortDescription.toLowerCase().includes(q) ||
				(item.icon?.toLowerCase().includes(q) ?? false)
		);
	});
</script>

<svelte:head>
	<title>Layanan — {data.settings.companyName}</title>
	<meta
		name="description"
		content={`Daftar layanan profesional dari ${data.settings.companyName}.`}
	/>
</svelte:head>

<section class="bg-surface pt-12 pb-10 sm:pt-16 dark:bg-black">
	<div class="mx-auto max-w-6xl px-6">
		<div
			class="rounded-[2.5rem] border border-neutral-200/90 bg-white p-7 shadow-sm sm:p-10 dark:border-white/15 dark:bg-[#0b0b0e] dark:shadow-none"
		>
			<div class="flex flex-col justify-between gap-6 md:flex-row md:items-end">
				<div class="max-w-2xl">
					<span
						class="inline-flex rounded-full border border-neutral-200 bg-surface px-3.5 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
					>
						Paket Layanan
					</span>
					<h1 class="mt-4 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
						Solusi yang dirancang untuk performa jangka panjang.
					</h1>
				</div>

				<div class="w-full md:w-72">
					<label for="service-search" class="sr-only">Cari layanan</label>
					<input
						id="service-search"
						type="search"
						bind:value={searchQuery}
						placeholder="Cari layanan..."
						class="w-full rounded-full border border-neutral-300 bg-white px-5 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
					/>
				</div>
			</div>
		</div>
	</div>
</section>

<section class="bg-surface pt-4 pb-24 dark:bg-black">
	<div class="mx-auto max-w-6xl px-6">
		{#if filteredServices.length > 0}
			<div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
				{#each filteredServices as service (service.id)}
					<ServiceCard {service} />
				{/each}
			</div>
		{:else}
			<div
				class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-14 text-center shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
			>
				<p class="text-sm text-neutral-500 dark:text-neutral-400">
					{searchQuery.trim()
						? `Tidak ditemukan layanan yang cocok dengan "${searchQuery}".`
						: 'Belum ada layanan yang tersedia.'}
				</p>
			</div>
		{/if}
	</div>
</section>
