<script lang="ts">
	import type { Service } from '#lib/server/db/schema';

	interface Props {
		service: Service;
	}

	let { service }: Props = $props();
</script>

<a
	href={`/services/${service.slug}`}
	class="group flex flex-col overflow-hidden rounded-[2rem] border border-neutral-200/90 bg-white shadow-sm shadow-neutral-950/[0.03] transition duration-300 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-xl hover:shadow-neutral-950/[0.06] dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/40 dark:hover:bg-[#121216]"
>
	<div class="p-3 pb-0">
		{#if service.imageUrl}
			<div class="aspect-16/10 w-full overflow-hidden rounded-[1.5rem] bg-surface dark:bg-[#16161b]">
				<img
					src={service.imageUrl}
					alt={service.title}
					loading="lazy"
					class="h-full w-full object-cover transition duration-500 group-hover:scale-105"
				/>
			</div>
		{:else}
			<div
				class="flex aspect-16/10 w-full items-center justify-center rounded-[1.5rem] bg-[radial-gradient(circle_at_top,_rgba(10,10,10,0.05),_rgba(246,246,248,1))] text-neutral-700 dark:bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.08),_rgba(12,12,15,1))] dark:text-neutral-300"
			>
				<span
					class="rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-bold tracking-wider text-neutral-900 uppercase dark:border-white/15 dark:bg-white/10 dark:text-white"
				>
					{service.icon || 'Layanan'}
				</span>
			</div>
		{/if}
	</div>

	<div class="flex flex-1 flex-col p-6 pt-5 sm:p-7 sm:pt-5">
		<div class="flex items-center justify-between gap-2">
			<span class="text-xs font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
				{service.icon || 'Solusi'}
			</span>
			{#if service.isFeatured}
				<span
					class="rounded-full bg-neutral-950 px-3 py-0.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
				>
					Unggulan
				</span>
			{/if}
		</div>

		<h3 class="mt-3 text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
			{service.title}
		</h3>

		<p class="mt-2.5 flex-1 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
			{service.shortDescription}
		</p>

		<div class="mt-6 inline-flex items-center gap-1.5 text-sm font-bold text-neutral-950 dark:text-white">
			<span>Pelajari selengkapnya</span>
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
