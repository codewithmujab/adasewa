<script lang="ts">
	import { parseBlogContent, type InlineToken } from '#lib/utils/blog';

	interface Props {
		content: string;
	}

	let { content }: Props = $props();

	let blocks = $derived(parseBlogContent(content));
</script>

{#snippet renderTokens(tokens: InlineToken[])}
	{#each tokens as token, idx (idx)}
		{#if token.type === 'bold'}
			<strong class="font-semibold text-neutral-950 dark:text-white">{token.text}</strong>
		{:else if token.type === 'italic'}
			<em class="italic">{token.text}</em>
		{:else if token.type === 'link'}
			<a
				href={token.href}
				target={token.external ? '_blank' : undefined}
				rel={token.external ? 'noopener noreferrer' : undefined}
				class="font-semibold text-emerald-700 underline decoration-emerald-500/50 underline-offset-4 transition hover:text-emerald-900 dark:text-emerald-400 dark:hover:text-emerald-300"
			>
				{token.text}
			</a>
		{:else}
			{token.text}
		{/if}
	{/each}
{/snippet}

<div class="space-y-5 text-[15.5px] leading-relaxed text-neutral-700 sm:text-base sm:leading-8 dark:text-neutral-300">
	{#each blocks as block, idx (idx)}
		{#if block.type === 'h2'}
			<h2
				id={block.id}
				class="scroll-mt-28 pt-4 text-xl font-bold tracking-tight text-neutral-950 sm:text-2xl dark:text-white"
			>
				{block.text}
			</h2>
		{:else if block.type === 'h3'}
			<h3
				id={block.id}
				class="scroll-mt-28 pt-2 text-lg font-bold tracking-tight text-neutral-950 sm:text-xl dark:text-white"
			>
				{block.text}
			</h3>
		{:else if block.type === 'p'}
			<p>{@render renderTokens(block.tokens)}</p>
		{:else if block.type === 'ul'}
			<ul class="list-disc space-y-2 pl-6 marker:text-neutral-400 dark:marker:text-neutral-500">
				{#each block.items as itemTokens, itemIdx (itemIdx)}
					<li>{@render renderTokens(itemTokens)}</li>
				{/each}
			</ul>
		{:else if block.type === 'ol'}
			<ol class="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-neutral-500 dark:marker:text-neutral-400">
				{#each block.items as itemTokens, itemIdx (itemIdx)}
					<li>{@render renderTokens(itemTokens)}</li>
				{/each}
			</ol>
		{:else if block.type === 'quote'}
			<blockquote
				class="rounded-r-2xl border-l-4 border-neutral-950 bg-surface px-5 py-4 text-neutral-800 italic dark:border-white dark:bg-white/[0.04] dark:text-neutral-200"
			>
				{@render renderTokens(block.tokens)}
			</blockquote>
		{:else if block.type === 'hr'}
			<hr class="my-6 border-neutral-200 dark:border-white/15" />
		{/if}
	{/each}
</div>
