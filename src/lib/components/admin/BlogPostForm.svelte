<script lang="ts">
	import ImageUploader from '#lib/components/admin/ImageUploader.svelte';
	import BlogContentRenderer from '#lib/components/public/BlogContentRenderer.svelte';
	import { BLOG_CATEGORY_SUGGESTIONS, slugify } from '#lib/schemas/blog';
	import type { BlogPost } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { estimateReadingTimeMinutes } from '#lib/utils/blog';

	interface Props {
		post: BlogPost | null;
		defaultAuthorName?: string;
		companyName?: string;
		onSaved: (saved: BlogPost, isNew: boolean) => void;
		onCancel: () => void;
	}

	let {
		post,
		defaultAuthorName = 'Tim ADASEWA',
		companyName = 'ADASEWA',
		onSaved,
		onCancel
	}: Props = $props();

	let title = $state('');
	let slug = $state('');
	let slugTouched = $state(false);
	let category = $state('Tips & Panduan');
	let tagsText = $state('');
	let authorName = $state('Tim ADASEWA');
	let excerpt = $state('');
	let content = $state('');
	let coverImageKey = $state<string | null>(null);
	let coverImageUrl = $state<string | null>(null);
	let coverImageAlt = $state('');
	let metaTitle = $state('');
	let metaDescription = $state('');
	let focusKeyword = $state('');
	let isFeatured = $state(false);
	let isPublished = $state(true);
	let publishedAt = $state('');

	let editorTab = $state<'write' | 'preview'>('write');
	let contentTextareaEl = $state<HTMLTextAreaElement | null>(null);

	let submitting = $state(false);
	let errorMessage = $state<string | null>(null);
	let fieldErrors = $state<Record<string, string[]>>({});

	function formatDateInput(value: Date | string | null | undefined): string {
		if (!value) return '';
		const d = new Date(value);
		if (Number.isNaN(d.getTime())) return '';
		return d.toISOString().slice(0, 10);
	}

	$effect(() => {
		const current = post;
		title = current?.title ?? '';
		slug = current?.slug ?? '';
		slugTouched = Boolean(current);
		category = current?.category ?? 'Tips & Panduan';
		tagsText = current?.tags?.join(', ') ?? '';
		authorName = current?.authorName ?? defaultAuthorName;
		excerpt = current?.excerpt ?? '';
		content = current?.content ?? '';
		coverImageKey = current?.coverImageKey ?? null;
		coverImageUrl = current?.coverImageUrl ?? null;
		coverImageAlt = current?.coverImageAlt ?? '';
		metaTitle = current?.metaTitle ?? '';
		metaDescription = current?.metaDescription ?? '';
		focusKeyword = current?.focusKeyword ?? '';
		isFeatured = current?.isFeatured ?? false;
		isPublished = current?.isPublished ?? true;
		publishedAt = formatDateInput(current?.publishedAt);
		editorTab = 'write';
		errorMessage = null;
		fieldErrors = {};
	});

	let effectiveSlug = $derived(slug.trim() || slugify(title, 220) || 'judul-artikel-anda');
	let previewSeoTitle = $derived(
		metaTitle.trim() || (title.trim() ? `${title.trim()} — Blog ${companyName}` : `Judul Artikel — Blog ${companyName}`)
	);
	let previewSeoDesc = $derived(
		metaDescription.trim() ||
			excerpt.trim() ||
			'Deskripsi singkat artikel yang akan muncul di hasil pencarian Google untuk menarik klik pembaca.'
	);
	let readingMinutes = $derived(estimateReadingTimeMinutes(content));

	function handleTitleInput(value: string): void {
		title = value;
		if (!slugTouched) {
			slug = slugify(value, 220);
		}
	}

	function insertFormat(before: string, after = '', placeholder = 'teks'): void {
		const el = contentTextareaEl;
		if (!el) {
			content = `${content}${content.endsWith('\n') || !content ? '' : '\n'}${before}${placeholder}${after}`;
			return;
		}
		const start = el.selectionStart ?? content.length;
		const end = el.selectionEnd ?? content.length;
		const selected = content.slice(start, end) || placeholder;
		const next = `${content.slice(0, start)}${before}${selected}${after}${content.slice(end)}`;
		content = next;
		requestAnimationFrame(() => {
			el.focus();
			const cursorStart = start + before.length;
			el.setSelectionRange(cursorStart, cursorStart + selected.length);
		});
	}

	function handleCoverChange(value: { imageKey: string | null; imageUrl: string | null }): void {
		coverImageKey = value.imageKey;
		coverImageUrl = value.imageUrl;
		if (value.imageUrl && !coverImageAlt.trim() && title.trim()) {
			coverImageAlt = title.trim();
		}
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		submitting = true;
		errorMessage = null;
		fieldErrors = {};

		const tags = tagsText
			.split(',')
			.map((t) => t.trim())
			.filter((t) => t.length > 0);

		const payload = {
			title: title.trim(),
			slug: slug.trim() || undefined,
			category: category.trim() || 'Tips & Panduan',
			tags,
			authorName: authorName.trim() || defaultAuthorName,
			excerpt: excerpt.trim(),
			content: content.trim(),
			coverImageKey,
			coverImageUrl,
			coverImageAlt: coverImageAlt.trim() || null,
			metaTitle: metaTitle.trim() || null,
			metaDescription: metaDescription.trim() || null,
			focusKeyword: focusKeyword.trim() || null,
			isFeatured,
			isPublished,
			publishedAt: publishedAt ? new Date(`${publishedAt}T08:00:00+07:00`).toISOString() : null
		};

		try {
			const isNew = !post;
			const endpoint = isNew ? '/api/blog' : `/api/blog/${post.id}`;
			const response = await fetch(endpoint, {
				method: isNew ? 'POST' : 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			const result = (await response.json()) as ApiResponse<BlogPost>;
			if (!response.ok || !result.success || !result.data) {
				errorMessage = result.message ?? 'Gagal menyimpan artikel blog.';
				if (result.errors) {
					fieldErrors = result.errors;
				}
				return;
			}

			onSaved(result.data, isNew);
		} catch {
			errorMessage = 'Terjadi kesalahan jaringan saat menyimpan artikel.';
		} finally {
			submitting = false;
		}
	}
</script>

<form onsubmit={handleSubmit} class="space-y-6">
	{#if errorMessage}
		<div
			role="alert"
			class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200"
		>
			{errorMessage}
		</div>
	{/if}

	<!-- Judul & Slug -->
	<div class="grid gap-4 sm:grid-cols-2">
		<div class="sm:col-span-2">
			<label for="blog-title" class="block text-sm font-semibold text-neutral-700 dark:text-neutral-200">
				Judul Artikel (H1) <span class="text-red-500">*</span>
			</label>
			<input
				id="blog-title"
				type="text"
				required
				maxlength="200"
				value={title}
				oninput={(e) => handleTitleInput(e.currentTarget.value)}
				placeholder="Contoh: 7 Tips Memilih Proyektor Terbaik untuk Seminar & Acara Kantor di Bogor"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
			{#if fieldErrors.title}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.title[0]}</p>
			{/if}
		</div>

		<div>
			<label for="blog-slug" class="block text-sm font-semibold text-neutral-700 dark:text-neutral-200">
				Slug URL (SEO Friendly)
			</label>
			<input
				id="blog-slug"
				type="text"
				maxlength="220"
				value={slug}
				oninput={(e) => {
					slugTouched = true;
					slug = e.currentTarget.value;
				}}
				placeholder="tips-memilih-proyektor-seminar-bogor"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
			<p class="mt-1 truncate text-xs text-neutral-500 dark:text-neutral-400">
				URL: <span class="font-mono">/blog/{effectiveSlug}</span>
			</p>
			{#if fieldErrors.slug}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.slug[0]}</p>
			{/if}
		</div>

		<div>
			<label for="blog-category" class="block text-sm font-semibold text-neutral-700 dark:text-neutral-200">
				Kategori <span class="text-red-500">*</span>
			</label>
			<input
				id="blog-category"
				type="text"
				list="blog-category-options"
				required
				maxlength="100"
				bind:value={category}
				placeholder="Tips & Panduan"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
			<datalist id="blog-category-options">
				{#each BLOG_CATEGORY_SUGGESTIONS as cat (cat)}
					<option value={cat}></option>
				{/each}
			</datalist>
			{#if fieldErrors.category}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.category[0]}</p>
			{/if}
		</div>

		<div>
			<label for="blog-tags" class="block text-sm font-semibold text-neutral-700 dark:text-neutral-200">
				Tag Artikel (pisahkan koma)
			</label>
			<input
				id="blog-tags"
				type="text"
				bind:value={tagsText}
				placeholder="sewa proyektor bogor, tips seminar, rental alat event"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
			{#if fieldErrors.tags}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.tags[0]}</p>
			{/if}
		</div>

		<div>
			<label for="blog-author" class="block text-sm font-semibold text-neutral-700 dark:text-neutral-200">
				Nama Penulis
			</label>
			<input
				id="blog-author"
				type="text"
				maxlength="120"
				bind:value={authorName}
				placeholder="Tim ADASEWA"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>
	</div>

	<!-- Gambar Sampul + Alt Text -->
	<div class="rounded-3xl border border-neutral-200 bg-surface/70 p-4 sm:p-5 dark:border-white/15 dark:bg-white/[0.03]">
		<ImageUploader
			folder="blog"
			label="Gambar Sampul Artikel (disarankan rasio 16:9)"
			imageUrl={coverImageUrl}
			imageKey={coverImageKey}
			onChange={handleCoverChange}
		/>
		<div class="mt-3">
			<label for="blog-cover-alt" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
				Alt Text Gambar (penting untuk SEO Google Images)
			</label>
			<input
				id="blog-cover-alt"
				type="text"
				maxlength="220"
				bind:value={coverImageAlt}
				placeholder="Contoh: Proyektor 5000 lumens terpasang di ruang seminar Bogor"
				class="mt-1 w-full rounded-2xl border border-neutral-300 bg-white px-3.5 py-2 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			/>
		</div>
	</div>

	<!-- Ringkasan / Excerpt -->
	<div>
		<div class="flex items-center justify-between gap-2">
			<label for="blog-excerpt" class="block text-sm font-semibold text-neutral-700 dark:text-neutral-200">
				Ringkasan Singkat (Excerpt) <span class="text-red-500">*</span>
			</label>
			<span class="text-xs text-neutral-500">{excerpt.length}/420</span>
		</div>
		<textarea
			id="blog-excerpt"
			rows="2"
			required
			maxlength="420"
			bind:value={excerpt}
			placeholder="Ringkasan padat 1–2 kalimat yang tampil di kartu daftar artikel blog dan menjadi fallback deskripsi SEO."
			class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
		></textarea>
		{#if fieldErrors.excerpt}
			<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.excerpt[0]}</p>
		{/if}
	</div>

	<!-- Isi Artikel + Toolbar + Preview -->
	<div>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<label for="blog-content" class="block text-sm font-semibold text-neutral-700 dark:text-neutral-200">
				Konten Artikel <span class="text-red-500">*</span>
				<span class="ml-2 text-xs font-normal text-neutral-500">· Estimasi baca {readingMinutes} menit</span>
			</label>
			<div class="inline-flex rounded-full border border-neutral-200 bg-surface p-0.5 text-xs font-semibold dark:border-white/15 dark:bg-black">
				<button
					type="button"
					onclick={() => (editorTab = 'write')}
					class="rounded-full px-3 py-1 transition {editorTab === 'write'
						? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
						: 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
				>
					Tulis
				</button>
				<button
					type="button"
					onclick={() => (editorTab = 'preview')}
					class="rounded-full px-3 py-1 transition {editorTab === 'preview'
						? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
						: 'text-neutral-600 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
				>
					Pratinjau
				</button>
			</div>
		</div>

		{#if editorTab === 'write'}
			<div class="mt-2 flex flex-wrap gap-1.5 rounded-t-2xl border border-b-0 border-neutral-300 bg-surface px-3 py-2 dark:border-white/20 dark:bg-white/[0.04]">
				<button
					type="button"
					onclick={() => insertFormat('## ', '', 'Subjudul Utama')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200"
				>
					H2
				</button>
				<button
					type="button"
					onclick={() => insertFormat('### ', '', 'Sub-bagian')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-semibold text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200"
				>
					H3
				</button>
				<button
					type="button"
					onclick={() => insertFormat('**', '**', 'teks tebal')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-bold text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200"
				>
					B
				</button>
				<button
					type="button"
					onclick={() => insertFormat('*', '*', 'teks miring')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs italic text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200"
				>
					I
				</button>
				<button
					type="button"
					onclick={() => insertFormat('- ', '', 'Poin daftar')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200"
				>
					• Poin
				</button>
				<button
					type="button"
					onclick={() => insertFormat('1. ', '', 'Langkah pertama')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200"
				>
					1. Nomor
				</button>
				<button
					type="button"
					onclick={() => insertFormat('> ', '', 'Catatan penting atau kutipan')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-black dark:text-neutral-200"
				>
					“ Kutipan
				</button>
				<button
					type="button"
					onclick={() => insertFormat('[Lihat Katalog Sewa](', ')', '/katalog')}
					class="rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-emerald-700 transition hover:border-emerald-600 dark:border-white/15 dark:bg-black dark:text-emerald-400"
				>
					🔗 Link Internal
				</button>
			</div>
			<textarea
				id="blog-content"
				bind:this={contentTextareaEl}
				rows="12"
				required
				bind:value={content}
				placeholder="Tulis artikel SEO Anda di sini. Gunakan ## untuk subjudul (H2), ### untuk H3, - untuk daftar poin, **tebal**, dan [teks](/katalog) untuk tautan internal ke katalog barang."
				class="w-full rounded-b-2xl border border-neutral-300 bg-white px-4 py-3 text-sm leading-relaxed text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			></textarea>
		{:else}
			<div
				class="mt-2 min-h-[260px] rounded-2xl border border-neutral-200 bg-white p-5 dark:border-white/15 dark:bg-[#0d0d10]"
			>
				{#if content.trim()}
					<BlogContentRenderer {content} />
				{:else}
					<p class="text-sm text-neutral-400">Belum ada konten untuk dipratinjau.</p>
				{/if}
			</div>
		{/if}
		{#if fieldErrors.content}
			<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.content[0]}</p>
		{/if}
	</div>

	<!-- Pengaturan SEO & Google Snippet Preview -->
	<div class="space-y-4 rounded-3xl border border-emerald-200/80 bg-emerald-50/40 p-5 dark:border-emerald-500/25 dark:bg-emerald-950/15">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<p class="text-sm font-bold text-neutral-950 dark:text-white">
					Optimasi SEO (Google Search)
				</p>
				<p class="text-xs text-neutral-600 dark:text-neutral-400">
					Opsional — jika dikosongkan, sistem otomatis memakai Judul &amp; Ringkasan artikel.
				</p>
			</div>
			<span class="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white dark:bg-emerald-400 dark:text-black">
				Schema BlogPosting Aktif
			</span>
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label for="blog-focus-keyword" class="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
					Focus Keyword Utama
				</label>
				<input
					id="blog-focus-keyword"
					type="text"
					maxlength="120"
					bind:value={focusKeyword}
					placeholder="sewa proyektor bogor"
					class="mt-1 w-full rounded-2xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white"
				/>
			</div>

			<div>
				<div class="flex items-center justify-between">
					<label for="blog-meta-title" class="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
						Meta Title SEO
					</label>
					<span
						class="text-[11px] font-medium {previewSeoTitle.length > 65
							? 'text-amber-600 dark:text-amber-400'
							: 'text-emerald-700 dark:text-emerald-400'}"
					>
						{previewSeoTitle.length} karakter (ideal 50–60)
					</span>
				</div>
				<input
					id="blog-meta-title"
					type="text"
					maxlength="160"
					bind:value={metaTitle}
					placeholder="Kosongkan untuk otomatis mengikuti judul"
					class="mt-1 w-full rounded-2xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white"
				/>
			</div>

			<div class="sm:col-span-2">
				<div class="flex items-center justify-between">
					<label for="blog-meta-desc" class="block text-xs font-semibold text-neutral-700 dark:text-neutral-300">
						Meta Description SEO
					</label>
					<span
						class="text-[11px] font-medium {previewSeoDesc.length > 165
							? 'text-amber-600 dark:text-amber-400'
							: 'text-emerald-700 dark:text-emerald-400'}"
					>
						{previewSeoDesc.length} karakter (ideal 140–160)
					</span>
				</div>
				<textarea
					id="blog-meta-desc"
					rows="2"
					maxlength="320"
					bind:value={metaDescription}
					placeholder="Deskripsi persuasif mengandung kata kunci target untuk meningkatkan rasio klik (CTR) di Google."
					class="mt-1 w-full rounded-2xl border border-neutral-300 bg-white px-3.5 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white"
				></textarea>
			</div>
		</div>

		<!-- Pratinjau Google SERP -->
		<div class="rounded-2xl border border-neutral-200 bg-white p-4 dark:border-white/15 dark:bg-black">
			<p class="text-[11px] font-semibold tracking-wide text-neutral-400 uppercase">
				Simulasi Tampilan di Google
			</p>
			<p class="mt-1.5 truncate text-xs text-neutral-600 dark:text-neutral-400">
				adasewa.id › blog › {effectiveSlug}
			</p>
			<p class="mt-0.5 line-clamp-1 text-base font-semibold text-blue-700 dark:text-blue-400">
				{previewSeoTitle}
			</p>
			<p class="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
				{previewSeoDesc}
			</p>
		</div>
	</div>

	<!-- Status Terbit & Jadwal -->
	<div class="grid gap-4 rounded-3xl border border-neutral-200 bg-surface/70 p-4 sm:grid-cols-3 sm:items-center dark:border-white/15 dark:bg-white/[0.03]">
		<label class="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-neutral-900 dark:text-white">
			<input
				type="checkbox"
				bind:checked={isPublished}
				class="h-4 w-4 rounded border-neutral-300 accent-neutral-950 dark:accent-white"
			/>
			<span>Terbitkan di Blog Publik</span>
		</label>

		<label class="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-neutral-900 dark:text-white">
			<input
				type="checkbox"
				bind:checked={isFeatured}
				class="h-4 w-4 rounded border-neutral-300 accent-neutral-950 dark:accent-white"
			/>
			<span>Tandai Artikel Unggulan</span>
		</label>

		<div>
			<label for="blog-published-at" class="block text-xs font-semibold text-neutral-600 dark:text-neutral-300">
				Tanggal Publikasi
			</label>
			<input
				id="blog-published-at"
				type="date"
				bind:value={publishedAt}
				class="mt-1 w-full rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white"
			/>
		</div>
	</div>

	<div class="flex flex-wrap items-center justify-end gap-3 border-t border-neutral-200 pt-5 dark:border-white/15">
		<button
			type="button"
			onclick={onCancel}
			disabled={submitting}
			class="rounded-full border border-neutral-300 px-5 py-2.5 text-sm font-semibold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 disabled:opacity-50 dark:border-white/20 dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
		>
			Batal
		</button>
		<button
			type="submit"
			disabled={submitting}
			class="rounded-full bg-neutral-950 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
		>
			{submitting
				? 'Menyimpan...'
				: post
					? 'Simpan Perubahan'
					: isPublished
						? 'Terbitkan Artikel'
						: 'Simpan sebagai Draft'}
		</button>
	</div>
</form>
