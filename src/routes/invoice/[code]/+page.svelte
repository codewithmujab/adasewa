<script lang="ts">
	import InvoiceSheet from '#lib/components/invoice/InvoiceSheet.svelte';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
</script>

<svelte:head>
	<title>Invoice {data.order.orderCode} — {data.settings.companyName}</title>
</svelte:head>

<div
	class="min-h-screen bg-surface py-8 text-neutral-950 dark:bg-black dark:text-white print:min-h-0 print:bg-white print:py-0 print:text-neutral-950"
>
	<!-- Toolbar Aksi (Hanya tampil di layar, hilang saat dicetak) -->
	<div class="mx-auto mb-6 flex max-w-[210mm] items-center justify-between gap-3 px-4 print:hidden">
		<a
			href={data.backHref}
			class="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-800 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
		>
			← Kembali
		</a>

		<div class="flex items-center gap-2.5">
			<span class="hidden text-xs font-medium text-neutral-500 sm:inline dark:text-neutral-400">
				Format 1 Lembar A4
			</span>
			<ThemeToggle variant="icon" />
			<button
				type="button"
				onclick={() => window.print()}
				class="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				Cetak / Simpan PDF
			</button>
		</div>
	</div>

	<!-- Lembar Invoice A4 (Tetap putih bersih untuk cetak) -->
	<div
		class="force-light mx-auto max-w-[210mm] rounded-[2rem] border border-neutral-200 bg-white p-8 text-neutral-950 shadow-xl shadow-neutral-950/[0.06] sm:p-10 dark:border-white/15 dark:shadow-2xl dark:shadow-black/70 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none"
	>
		<InvoiceSheet settings={data.settings} order={data.order} items={data.items} />
	</div>
</div>
