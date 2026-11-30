<script lang="ts">
	import ImageUploader from '#lib/components/admin/ImageUploader.svelte';
	import { slugify } from '#lib/schemas/common';
	import type { Service } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';

	interface Props {
		service: Service | null;
		onSaved: (saved: Service, isNew: boolean) => void;
		onCancel: () => void;
	}

	let { service, onSaved, onCancel }: Props = $props();

	let title = $state('');
	let slug = $state('');
	let slugTouched = $state(false);
	let shortDescription = $state('');
	let description = $state('');
	let icon = $state('');
	let imageKey = $state<string | null>(null);
	let imageUrl = $state<string | null>(null);
	let isFeatured = $state(false);
	let isPublished = $state(true);
	let sortOrder = $state(0);

	let submitting = $state(false);
	let errorMessage = $state<string | null>(null);
	let fieldErrors = $state<Record<string, string[]>>({});

	$effect(() => {
		const current = service;
		title = current?.title ?? '';
		slug = current?.slug ?? '';
		slugTouched = Boolean(current);
		shortDescription = current?.shortDescription ?? '';
		description = current?.description ?? '';
		icon = current?.icon ?? '';
		imageKey = current?.imageKey ?? null;
		imageUrl = current?.imageUrl ?? null;
		isFeatured = current?.isFeatured ?? false;
		isPublished = current?.isPublished ?? true;
		sortOrder = current?.sortOrder ?? 0;
		errorMessage = null;
		fieldErrors = {};
	});

	function handleTitleInput(value: string): void {
		title = value;
		if (!slugTouched) {
			slug = slugify(value);
		}
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		submitting = true;
		errorMessage = null;
		fieldErrors = {};

		const payload = {
			title: title.trim(),
			slug: slug.trim() || undefined,
			shortDescription: shortDescription.trim(),
			description: description.trim(),
			icon: icon.trim() ? icon.trim() : null,
			imageKey,
			imageUrl,
			isFeatured,
			isPublished,
			sortOrder: Number.isFinite(Number(sortOrder))
				? Math.max(0, Math.trunc(Number(sortOrder)))
				: 0
		};

		try {
			const isEdit = Boolean(service);
			const endpoint = isEdit && service ? `/api/services/${service.id}` : '/api/services';
			const response = await fetch(endpoint, {
				method: isEdit ? 'PATCH' : 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			const result = (await response.json()) as ApiResponse<Service>;

			if (!response.ok || !result.success || !result.data) {
				errorMessage = result.message || 'Gagal menyimpan layanan.';
				fieldErrors = result.errors ?? {};
				return;
			}

			onSaved(result.data, !isEdit);
		} catch {
			errorMessage = 'Terjadi kesalahan jaringan saat menyimpan layanan.';
		} finally {
			submitting = false;
		}
	}
</script>

<form onsubmit={handleSubmit} class="space-y-5">
	{#if errorMessage}
		<div class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200">
			{errorMessage}
		</div>
	{/if}

	<div class="grid gap-4 sm:grid-cols-2">
		<div>
			<label for="svc-title" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Judul Layanan *
			</label>
			<input
				id="svc-title"
				type="text"
				required
				value={title}
				oninput={(e) => handleTitleInput(e.currentTarget.value)}
				placeholder="Paket Event & Sound System"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
			/>
			{#if fieldErrors.title?.[0]}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.title[0]}</p>
			{/if}
		</div>

		<div>
			<label for="svc-slug" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">Slug URL</label>
			<input
				id="svc-slug"
				type="text"
				value={slug}
				oninput={(e) => {
					slugTouched = true;
					slug = e.currentTarget.value;
				}}
				placeholder="paket-event-sound-system"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-xs text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
			/>
			{#if fieldErrors.slug?.[0]}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.slug[0]}</p>
			{/if}
		</div>
	</div>

	<div class="grid gap-4 sm:grid-cols-2">
		<div>
			<label for="svc-icon" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Label / Ikon Singkat
			</label>
			<input
				id="svc-icon"
				type="text"
				bind:value={icon}
				placeholder="Event / Audio / Multimedia"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
			/>
		</div>

		<div>
			<label for="svc-order" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Urutan Tampil
			</label>
			<input
				id="svc-order"
				type="number"
				min="0"
				max="9999"
				bind:value={sortOrder}
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>
	</div>

	<div>
		<label for="svc-short" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
			Deskripsi Singkat *
		</label>
		<textarea
			id="svc-short"
			rows="2"
			required
			bind:value={shortDescription}
			placeholder="Ringkasan padat 1-2 kalimat untuk kartu layanan..."
			class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
		></textarea>
		{#if fieldErrors.shortDescription?.[0]}
			<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.shortDescription[0]}</p>
		{/if}
	</div>

	<div>
		<label for="svc-desc" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
			Deskripsi Lengkap *
		</label>
		<textarea
			id="svc-desc"
			rows="5"
			required
			bind:value={description}
			placeholder="Jelaskan ruang lingkup, fasilitas, dan nilai utama layanan ini..."
			class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
		></textarea>
		{#if fieldErrors.description?.[0]}
			<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.description[0]}</p>
		{/if}
	</div>

	<ImageUploader
		label="Gambar Layanan (Cloudflare R2)"
		folder="services"
		{imageKey}
		{imageUrl}
		onChange={(val) => {
			imageKey = val.imageKey;
			imageUrl = val.imageUrl;
		}}
	/>

	<div class="flex flex-wrap gap-6 rounded-2xl border border-neutral-200/80 bg-surface px-4 py-3.5 dark:border-white/10 dark:bg-black">
		<label class="flex cursor-pointer items-center gap-2.5 text-sm text-neutral-700 dark:text-neutral-200">
			<input type="checkbox" bind:checked={isPublished} class="h-4 w-4 accent-neutral-950 dark:accent-white" />
			<span>Publikasikan ke website</span>
		</label>
		<label class="flex cursor-pointer items-center gap-2.5 text-sm text-neutral-700 dark:text-neutral-200">
			<input type="checkbox" bind:checked={isFeatured} class="h-4 w-4 accent-neutral-950 dark:accent-white" />
			<span>Tampilkan sebagai layanan unggulan</span>
		</label>
	</div>

	<div class="flex items-center justify-end gap-3 border-t border-neutral-200/80 pt-5 dark:border-white/10">
		<button
			type="button"
			onclick={onCancel}
			class="rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-bold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
		>
			Batal
		</button>
		<button
			type="submit"
			disabled={submitting}
			class="rounded-full bg-neutral-950 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
		>
			{submitting ? 'Menyimpan...' : service ? 'Simpan Perubahan' : 'Tambah Layanan'}
		</button>
	</div>
</form>
