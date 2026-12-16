<script lang="ts">
	import { page } from '$app/state';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';

	let status = $derived(page.status);
	let message = $derived(
		page.error?.message ??
			(status === 404
				? 'Halaman yang Anda cari tidak ditemukan atau telah dipindahkan.'
				: 'Terjadi kendala saat memuat halaman ini.')
	);
</script>

<svelte:head>
	<title>Error {status} — ADASEWA</title>
</svelte:head>

<main
	class="relative flex min-h-screen flex-col items-center justify-center bg-surface px-6 py-24 text-center text-neutral-950 dark:bg-black dark:text-white"
>
	<div class="fixed top-5 right-5 z-20">
		<ThemeToggle variant="pill" />
	</div>

	<div
		class="w-full max-w-lg rounded-[2.5rem] border border-neutral-200 bg-white p-10 shadow-sm sm:p-12 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<span
			class="rounded-full border border-neutral-200 bg-surface px-4 py-1 text-xs font-semibold tracking-wide text-neutral-700 uppercase dark:border-white/20 dark:bg-white/10 dark:text-neutral-200"
		>
			Error {status}
		</span>
		<h1 class="mt-5 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
			{status === 404 ? 'Halaman tidak ditemukan.' : 'Terjadi kesalahan.'}
		</h1>
		<p class="mt-4 text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-400">
			{message}
		</p>
		<div class="mt-8 flex flex-wrap items-center justify-center gap-3">
			<a
				href="/"
				class="inline-flex items-center justify-center rounded-full bg-neutral-950 px-7 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				Kembali ke Beranda
			</a>
			<a
				href="/katalog"
				class="inline-flex items-center justify-center rounded-full border border-neutral-300 bg-white px-7 py-3 text-sm font-semibold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-black dark:text-white dark:hover:border-white dark:hover:bg-white/10"
			>
				Lihat Katalog
			</a>
		</div>
	</div>
</main>
