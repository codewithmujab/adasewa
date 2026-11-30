<script lang="ts">
	import type { Portfolio } from '#lib/server/db/schema';

	interface Props {
		portfolio: Portfolio;
	}

	let { portfolio }: Props = $props();

	let completedYear = $derived(
		portfolio.completedAt ? new Date(portfolio.completedAt).getFullYear() : null
	);
</script>

<a
	href={`/portfolios/${portfolio.slug}`}
	class="group flex flex-col overflow-hidden rounded-[2rem] border border-neutral-200/90 bg-white shadow-sm shadow-neutral-950/[0.03] transition duration-300 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-xl hover:shadow-neutral-950/[0.06] dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/40 dark:hover:bg-[#121216]"
>
	<div class="p-3 pb-0">
		<div
			class="relative aspect-16/10 w-full overflow-hidden rounded-[1.5rem] bg-surface dark:bg-[#16161b]"
		>
			{#if portfolio.imageUrl}
				<img
					src={portfolio.imageUrl}
					alt={portfolio.title}
					loading="lazy"
					class="h-full w-full object-cover transition duration-500 group-hover:scale-105"
				/>
			{:else}
				<div
					class="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(10,10,10,0.05),_rgba(246,246,248,1))] p-6 text-center dark:bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.08),_rgba(12,12,15,1))]"
				>
					<span class="text-xs font-bold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
						{portfolio.category}
					</span>
					<span class="mt-2 text-lg font-bold tracking-tight text-neutral-900 dark:text-white">
						{portfolio.clientName}
					</span>
				</div>
			{/if}
			<div class="absolute top-3.5 left-3.5 flex items-center gap-2">
				<span
					class="rounded-full border border-neutral-200/90 bg-white/90 px-3.5 py-1 text-xs font-semibold text-neutral-900 backdrop-blur-md dark:border-white/15 dark:bg-black/80 dark:text-white"
				>
					{portfolio.category}
				</span>
			</div>
		</div>
	</div>

	<div class="flex flex-1 flex-col p-6 pt-5 sm:p-7 sm:pt-5">
		<div class="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
			<span class="font-semibold text-neutral-700 dark:text-neutral-300">{portfolio.clientName}</span>
			{#if completedYear}
				<span>{completedYear}</span>
			{/if}
		</div>

		<h3 class="mt-2.5 text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
			{portfolio.title}
		</h3>

		<p class="mt-2.5 flex-1 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
			{portfolio.summary}
		</p>

		<div class="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-neutral-950 dark:text-white">
			<span>Baca studi kasus</span>
			<svg
				class="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
				viewBox="0 0 20 20"
				fill="currentColor"
				aria-hidden="true"
			>
				<path
					fill-rule="evenodd"
					d="M3 10a.75.75 0 01.75-.75h10.638L10.23 5.29a.75.75 0 111.04-1.08l5.5 5.25a.75.75 0 010 1.08l-5.5 5.25a.75.75 0 11-1.04-1.08l4.158-3.96H3.75A.75.75 0 013 10z"
					clip-rule="evenodd"
				/>
			</svg>
		</div>
	</div>
</a>
