<script lang="ts">
	import CatalogItemForm from '#lib/components/admin/CatalogItemForm.svelte';
	import ImageUploader from '#lib/components/admin/ImageUploader.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import { ALLOWED_CATEGORY_ACCENTS } from '#lib/schemas/catalog';
	import type {
		BranchItemStock,
		PortfolioMediaItem,
		RentalCategory,
		RentalItem
	} from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { formatRupiah, type BranchStockSnapshot } from '#lib/utils/catalog';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let items = $state<RentalItem[]>([]);
	let categories = $state<RentalCategory[]>([]);
	let branchStocksByItem = $state<Record<string, Record<string, BranchStockSnapshot>>>({});
	let selectedBranchId = $state<string>('');
	let search = $state('');
	let categoryFilter = $state<string>('all');
	let statusFilter = $state<'all' | 'published' | 'draft'>('all');

	let modalOpen = $state(false);
	let editingItem = $state<RentalItem | null>(null);
	let deletingItem = $state<RentalItem | null>(null);
	let busyId = $state<string | null>(null);

	// Modal Kelola Kategori (Owner)
	const CATEGORY_ICON_OPTIONS = [
		{ value: 'projector', label: 'Proyektor / Visual' },
		{ value: 'audio', label: 'Audio / Sound' },
		{ value: 'camera', label: 'Kamera / Dokumentasi' },
		{ value: 'gadget', label: 'Gadget / Laptop' },
		{ value: 'event', label: 'Event / Lighting' },
		{ value: 'music', label: 'Alat Musik' },
		{ value: 'vehicle', label: 'Kendaraan' },
		{ value: 'baby', label: 'Perlengkapan Bayi' },
		{ value: 'camping', label: 'Camping / Outdoor' },
		{ value: 'graduation', label: 'Wisuda / Toga' },
		{ value: 'box', label: 'Umum / Lainnya' }
	] as const;

	let categoryModalOpen = $state(false);
	let editingCategory = $state<RentalCategory | null>(null);
	let catName = $state('');
	let catSlug = $state('');
	let catDesc = $state('');
	let catIcon = $state('box');
	let catAccent = $state('slate');
	let catSortOrder = $state(0);
	let catPublished = $state(true);
	let savingCategory = $state(false);
	let categoryError = $state<string | null>(null);

	// Modal Edit Foto, Harga & Stok Khusus Cabang
	let stockModalItem = $state<RentalItem | null>(null);
	let editBranchPrice = $state(0);
	let editBranchStockQty = $state(1);
	let editBranchAvailable = $state(true);
	let editBranchImageKey = $state<string | null>(null);
	let editBranchImageUrl = $state<string | null>(null);
	let editBranchGallery = $state<PortfolioMediaItem[]>([]);
	let uploadingBranchGallery = $state(false);
	let savingBranchStock = $state(false);

	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	$effect(() => {
		items = data.items;
		categories = data.categories;
		branchStocksByItem = data.branchStocksByItem;
		if (!selectedBranchId) {
			selectedBranchId = data.assignedBranch?.id ?? data.branches[0]?.id ?? '';
		}
	});

	let activeBranch = $derived(
		data.branches.find((b) => b.id === selectedBranchId) ??
			data.assignedBranch ??
			data.branches[0] ??
			null
	);

	function getBranchStock(item: RentalItem): BranchStockSnapshot {
		const bId = activeBranch?.id;
		const existing = bId ? branchStocksByItem[item.id]?.[bId] : undefined;
		if (existing) return existing;
		return {
			pricePerDay: item.pricePerDay ?? 0,
			stockQty: item.stockQty,
			isAvailable: item.isPublished,
			imageKey: null,
			imageUrl: null,
			gallery: []
		};
	}

	function openBranchStockModal(item: RentalItem): void {
		const current = getBranchStock(item);
		stockModalItem = item;
		editBranchPrice = current.pricePerDay;
		editBranchStockQty = current.stockQty;
		editBranchAvailable = current.isAvailable;
		editBranchImageKey = current.imageKey ?? null;
		editBranchImageUrl = current.imageUrl ?? null;
		editBranchGallery = Array.isArray(current.gallery) ? current.gallery.map((g) => ({ ...g })) : [];
	}

	async function handleBranchGalleryUpload(event: Event): Promise<void> {
		const inputEl = event.currentTarget as HTMLInputElement;
		const files = inputEl.files;
		if (!files || files.length === 0 || !stockModalItem) return;

		uploadingBranchGallery = true;
		try {
			const nextGallery = [...editBranchGallery];
			for (const file of Array.from(files)) {
				if (nextGallery.length >= 12) break;
				const formData = new FormData();
				formData.append('file', file);
				formData.append('folder', 'catalog');
				const res = await fetch('/api/media/upload', {
					method: 'POST',
					body: formData
				});
				const payload = (await res.json()) as ApiResponse<{ key: string; url: string }>;
				if (!res.ok || !payload.success || !payload.data) {
					showToast(payload.message || 'Gagal mengunggah foto galeri cabang.', 'error');
					continue;
				}
				nextGallery.push({
					imageKey: payload.data.key,
					imageUrl: payload.data.url,
					alt: `${stockModalItem.name} (${activeBranch?.name ?? 'Cabang'})`
				});
			}
			editBranchGallery = nextGallery;
		} catch {
			showToast('Gangguan jaringan saat mengunggah foto galeri cabang.', 'error');
		} finally {
			uploadingBranchGallery = false;
			inputEl.value = '';
		}
	}

	async function handleSaveBranchStock(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (!stockModalItem || !activeBranch) return;
		savingBranchStock = true;
		try {
			const response = await fetch(`/api/catalog/${stockModalItem.id}/branch-stock`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					branchId: activeBranch.id,
					pricePerDay: Math.max(0, Math.trunc(Number(editBranchPrice) || 0)),
					stockQty: Math.max(0, Math.trunc(Number(editBranchStockQty) || 0)),
					isAvailable: editBranchAvailable,
					imageKey: editBranchImageKey,
					imageUrl: editBranchImageUrl,
					gallery: editBranchGallery
				})
			});
			const result = (await response.json()) as ApiResponse<BranchItemStock>;
			if (!response.ok || !result.success || !result.data) {
				showToast(result.message || 'Gagal memperbarui foto, harga & stok cabang.', 'error');
				return;
			}
			const updated = result.data;
			const prevForItem = branchStocksByItem[stockModalItem.id] ?? {};
			branchStocksByItem = {
				...branchStocksByItem,
				[stockModalItem.id]: {
					...prevForItem,
					[activeBranch.id]: {
						pricePerDay: updated.pricePerDay,
						stockQty: updated.stockQty,
						isAvailable: updated.isAvailable,
						imageKey: updated.imageKey ?? null,
						imageUrl: updated.imageUrl ?? null,
						gallery: Array.isArray(updated.gallery) ? updated.gallery : []
					}
				}
			};
			showToast(
				result.message || `Foto, harga & stok khusus ${activeBranch.name} berhasil disimpan.`
			);
			stockModalItem = null;
		} catch {
			showToast('Gangguan jaringan saat menyimpan data cabang.', 'error');
		} finally {
			savingBranchStock = false;
		}
	}

	let categoryNameById = $derived(
		new Map<string, string>(categories.map((cat) => [cat.id, cat.name]))
	);

	function resetCategoryForm(): void {
		editingCategory = null;
		catName = '';
		catSlug = '';
		catDesc = '';
		catIcon = 'box';
		catAccent = 'slate';
		catSortOrder = categories.length + 1;
		catPublished = true;
		categoryError = null;
	}

	function startEditCategory(cat: RentalCategory): void {
		editingCategory = cat;
		catName = cat.name;
		catSlug = cat.slug;
		catDesc = cat.description;
		catIcon = cat.icon;
		catAccent = cat.accent;
		catSortOrder = cat.sortOrder;
		catPublished = cat.isPublished;
		categoryError = null;
	}

	async function handleSaveCategory(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		savingCategory = true;
		categoryError = null;
		try {
			const isEdit = Boolean(editingCategory);
			const endpoint =
				isEdit && editingCategory ? `/api/categories/${editingCategory.id}` : '/api/categories';
			const response = await fetch(endpoint, {
				method: isEdit ? 'PATCH' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: catName.trim(),
					slug: catSlug.trim() || undefined,
					description: catDesc.trim(),
					icon: catIcon,
					accent: catAccent,
					sortOrder: Math.max(0, Math.trunc(Number(catSortOrder) || 0)),
					isPublished: catPublished
				})
			});
			const result = (await response.json()) as ApiResponse<RentalCategory>;
			if (!response.ok || !result.success || !result.data) {
				categoryError = result.message || 'Gagal menyimpan kategori.';
				return;
			}
			const saved = result.data;
			if (isEdit) {
				categories = categories.map((c) => (c.id === saved.id ? saved : c));
			} else {
				categories = [...categories, saved];
			}
			resetCategoryForm();
			showToast(result.message || 'Kategori berhasil disimpan.');
		} catch {
			categoryError = 'Gangguan jaringan saat menyimpan kategori.';
		} finally {
			savingCategory = false;
		}
	}

	async function handleDeleteCategory(cat: RentalCategory): Promise<void> {
		savingCategory = true;
		categoryError = null;
		try {
			const response = await fetch(`/api/categories/${cat.id}`, { method: 'DELETE' });
			const result = (await response.json()) as ApiResponse<{ id: string }>;
			if (!response.ok || !result.success) {
				categoryError = result.message || 'Kategori gagal dihapus.';
				return;
			}
			categories = categories.filter((c) => c.id !== cat.id);
			if (editingCategory?.id === cat.id) resetCategoryForm();
			if (categoryFilter === cat.id) categoryFilter = 'all';
			showToast(result.message || 'Kategori berhasil dihapus.');
		} catch {
			categoryError = 'Gangguan jaringan saat menghapus kategori.';
		} finally {
			savingCategory = false;
		}
	}

	let filteredItems = $derived.by(() => {
		const q = search.trim().toLowerCase();
		return items.filter((item) => {
			if (categoryFilter !== 'all' && item.categoryId !== categoryFilter) return false;
			if (statusFilter === 'published' && !item.isPublished) return false;
			if (statusFilter === 'draft' && item.isPublished) return false;
			if (!q) return true;
			return (
				item.name.toLowerCase().includes(q) ||
				item.slug.toLowerCase().includes(q) ||
				item.shortDescription.toLowerCase().includes(q)
			);
		});
	});

	function showToast(message: string, variant: 'success' | 'error' | 'info' = 'success'): void {
		toastVariant = variant;
		toastMessage = message;
	}

	function openCreate(): void {
		editingItem = null;
		modalOpen = true;
	}

	function openEdit(item: RentalItem): void {
		editingItem = item;
		modalOpen = true;
	}

	function handleSaved(saved: RentalItem, isNew: boolean): void {
		if (isNew) {
			items = [saved, ...items];
			showToast('Barang katalog baru berhasil ditambahkan.');
		} else {
			items = items.map((row) => (row.id === saved.id ? saved : row));
			showToast('Perubahan barang katalog berhasil disimpan.');
		}
		modalOpen = false;
		editingItem = null;
	}

	async function togglePublish(item: RentalItem): Promise<void> {
		busyId = item.id;
		try {
			const response = await fetch(`/api/catalog/${item.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ isPublished: !item.isPublished })
			});
			const result = (await response.json()) as ApiResponse<RentalItem>;
			if (!response.ok || !result.success || !result.data) {
				showToast(result.message || 'Gagal memperbarui status barang.', 'error');
				return;
			}
			const updated = result.data;
			items = items.map((row) => (row.id === updated.id ? updated : row));
			showToast(
				updated.isPublished ? 'Barang diterbitkan ke katalog.' : 'Barang dipindah ke draft.'
			);
		} catch {
			showToast('Gangguan jaringan saat mengubah status barang.', 'error');
		} finally {
			busyId = null;
		}
	}

	async function confirmDelete(): Promise<void> {
		if (!deletingItem) return;
		const target = deletingItem;
		busyId = target.id;
		try {
			const response = await fetch(`/api/catalog/${target.id}`, {
				method: 'DELETE'
			});
			const result = (await response.json()) as ApiResponse<{ id: string }>;
			if (!response.ok || !result.success) {
				showToast(result.message || 'Gagal menghapus barang.', 'error');
				return;
			}
			items = items.filter((row) => row.id !== target.id);
			deletingItem = null;
			showToast('Barang katalog berhasil dihapus.');
		} catch {
			showToast('Gangguan jaringan saat menghapus barang.', 'error');
		} finally {
			busyId = null;
		}
	}
</script>

<svelte:head>
	<title>Katalog Barang Sewa — Admin {data.companyName}</title>
</svelte:head>

<div class="space-y-6">
	<header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
			>
				{data.isSuperAdmin
					? 'Inventaris & Tarif Multi-Cabang'
					: `Tarif & Stok ${data.assignedBranch?.name ?? 'Cabang'}`}
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				{data.isSuperAdmin
					? `Katalog & Harga Cabang (${items.length})`
					: `Harga & Stok ${data.assignedBranch?.name ?? ''}`}
			</h1>
			<p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
				{#if data.isSuperAdmin}
					Atur katalog master, kategori, serta foto unit, harga &amp; stok terpisah untuk setiap
					cabang aktif.
				{:else}
					Sesuaikan foto unit, harga sewa harian, jumlah stok, dan ketersediaan barang khusus
					{data.assignedBranch?.name ?? 'cabang Anda'}.
				{/if}
			</p>
		</div>

		{#if data.isSuperAdmin}
			<div class="flex flex-wrap gap-2">
				<button
					type="button"
					onclick={() => {
						resetCategoryForm();
						categoryModalOpen = true;
					}}
					class="inline-flex items-center justify-center rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-black dark:text-white dark:hover:border-white dark:hover:bg-white/10"
				>
					Kelola Kategori ({categories.length})
				</button>
				<button
					type="button"
					onclick={openCreate}
					class="inline-flex items-center justify-center rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					+ Tambah Barang Master
				</button>
			</div>
		{/if}
	</header>

	<!-- Pemilih Cabang untuk Harga & Stok -->
	{#if data.branches.length > 0}
		<div
			class="flex flex-col justify-between gap-3 rounded-[2rem] border border-emerald-200 bg-emerald-50 p-5 sm:flex-row sm:items-center dark:border-emerald-400/30 dark:bg-emerald-400/10"
		>
			<div>
				<p class="text-xs font-bold tracking-wider text-emerald-800 uppercase dark:text-emerald-300">
					📍 Menampilkan Foto, Harga &amp; Stok: {activeBranch?.name ?? '-'}
				</p>
				<p class="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
					Klik tombol <strong class="text-neutral-950 dark:text-white">Atur Cabang</strong> pada tiap barang untuk
					mengubah foto unit, tarif, dan stok khusus cabang ini tanpa mengubah cabang lain.
				</p>
			</div>

			{#if data.isSuperAdmin}
				<div class="flex flex-wrap gap-1.5">
					{#each data.branches as br (br.id)}
						<button
							type="button"
							onclick={() => (selectedBranchId = br.id)}
							class="rounded-full px-4 py-1.5 text-xs font-bold transition {activeBranch?.id ===
							br.id
								? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
								: 'border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black/60 dark:text-neutral-200 dark:hover:border-white dark:hover:text-white'}"
						>
							{br.name} ({br.code})
						</button>
					{/each}
				</div>
			{:else if activeBranch}
				<span
					class="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white dark:bg-emerald-400 dark:text-black"
				>
					{activeBranch.name} ({activeBranch.code})
				</span>
			{/if}
		</div>
	{/if}

	<div
		class="flex flex-col gap-3 rounded-[2rem] border border-neutral-200/90 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<div class="flex flex-1 flex-col gap-2.5 sm:flex-row">
			<input
				type="search"
				bind:value={search}
				placeholder="Cari nama barang atau slug..."
				class="w-full rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none sm:max-w-xs dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
			/>

			<select
				bind:value={categoryFilter}
				class="rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-xs font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
			>
				<option value="all" class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
					Semua Kategori ({categories.length})
				</option>
				{#each categories as cat (cat.id)}
					<option value={cat.id} class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white">
						{cat.name}{cat.isPublished ? '' : ' (Draft)'}
					</option>
				{/each}
			</select>
		</div>

		<div class="flex items-center gap-1.5">
			{#each [
				{ id: 'all', label: 'Semua' },
				{ id: 'published', label: 'Terbit' },
				{ id: 'draft', label: 'Draft' }
			] as tab (tab.id)}
				<button
					type="button"
					onclick={() => (statusFilter = tab.id as 'all' | 'published' | 'draft')}
					class="rounded-full px-4 py-1.5 text-xs font-bold transition {statusFilter === tab.id
						? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
						: 'border border-neutral-200 bg-surface text-neutral-600 hover:border-neutral-400 hover:text-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-300 dark:hover:border-white/40 dark:hover:text-white'}"
				>
					{tab.label}
				</button>
			{/each}
		</div>
	</div>

	<p class="text-xs text-neutral-500 dark:text-neutral-400">
		Menampilkan <strong class="text-neutral-950 dark:text-white">{filteredItems.length}</strong> barang
	</p>

	{#if filteredItems.length > 0}
		<div
			class="overflow-hidden rounded-[2rem] border border-neutral-200/90 bg-white shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div class="overflow-x-auto">
				<table class="w-full text-left text-sm">
					<thead
						class="border-b border-neutral-200/80 bg-surface text-xs text-neutral-600 dark:border-white/10 dark:bg-black/60 dark:text-neutral-400"
					>
						<tr>
							<th class="px-5 py-3.5 font-semibold">Barang</th>
							<th class="px-4 py-3.5 font-semibold">Kategori</th>
							<th class="px-4 py-3.5 font-semibold">
								Tarif &amp; Stok ({activeBranch?.code ?? 'Cabang'})
							</th>
							<th class="px-4 py-3.5 font-semibold">Status</th>
							<th class="px-5 py-3.5 text-right font-semibold">Aksi</th>
						</tr>
					</thead>
					<tbody class="divide-y divide-neutral-200/80 dark:divide-white/10">
						{#each filteredItems as item (item.id)}
							{@const bStock = getBranchStock(item)}
							{@const displayImageUrl = bStock.imageUrl || item.imageUrl}
							{@const hasCustomBranchPhoto = Boolean(bStock.imageUrl)}
							<tr class="transition hover:bg-surface/80 dark:hover:bg-white/[0.03]">
								<td class="px-5 py-3.5">
									<div class="flex items-center gap-3">
										{#if displayImageUrl}
											<img
												src={displayImageUrl}
												alt={item.name}
												class="h-10 w-12 shrink-0 rounded-xl border border-neutral-200/80 object-cover dark:border-white/10"
											/>
										{:else}
											<div
												class="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-surface text-xs font-bold text-neutral-500 dark:border-white/10 dark:bg-black"
											>
												UNIT
											</div>
										{/if}
										<div class="min-w-0">
											<div class="flex flex-wrap items-center gap-1.5">
												<p class="truncate font-bold text-neutral-950 dark:text-white">
													{item.name}
												</p>
												{#if hasCustomBranchPhoto}
													<span
														class="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
													>
														Foto {activeBranch?.code ?? 'Cabang'}
													</span>
												{/if}
												{#if item.isFeatured}
													<span
														class="rounded-full bg-neutral-950 px-2 py-0.5 text-xs font-semibold text-white dark:bg-white dark:text-black"
													>
														Populer
													</span>
												{/if}
											</div>
											<a
												href={`/katalog/${item.slug}`}
												target="_blank"
												rel="noopener noreferrer"
												class="truncate font-mono text-xs text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
											>
												/katalog/{item.slug} ↗
											</a>
										</div>
									</div>
								</td>
								<td class="px-4 py-3.5 text-xs text-neutral-600 dark:text-neutral-300">
									{categoryNameById.get(item.categoryId) ?? '-'}
								</td>
								<td class="px-4 py-3.5 text-xs">
									<p class="font-semibold text-neutral-950 dark:text-white">
										{formatRupiah(bStock.pricePerDay)}
										<span class="font-normal text-neutral-500 dark:text-neutral-400">
											/ {item.unitLabel}
										</span>
									</p>
									<p
										class="mt-0.5 text-xs font-semibold {bStock.isAvailable && bStock.stockQty > 0
											? 'text-emerald-700 dark:text-emerald-400'
											: 'text-red-600 dark:text-red-400'}"
									>
										{bStock.isAvailable && bStock.stockQty > 0
											? `Stok: ${bStock.stockQty} unit`
											: 'Tidak tersedia / Habis'}
									</p>
								</td>
								<td class="px-4 py-3.5">
									{#if data.isSuperAdmin}
										<button
											type="button"
											disabled={busyId === item.id}
											onclick={() => togglePublish(item)}
											class="rounded-full px-3 py-1 text-xs font-bold transition {item.isPublished
												? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300 dark:hover:bg-emerald-400/25'
												: 'border border-neutral-200 bg-surface text-neutral-600 hover:bg-neutral-200/70 dark:border-white/15 dark:bg-white/10 dark:text-neutral-300 dark:hover:bg-white/20'}"
										>
											{item.isPublished ? 'Terbit' : 'Draft'}
										</button>
									{:else}
										<span
											class="rounded-full px-3 py-1 text-xs font-bold {bStock.isAvailable &&
											bStock.stockQty > 0
												? 'border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300'
												: 'border border-red-200 bg-red-50 text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300'}"
										>
											{bStock.isAvailable && bStock.stockQty > 0 ? 'Tersedia' : 'Nonaktif'}
										</span>
									{/if}
								</td>
								<td class="px-5 py-3.5 text-right">
									<div class="inline-flex items-center gap-1.5">
										<button
											type="button"
											onclick={() => openBranchStockModal(item)}
											class="rounded-full bg-neutral-950 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
										>
											Atur Cabang
										</button>
										{#if data.isSuperAdmin}
											<button
												type="button"
												onclick={() => openEdit(item)}
												class="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
											>
												Master
											</button>
											<button
												type="button"
												onclick={() => (deletingItem = item)}
												class="rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
											>
												Hapus
											</button>
										{/if}
									</div>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{:else}
		<div
			class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-14 text-center shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<p class="text-sm text-neutral-500 dark:text-neutral-400">
				Tidak ada barang katalog yang sesuai filter.
			</p>
		</div>
	{/if}
</div>

<Modal
	open={modalOpen}
	title={editingItem ? 'Edit Barang Master (Semua Cabang)' : 'Tambah Barang Master'}
	subtitle="Data Master dipakai sebagai bawaan semua cabang. Untuk foto/harga/stok khusus 1 cabang, gunakan tombol Atur Cabang."
	onClose={() => {
		modalOpen = false;
		editingItem = null;
	}}
>
	{#if editingItem}
		<div
			class="mb-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200"
		>
			<strong>Catatan Master:</strong> Foto, deskripsi &amp; spesifikasi di sini adalah data bawaan untuk
			<strong>semua cabang</strong>. Jika ingin upload foto khusus Cabang Bogor saja atau Depok saja, tutup
			modal ini lalu klik tombol <strong>Atur Cabang</strong>.
		</div>
	{/if}
	<CatalogItemForm
		item={editingItem}
		{categories}
		onSaved={handleSaved}
		onCancel={() => {
			modalOpen = false;
			editingItem = null;
		}}
	/>
</Modal>

<Modal
	open={categoryModalOpen}
	title="Kelola Kategori Katalog"
	subtitle="Tambah, edit, publikasikan, atau hapus kategori barang sewa dari database."
	onClose={() => (categoryModalOpen = false)}
>
	<div class="space-y-5">
		<form onsubmit={handleSaveCategory} class="space-y-3 rounded-2xl border border-neutral-200 bg-surface p-4 dark:border-white/15 dark:bg-black">
			<div class="flex items-center justify-between">
				<p class="text-xs font-bold text-neutral-950 dark:text-white">
					{editingCategory ? `Edit Kategori: ${editingCategory.name}` : 'Tambah Kategori Baru'}
				</p>
				{#if editingCategory}
					<button
						type="button"
						onclick={resetCategoryForm}
						class="text-xs font-bold text-neutral-500 underline hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
					>
						+ Buat Baru
					</button>
				{/if}
			</div>

			{#if categoryError}
				<div class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200">
					{categoryError}
				</div>
			{/if}

			<div class="grid gap-3 sm:grid-cols-2">
				<div>
					<label for="cm-name" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
						Nama Kategori *
					</label>
					<input
						id="cm-name"
						type="text"
						required
						minlength="2"
						bind:value={catName}
						placeholder="Proyektor & Visual"
						class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:focus:border-white"
					/>
				</div>
				<div>
					<label for="cm-slug" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
						Slug URL (opsional)
					</label>
					<input
						id="cm-slug"
						type="text"
						bind:value={catSlug}
						placeholder="otomatis-dari-nama"
						class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:focus:border-white"
					/>
				</div>
			</div>

			<div>
				<label for="cm-desc" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
					Deskripsi Singkat *
				</label>
				<input
					id="cm-desc"
					type="text"
					required
					minlength="3"
					bind:value={catDesc}
					placeholder="Ringkasan jenis barang dalam kategori ini..."
					class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:focus:border-white"
				/>
			</div>

			<div class="grid gap-3 sm:grid-cols-3">
				<div>
					<label for="cm-icon" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
						Ikon
					</label>
					<select
						id="cm-icon"
						bind:value={catIcon}
						class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:[color-scheme:dark]"
					>
						{#each CATEGORY_ICON_OPTIONS as opt (opt.value)}
							<option value={opt.value}>{opt.label}</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="cm-accent" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
						Warna Aksen
					</label>
					<select
						id="cm-accent"
						bind:value={catAccent}
						class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 capitalize dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:[color-scheme:dark]"
					>
						{#each ALLOWED_CATEGORY_ACCENTS as acc (acc)}
							<option value={acc}>{acc}</option>
						{/each}
					</select>
				</div>
				<div>
					<label for="cm-order" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
						Urutan
					</label>
					<input
						id="cm-order"
						type="number"
						min="0"
						max="9999"
						bind:value={catSortOrder}
						class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white"
					/>
				</div>
			</div>

			<div class="flex flex-wrap items-center justify-between gap-2 pt-1">
				<label class="flex cursor-pointer items-center gap-2 text-xs text-neutral-700 dark:text-neutral-200">
					<input type="checkbox" bind:checked={catPublished} class="h-4 w-4 accent-neutral-950 dark:accent-white" />
					<span>Publikasikan di Website</span>
				</label>
				<button
					type="submit"
					disabled={savingCategory}
					class="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{savingCategory ? 'Menyimpan...' : editingCategory ? 'Simpan Kategori' : '+ Tambah Kategori'}
				</button>
			</div>
		</form>

		<div class="max-h-72 space-y-2 overflow-y-auto pr-1">
			{#each categories as cat (cat.id)}
				<div class="flex items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white px-4 py-2.5 text-xs dark:border-white/15 dark:bg-[#121216]">
					<div class="min-w-0">
						<div class="flex items-center gap-2">
							<p class="truncate font-bold text-neutral-950 dark:text-white">{cat.name}</p>
							<span
								class="rounded-full px-2 py-0.5 text-[11px] font-bold {cat.isPublished
									? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
									: 'bg-neutral-100 text-neutral-500 dark:bg-white/10 dark:text-neutral-400'}"
							>
								{cat.isPublished ? 'Terbit' : 'Draft'}
							</span>
						</div>
						<p class="truncate font-mono text-[11px] text-neutral-500">/{cat.slug} · urutan {cat.sortOrder}</p>
					</div>
					<div class="flex shrink-0 items-center gap-1.5">
						<button
							type="button"
							onclick={() => startEditCategory(cat)}
							class="rounded-full border border-neutral-300 px-3 py-1 text-xs font-bold text-neutral-700 hover:border-neutral-950 dark:border-white/20 dark:text-neutral-200"
						>
							Edit
						</button>
						<button
							type="button"
							disabled={savingCategory}
							onclick={() => handleDeleteCategory(cat)}
							class="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300"
						>
							Hapus
						</button>
					</div>
				</div>
			{/each}
		</div>
	</div>
</Modal>

<Modal
	open={Boolean(deletingItem)}
	title="Hapus Barang Katalog?"
	maxWidthClass="max-w-md"
	onClose={() => (deletingItem = null)}
>
	{#if deletingItem}
		<p class="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
			Anda yakin ingin menghapus <strong class="text-neutral-950 dark:text-white">{deletingItem.name}</strong> dari
			katalog?
		</p>
		<div class="mt-6 flex justify-end gap-2.5">
			<button
				type="button"
				onclick={() => (deletingItem = null)}
				class="rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
			>
				Batal
			</button>
			<button
				type="button"
				disabled={busyId === deletingItem.id}
				onclick={confirmDelete}
				class="rounded-full bg-red-600 px-5 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 dark:bg-red-500 dark:hover:bg-red-600"
			>
				{busyId === deletingItem.id ? 'Menghapus...' : 'Ya, Hapus'}
			</button>
		</div>
	{/if}
</Modal>

<Modal
	open={Boolean(stockModalItem)}
	title={stockModalItem
		? `Atur Foto, Harga & Stok — ${activeBranch?.name ?? ''}`
		: 'Atur Foto, Harga & Stok Cabang'}
	subtitle={stockModalItem
		? `Khusus ${activeBranch?.name ?? 'cabang ini'} (tidak mengubah cabang lain) · Barang: ${stockModalItem.name}`
		: undefined}
	maxWidthClass="max-w-xl"
	onClose={() => (stockModalItem = null)}
>
	{#if stockModalItem && activeBranch}
		<form onsubmit={handleSaveBranchStock} class="space-y-4">
			<div class="grid gap-4 sm:grid-cols-2">
				<div>
					<label
						for="bs-price"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Tarif Sewa per {stockModalItem.unitLabel} ({activeBranch.code}) *
					</label>
					<input
						id="bs-price"
						type="number"
						min="0"
						step="5000"
						required
						bind:value={editBranchPrice}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
					/>
					<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
						Preview:
						<strong class="text-emerald-700 dark:text-emerald-300"
							>{formatRupiah(Number(editBranchPrice) || 0)}</strong
						> /
						{stockModalItem.unitLabel}
					</p>
				</div>

				<div>
					<label
						for="bs-stock"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Stok Tersedia di {activeBranch.name} *
					</label>
					<input
						id="bs-stock"
						type="number"
						min="0"
						max="10000"
						required
						bind:value={editBranchStockQty}
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
					/>
				</div>
			</div>

			<label
				class="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-neutral-200/80 bg-surface px-4 py-3 text-xs text-neutral-700 dark:border-white/10 dark:bg-black dark:text-neutral-200"
			>
				<input
					type="checkbox"
					bind:checked={editBranchAvailable}
					class="h-4 w-4 accent-neutral-950 dark:accent-white"
				/>
				<span>Barang tersedia untuk disewa di {activeBranch.name}</span>
			</label>

			<!-- Foto Utama Khusus Cabang -->
			<div
				class="space-y-2 rounded-2xl border border-neutral-200/80 bg-surface p-4 dark:border-white/10 dark:bg-black"
			>
				<ImageUploader
					folder="catalog"
					label={`Foto Utama Khusus ${activeBranch.name}`}
					hint="Opsional: jika diunggah, hanya tampil di cabang ini. Kosongkan untuk memakai foto Master."
					imageKey={editBranchImageKey}
					imageUrl={editBranchImageUrl}
					onChange={(val) => {
						editBranchImageKey = val.imageKey;
						editBranchImageUrl = val.imageUrl;
					}}
				/>
				{#if !editBranchImageUrl && stockModalItem.imageUrl}
					<p class="text-[11px] text-neutral-500 dark:text-neutral-400">
						Saat ini cabang ini memakai foto bawaan Master. Unggah foto baru di atas untuk
						menggantinya khusus di {activeBranch.name}.
					</p>
				{/if}
			</div>

			<!-- Galeri Foto Tambahan Khusus Cabang -->
			<div
				class="space-y-2.5 rounded-2xl border border-neutral-200/80 bg-surface p-4 dark:border-white/10 dark:bg-black"
			>
				<div class="flex flex-wrap items-center justify-between gap-2">
					<div>
						<p class="text-xs font-bold text-neutral-800 dark:text-neutral-200">
							Galeri Foto Tambahan Khusus {activeBranch.name} ({editBranchGallery.length}/12)
						</p>
						<p class="text-[11px] text-neutral-500 dark:text-neutral-400">
							Opsional: tampil sebagai galeri khusus unit di {activeBranch.name}.
						</p>
					</div>
					<label
						class="inline-flex cursor-pointer items-center rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-xs font-bold text-neutral-800 transition hover:border-neutral-950 dark:border-white/20 dark:bg-[#0c0c0f] dark:text-white dark:hover:border-white"
					>
						<span>{uploadingBranchGallery ? 'Mengunggah...' : '+ Tambah Foto'}</span>
						<input
							type="file"
							accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
							multiple
							disabled={uploadingBranchGallery || editBranchGallery.length >= 12}
							onchange={handleBranchGalleryUpload}
							class="sr-only"
						/>
					</label>
				</div>

				{#if editBranchGallery.length > 0}
					<div class="grid grid-cols-3 gap-2 sm:grid-cols-4">
						{#each editBranchGallery as media, idx (media.imageKey)}
							<div
								class="group relative overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-white/15 dark:bg-[#0c0c0f]"
							>
								<img
									src={media.imageUrl}
									alt={media.alt}
									class="aspect-16/10 w-full object-cover"
								/>
								<button
									type="button"
									onclick={() => {
										editBranchGallery = editBranchGallery.filter((_, i) => i !== idx);
									}}
									aria-label="Hapus foto galeri"
									class="absolute top-1 right-1 rounded-full bg-black/75 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-red-600"
								>
									✕
								</button>
							</div>
						{/each}
					</div>
				{/if}
			</div>

			<div class="flex justify-end gap-2 border-t border-neutral-200/80 pt-4 dark:border-white/10">
				<button
					type="button"
					onclick={() => (stockModalItem = null)}
					class="rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
				>
					Batal
				</button>
				<button
					type="submit"
					disabled={savingBranchStock || uploadingBranchGallery}
					class="rounded-full bg-neutral-950 px-5 py-2 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					{savingBranchStock ? 'Menyimpan...' : `Simpan Khusus ${activeBranch.code}`}
				</button>
			</div>
		</form>
	{/if}
</Modal>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
