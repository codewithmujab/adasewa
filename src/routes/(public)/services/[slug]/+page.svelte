<script lang="ts">
	import PortfolioCard from '#lib/components/public/PortfolioCard.svelte';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let paragraphs = $derived(
		data.service.description
			.split(/\n{2,}/)
			.map((p) => p.trim())
			.filter((p) => p.length > 0)
	);
</script>

<svelte:head>
	<title>{data.service.title} — {data.settings.companyName}</title>
	<meta name="description" content={data.service.shortDescription} />
</svelte:head>

<article class="bg-surface pt-10 pb-24 sm:pt-16 dark:bg-black">
	<div class="mx-auto max-w-4xl px-6">
		<a
			href="/services"
			class="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
		>
			← Kembali ke Layanan
		</a>

		<div
			class="mt-8 rounded-[2.5rem] border border-neutral-200/90 bg-white p-7 shadow-sm sm:p-12 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex flex-wrap items-center gap-3">
				{#if data.service.icon}
					<span
						class="rounded-full border border-neutral-200 bg-surface px-3.5 py-1 text-xs font-bold tracking-wider text-neutral-700 uppercase dark:border-white/15 dark:bg-white/10 dark:text-neutral-200"
					>
						{data.service.icon}
					</span>
				{/if}
				{#if data.service.isFeatured}
					<span
						class="rounded-full bg-neutral-950 px-3.5 py-1 text-xs font-semibold text-white dark:bg-white dark:text-black"
					>
						Layanan Unggulan
					</span>
				{/if}
			</div>

			<h1 class="mt-5 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
				{data.service.title}
			</h1>
			<p class="mt-5 text-lg leading-relaxed text-neutral-600 dark:text-neutral-300">
				{data.service.shortDescription}
			</p>

			{#if data.service.imageUrl}
				<div
					class="mt-8 overflow-hidden rounded-[2rem] border border-neutral-200 bg-surface p-2 dark:border-white/15 dark:bg-black"
				>
					<img
						src={data.service.imageUrl}
						alt={data.service.title}
						class="aspect-video w-full rounded-[1.5rem] object-cover"
					/>
				</div>
			{/if}

			<div class="mt-10 space-y-6 text-base leading-8 text-neutral-600 dark:text-neutral-300">
				{#each paragraphs as paragraph, idx (idx)}
					<p class="whitespace-pre-line">{paragraph}</p>
				{/each}
			</div>

			<div
				class="mt-12 rounded-[2rem] border border-neutral-200 bg-surface p-7 sm:p-9 dark:border-white/15 dark:bg-black"
			>
				<h2 class="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
					Tertarik dengan layanan {data.service.title}?
				</h2>
				<p class="mt-2 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
					Hubungi tim kami untuk sesi konsultasi kebutuhan, estimasi timeline, dan paket terbaik.
				</p>
				<div class="mt-6 flex flex-wrap gap-3">
					<a
						href={`mailto:${data.settings.email}?subject=${encodeURIComponent(`Konsultasi Layanan: ${data.service.title}`)}`}
						class="inline-flex items-center justify-center rounded-full bg-neutral-950 px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Hubungi Tim Kami
					</a>
					<a
						href="/katalog"
						class="inline-flex items-center justify-center rounded-full border border-neutral-300 bg-white px-7 py-3.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-transparent dark:text-white dark:hover:border-white dark:hover:bg-white/10"
					>
						Lihat Katalog Unit
					</a>
				</div>
			</div>
		</div>
	</div>
</article>

{#if data.relatedPortfolios.length > 0}
	<section class="border-t border-neutral-200/80 bg-surface py-20 dark:border-white/10 dark:bg-black">
		<div class="mx-auto max-w-6xl px-6">
			<h2 class="text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				Portofolio Terkait
			</h2>
			<div class="mt-8 grid gap-8 md:grid-cols-2">
				{#each data.relatedPortfolios as portfolio (portfolio.id)}
					<PortfolioCard {portfolio} />
				{/each}
			</div>
		</div>
	</section>
{/if}
