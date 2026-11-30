<script lang="ts">
	import type { PortfolioMediaItem } from '#lib/server/db/schema';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	let activeLightbox = $state<PortfolioMediaItem | null>(null);

	let formattedDate = $derived(
		data.portfolio.completedAt
			? new Intl.DateTimeFormat('id-ID', {
					month: 'long',
					year: 'numeric'
				}).format(new Date(data.portfolio.completedAt))
			: null
	);

	let paragraphs = $derived(
		data.portfolio.content
			.split(/\n{2,}/)
			.map((p) => p.trim())
			.filter((p) => p.length > 0)
	);

	function handleKeydown(event: KeyboardEvent): void {
		if (activeLightbox && event.key === 'Escape') {
			activeLightbox = null;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>{data.portfolio.title} — {data.settings.companyName}</title>
	<meta name="description" content={data.portfolio.summary} />
</svelte:head>

<article class="bg-surface pt-10 pb-24 sm:pt-16 dark:bg-black">
	<div class="mx-auto max-w-4xl px-6">
		<a
			href="/portfolios"
			class="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
		>
			← Kembali ke Dokumentasi
		</a>

		<div
			class="mt-8 rounded-[2.5rem] border border-neutral-200/90 bg-white p-7 shadow-sm sm:p-12 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="flex flex-wrap items-center gap-2.5">
				<span
					class="rounded-full bg-neutral-950 px-3.5 py-1 text-xs font-semibold text-white dark:bg-white dark:text-black"
				>
					{data.portfolio.category}
				</span>
				{#if data.relatedService}
					<a
						href={`/services/${data.relatedService.slug}`}
						class="rounded-full border border-neutral-300 bg-surface px-3.5 py-1 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
					>
						Layanan: {data.relatedService.title}
					</a>
				{/if}
			</div>

			<h1 class="mt-5 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
				{data.portfolio.title}
			</h1>
			<p class="mt-5 text-lg leading-relaxed text-neutral-600 dark:text-neutral-300">
				{data.portfolio.summary}
			</p>

			<dl
				class="mt-8 grid grid-cols-2 gap-6 border-y border-neutral-200/80 py-6 sm:grid-cols-3 dark:border-white/10"
			>
				<div>
					<dt
						class="text-xs font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400"
					>
						Klien
					</dt>
					<dd class="mt-1.5 text-sm font-bold text-neutral-950 dark:text-white">
						{data.portfolio.clientName}
					</dd>
				</div>
				{#if formattedDate}
					<div>
						<dt
							class="text-xs font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400"
						>
							Selesai
						</dt>
						<dd class="mt-1.5 text-sm font-bold text-neutral-950 dark:text-white">
							{formattedDate}
						</dd>
					</div>
				{/if}
				{#if data.portfolio.projectUrl}
					<div>
						<dt
							class="text-xs font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400"
						>
							Tautan
						</dt>
						<dd class="mt-1.5">
							<a
								href={data.portfolio.projectUrl}
								target="_blank"
								rel="noopener noreferrer"
								class="inline-flex items-center gap-1 text-sm font-bold text-neutral-950 underline decoration-neutral-400 underline-offset-4 hover:decoration-neutral-950 dark:text-white dark:decoration-white/40 dark:hover:decoration-white"
							>
								Kunjungi Proyek
							</a>
						</dd>
					</div>
				{/if}
			</dl>

			{#if data.portfolio.imageUrl}
				<div
					class="mt-8 overflow-hidden rounded-[2rem] border border-neutral-200 bg-surface p-2 dark:border-white/15 dark:bg-black"
				>
					<img
						src={data.portfolio.imageUrl}
						alt={data.portfolio.title}
						class="aspect-video w-full rounded-[1.5rem] object-cover"
					/>
				</div>
			{/if}

			<div class="mt-10 space-y-6 text-base leading-8 text-neutral-600 dark:text-neutral-300">
				{#each paragraphs as paragraph, idx (idx)}
					<p class="whitespace-pre-line">{paragraph}</p>
				{/each}
			</div>

			{#if data.portfolio.gallery.length > 0}
				<div class="mt-14 border-t border-neutral-200/80 pt-10 dark:border-white/10">
					<h2 class="text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
						Galeri Proyek
					</h2>
					<div class="mt-6 grid gap-4 sm:grid-cols-2">
						{#each data.portfolio.gallery as item (item.imageKey)}
							<button
								type="button"
								onclick={() => (activeLightbox = item)}
								class="group overflow-hidden rounded-[1.5rem] border border-neutral-200 bg-surface p-2 text-left transition hover:border-neutral-400 dark:border-white/15 dark:bg-black dark:hover:border-white/40"
							>
								<img
									src={item.imageUrl}
									alt={item.alt || data.portfolio.title}
									loading="lazy"
									class="aspect-16/10 w-full rounded-[1.15rem] object-cover transition duration-500 group-hover:scale-105"
								/>
								{#if item.alt}
									<p class="px-2 pt-2.5 pb-1 text-xs text-neutral-500 dark:text-neutral-400">
										{item.alt}
									</p>
								{/if}
							</button>
						{/each}
					</div>
				</div>
			{/if}
		</div>
	</div>
</article>

{#if activeLightbox}
	<div
		class="fixed inset-0 z-50 flex items-center justify-center bg-surface/95 p-6 backdrop-blur-md dark:bg-black/90"
		role="dialog"
		aria-modal="true"
		aria-label="Pratinjau gambar galeri"
	>
		<button
			type="button"
			aria-label="Tutup pratinjau"
			onclick={() => (activeLightbox = null)}
			class="fixed inset-0 cursor-default"
		></button>
		<div class="relative z-10 max-h-[90vh] max-w-5xl">
			<img
				src={activeLightbox.imageUrl}
				alt={activeLightbox.alt || data.portfolio.title}
				class="max-h-[82vh] rounded-[1.75rem] border border-neutral-200 object-contain shadow-xl shadow-neutral-950/10 dark:border-white/20 dark:shadow-none"
			/>
			<div
				class="mt-4 flex items-center justify-between text-sm text-neutral-600 dark:text-neutral-300"
			>
				<span>{activeLightbox.alt || data.portfolio.title}</span>
				<button
					type="button"
					onclick={() => (activeLightbox = null)}
					class="rounded-full bg-neutral-950 px-5 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					Tutup
				</button>
			</div>
		</div>
	</div>
{/if}
