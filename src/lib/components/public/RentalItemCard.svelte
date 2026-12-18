<script lang="ts">
	import CategoryIcon from '#lib/components/public/CategoryIcon.svelte';
	import { rentalCart } from '#lib/stores/cart.svelte';
	import {
		formatRupiah,
		getCategoryTheme,
		resolveItemBranchPricing,
		type RentalItemWithCategory
	} from '#lib/utils/catalog';

	interface Props {
		item: RentalItemWithCategory;
	}

	let { item }: Props = $props();

	let theme = $derived(getCategoryTheme(item.category.accent));
	let primarySpec = $derived(item.specs[0] ?? null);
	let secondarySpec = $derived(item.specs[1] ?? null);
	let hasVariants = $derived(item.variants.length > 0);

	let branchPricing = $derived(resolveItemBranchPricing(item, rentalCart.branchId));
	let imgFailed = $state(false);

	$effect(() => {
		void branchPricing.imageUrl;
		imgFailed = false;
	});

	function handleQuickAdd(): void {
		if (!branchPricing.isAvailable || branchPricing.stockQty <= 0) return;
		rentalCart.addItem({
			itemId: item.id,
			slug: item.slug,
			name: item.name,
			categoryName: item.category.name,
			imageUrl: branchPricing.imageUrl,
			variant: null,
			pricePerDay: branchPricing.pricePerDay,
			unitLabel: item.unitLabel,
			minDurationDays: item.minDurationDays,
			quantity: 1,
			stockQty: branchPricing.stockQty,
			requiresDeposit: item.requiresDeposit,
			branchStocks: item.branchStocks
		});
	}
</script>

<div
	class="group flex h-full flex-col overflow-hidden rounded-[2rem] border border-neutral-200/90 bg-white shadow-sm shadow-neutral-950/[0.03] transition duration-300 hover:-translate-y-1 hover:border-neutral-300 hover:shadow-xl hover:shadow-neutral-950/[0.06] dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none dark:hover:border-white/40 dark:hover:bg-[#121216]"
>
	<div class="p-2.5 pb-0">
		<a
			href={`/katalog/${item.slug}`}
			class="relative block aspect-16/10 w-full overflow-hidden rounded-[1.5rem] bg-surface dark:bg-[#16161b]"
		>
			{#if branchPricing.imageUrl && !imgFailed}
				<img
					src={branchPricing.imageUrl}
					alt={item.name}
					loading="lazy"
					onerror={() => (imgFailed = true)}
					class="h-full w-full object-cover transition duration-500 group-hover:scale-105"
				/>
			{:else}
				<div
					class="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br {theme.surfaceBg} p-6 text-center dark:bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.08),_rgba(12,12,15,1))]"
				>
					<div
						class="flex h-14 w-14 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-900 shadow-xs transition duration-300 group-hover:scale-110 group-hover:bg-neutral-950 group-hover:text-white dark:border-white/15 dark:bg-white/10 dark:text-white dark:shadow-none dark:group-hover:bg-white dark:group-hover:text-black"
					>
						<CategoryIcon icon={item.category.icon} class="h-6 w-6" />
					</div>
					{#if primarySpec}
						<p class="mt-3.5 max-w-[85%] truncate text-xs font-medium text-neutral-500 dark:text-neutral-400">
							{primarySpec.value}
						</p>
					{/if}
				</div>
			{/if}

			<div class="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
				<span
					class="inline-flex max-w-[70%] items-center gap-1.5 truncate rounded-full border border-neutral-200/90 bg-white/90 px-3 py-1 text-xs font-medium text-neutral-900 backdrop-blur-md dark:border-white/15 dark:bg-black/80 dark:text-white"
				>
					<CategoryIcon icon={item.category.icon} class="h-3.5 w-3.5 shrink-0" />
					<span class="truncate">{item.category.name}</span>
				</span>

				{#if !branchPricing.isAvailable || branchPricing.stockQty <= 0}
					<span
						class="shrink-0 rounded-full border border-red-200 bg-red-50/95 px-2.5 py-1 text-xs font-semibold text-red-700 backdrop-blur-md dark:border-red-400/30 dark:bg-red-500/20 dark:text-red-200"
					>
						Habis
					</span>
				{:else if item.isFeatured}
					<span
						class="shrink-0 rounded-full bg-neutral-950 px-2.5 py-1 text-xs font-semibold text-white dark:bg-white dark:text-black"
					>
						Populer
					</span>
				{/if}
			</div>
		</a>
	</div>

	<div class="flex flex-1 flex-col p-5 pt-4 sm:p-6 sm:pt-5">
		<a
			href={`/katalog/${item.slug}`}
			class="line-clamp-2 text-base font-semibold tracking-tight text-neutral-950 transition hover:text-neutral-600 dark:text-white dark:hover:text-neutral-300"
		>
			{item.name}
		</a>

		<p class="mt-2 line-clamp-2 flex-1 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
			{item.shortDescription}
		</p>

		<div class="mt-4 flex flex-wrap gap-1.5">
			{#if hasVariants}
				<span
					class="rounded-full border border-neutral-200 bg-surface px-2.5 py-1 text-xs font-medium text-neutral-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-200"
				>
					{item.variants.length} pilihan varian
				</span>
			{:else if secondarySpec}
				<span
					class="max-w-full truncate rounded-full border border-neutral-200 bg-surface px-2.5 py-1 text-xs font-medium text-neutral-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-300"
				>
					{secondarySpec.label}: {secondarySpec.value}
				</span>
			{/if}

			{#if rentalCart.branchName}
				<span
					class="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300"
				>
					{rentalCart.branchName} · Stok {branchPricing.stockQty}
				</span>
			{/if}
		</div>

		<div
			class="mt-5 space-y-3 border-t border-neutral-200/80 pt-4 dark:border-white/10"
		>
			<div class="flex items-baseline justify-between gap-2">
				<p class="text-base font-bold text-neutral-950 dark:text-white">
					{formatRupiah(branchPricing.pricePerDay)}
				</p>
				<p class="text-xs text-neutral-500 dark:text-neutral-400">per {item.unitLabel}</p>
			</div>

			<div class="flex items-center gap-2">
				<a
					href={`/katalog/${item.slug}`}
					class="inline-flex shrink-0 items-center justify-center rounded-full border border-neutral-300 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
				>
					Detail
				</a>
				{#if !branchPricing.isAvailable || branchPricing.stockQty <= 0}
					<span
						class="inline-flex min-w-0 flex-1 items-center justify-center rounded-full bg-neutral-100 px-3 py-2 text-xs font-semibold whitespace-nowrap text-neutral-400 dark:bg-white/10 dark:text-neutral-500"
					>
						Kosong
					</span>
				{:else if hasVariants}
					<a
						href={`/katalog/${item.slug}`}
						class="inline-flex min-w-0 flex-1 items-center justify-center rounded-full bg-neutral-950 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Pilih Varian
					</a>
				{:else}
					<button
						type="button"
						onclick={handleQuickAdd}
						class="inline-flex min-w-0 flex-1 items-center justify-center rounded-full bg-neutral-950 px-3.5 py-2 text-xs font-semibold whitespace-nowrap text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						+ Keranjang
					</button>
				{/if}
			</div>
		</div>
	</div>
</div>
