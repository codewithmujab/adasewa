<script lang="ts">
	import { themeStore } from '#lib/stores/theme.svelte';

	interface Props {
		variant?: 'icon' | 'pill' | 'full';
		class?: string;
	}

	let { variant = 'icon', class: className = '' }: Props = $props();
</script>

{#if variant === 'full'}
	<button
		type="button"
		onclick={() => themeStore.toggle()}
		aria-label={themeStore.isDark ? 'Ganti ke tampilan terang' : 'Ganti ke tampilan gelap'}
		aria-pressed={themeStore.isDark}
		class="flex w-full items-center justify-between rounded-full border border-neutral-200 bg-white px-4 py-2 text-sm font-semibold text-neutral-800 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-200 dark:hover:border-white dark:hover:text-white {className}"
	>
		<span class="flex items-center gap-2">
			<!-- Moon icon shown in light mode -->
			<svg
				class="h-4 w-4 dark:hidden"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.8"
				aria-hidden="true"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"
				/>
			</svg>
			<!-- Sun icon shown in dark mode -->
			<svg
				class="hidden h-4 w-4 dark:block"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.8"
				aria-hidden="true"
			>
				<circle cx="12" cy="12" r="4" />
				<path
					stroke-linecap="round"
					d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
				/>
			</svg>
			<span class="dark:hidden">Mode Gelap</span>
			<span class="hidden dark:inline">Mode Terang</span>
		</span>
		<span
			class="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs font-medium text-neutral-600 dark:bg-white/10 dark:text-neutral-300"
		>
			<span class="dark:hidden">Light</span>
			<span class="hidden dark:inline">Dark</span>
		</span>
	</button>
{:else if variant === 'pill'}
	<button
		type="button"
		onclick={() => themeStore.toggle()}
		aria-label={themeStore.isDark ? 'Ganti ke tampilan terang' : 'Ganti ke tampilan gelap'}
		aria-pressed={themeStore.isDark}
		class="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-white/[0.07] dark:text-white dark:hover:border-white/45 dark:hover:bg-white/15 {className}"
	>
		<svg
			class="h-4 w-4 dark:hidden"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			aria-hidden="true"
		>
			<path
				stroke-linecap="round"
				stroke-linejoin="round"
				d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"
			/>
		</svg>
		<svg
			class="hidden h-4 w-4 dark:block"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="4" />
			<path
				stroke-linecap="round"
				d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
			/>
		</svg>
		<span class="dark:hidden">Gelap</span>
		<span class="hidden dark:inline">Terang</span>
	</button>
{:else}
	<button
		type="button"
		onclick={() => themeStore.toggle()}
		aria-label={themeStore.isDark ? 'Ganti ke tampilan terang' : 'Ganti ke tampilan gelap'}
		title={themeStore.isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
		aria-pressed={themeStore.isDark}
		class="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-white/[0.07] dark:text-neutral-200 dark:hover:border-white/45 dark:hover:bg-white/15 dark:hover:text-white {className}"
	>
		<!-- Moon icon (click to enter Dark Mode) -->
		<svg
			class="h-4 w-4 dark:hidden"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			aria-hidden="true"
		>
			<path
				stroke-linecap="round"
				stroke-linejoin="round"
				d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z"
			/>
		</svg>
		<!-- Sun icon (click to enter Light Mode) -->
		<svg
			class="hidden h-4 w-4 dark:block"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			aria-hidden="true"
		>
			<circle cx="12" cy="12" r="4" />
			<path
				stroke-linecap="round"
				d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
			/>
		</svg>
	</button>
{/if}
