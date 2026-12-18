<script lang="ts">
	import BlogPostForm from '#lib/components/admin/BlogPostForm.svelte';
	import Modal from '#lib/components/ui/Modal.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { BlogPost } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { formatBlogDate } from '#lib/utils/blog';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let posts = $state<BlogPost[]>([]);
	let search = $state('');
	let statusFilter = $state<'all' | 'published' | 'draft'>('all');
	let categoryFilter = $state('all');

	let modalOpen = $state(false);
	let editingPost = $state<BlogPost | null>(null);
	let deletingPost = $state<BlogPost | null>(null);
	let busyId = $state<string | null>(null);

	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	$effect(() => {
		posts = data.posts;
	});

	let categories = $derived.by(() => {
		const unique = new Set<string>();
		for (const post of posts) {
			if (post.category) unique.add(post.category);
		}
		return Array.from(unique).sort((a, b) => a.localeCompare(b, 'id'));
	});

	let stats = $derived.by(() => {
		const published = posts.filter((p) => p.isPublished).length;
		const draft = posts.length - published;
		const totalViews = posts.reduce((acc, p) => acc + (p.viewCount ?? 0), 0);
		return { total: posts.length, published, draft, totalViews };
	});

	let filteredPosts = $derived.by(() => {
		const q = search.trim().toLowerCase();
		return posts.filter((post) => {
			if (statusFilter === 'published' && !post.isPublished) return false;
			if (statusFilter === 'draft' && post.isPublished) return false;
			if (categoryFilter !== 'all' && post.category !== categoryFilter) return false;
			if (!q) return true;
			return (
				post.title.toLowerCase().includes(q) ||
				post.slug.toLowerCase().includes(q) ||
				post.category.toLowerCase().includes(q) ||
				(post.focusKeyword ?? '').toLowerCase().includes(q) ||
				post.tags.some((t) => t.toLowerCase().includes(q))
			);
		});
	});

	function showToast(message: string, variant: 'success' | 'error' | 'info' = 'success'): void {
		toastVariant = variant;
		toastMessage = message;
	}

	function openCreate(): void {
		editingPost = null;
		modalOpen = true;
	}

	function openEdit(post: BlogPost): void {
		editingPost = post;
		modalOpen = true;
	}

	function handleSaved(saved: BlogPost, isNew: boolean): void {
		if (isNew) {
			posts = [saved, ...posts];
			showToast(
				saved.isPublished ? 'Artikel blog berhasil diterbitkan.' : 'Draft artikel berhasil disimpan.'
			);
		} else {
			posts = posts.map((item) => (item.id === saved.id ? saved : item));
			showToast('Perubahan artikel blog berhasil disimpan.');
		}
		modalOpen = false;
		editingPost = null;
	}

	async function togglePublish(post: BlogPost): Promise<void> {
		busyId = post.id;
		try {
			const response = await fetch(`/api/blog/${post.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ isPublished: !post.isPublished })
			});
			const result = (await response.json()) as ApiResponse<BlogPost>;
			if (!response.ok || !result.success || !result.data) {
				showToast(result.message ?? 'Gagal mengubah status artikel.', 'error');
				return;
			}
			const updatedPost = result.data;
			posts = posts.map((item) => (item.id === post.id ? updatedPost : item));
			showToast(
				updatedPost.isPublished ? 'Artikel kini terbit di blog publik.' : 'Artikel dipindahkan ke draft.'
			);
		} catch {
			showToast('Kesalahan jaringan saat memperbarui status artikel.', 'error');
		} finally {
			busyId = null;
		}
	}

	async function confirmDelete(): Promise<void> {
		const target = deletingPost;
		if (!target) return;

		busyId = target.id;
		try {
			const response = await fetch(`/api/blog/${target.id}`, {
				method: 'DELETE'
			});
			const result = (await response.json()) as ApiResponse<{ id: string }>;
			if (!response.ok || !result.success) {
				showToast(result.message ?? 'Gagal menghapus artikel.', 'error');
				return;
			}
			posts = posts.filter((item) => item.id !== target.id);
			deletingPost = null;
			showToast('Artikel blog berhasil dihapus.');
		} catch {
			showToast('Kesalahan jaringan saat menghapus artikel.', 'error');
		} finally {
			busyId = null;
		}
	}
</script>

<svelte:head>
	<title>Kelola Blog &amp; Artikel SEO — Admin {data.companyName}</title>
</svelte:head>

<div class="space-y-6">
	<!-- Header -->
	<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
			>
				Khusus Admin Owner · SEO Organik
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
				Blog &amp; Artikel SEO
			</h1>
			<p class="mt-1.5 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
				Tulis artikel panduan, tips sewa, dan review perangkat untuk meningkatkan trafik pencarian Google.
				Setiap artikel terbit otomatis masuk ke <a
					href="/sitemap.xml"
					target="_blank"
					rel="noopener noreferrer"
					class="font-semibold text-neutral-950 underline dark:text-white">/sitemap.xml</a
				>.
			</p>
		</div>

		<div class="flex flex-wrap gap-2.5">
			<a
				href="/blog"
				target="_blank"
				rel="noopener noreferrer"
				class="inline-flex items-center justify-center rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-900 transition hover:border-neutral-950 dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white"
			>
				Lihat Blog Publik ↗
			</a>
			<button
				type="button"
				onclick={openCreate}
				class="inline-flex items-center justify-center rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
			>
				+ Tulis Artikel Baru
			</button>
		</div>
	</div>

	<!-- Ringkasan Statistik -->
	<div class="grid grid-cols-2 gap-4 lg:grid-cols-4">
		<div class="rounded-3xl border border-neutral-200 bg-white p-5 dark:border-white/15 dark:bg-[#0d0d10]">
			<p class="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Total Artikel</p>
			<p class="mt-2 text-2xl font-bold text-neutral-950 dark:text-white">{stats.total}</p>
		</div>
		<div class="rounded-3xl border border-emerald-200 bg-emerald-50/50 p-5 dark:border-emerald-500/25 dark:bg-emerald-950/20">
			<p class="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Terbit (Terindeks)</p>
			<p class="mt-2 text-2xl font-bold text-emerald-800 dark:text-emerald-200">{stats.published}</p>
		</div>
		<div class="rounded-3xl border border-neutral-200 bg-white p-5 dark:border-white/15 dark:bg-[#0d0d10]">
			<p class="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Draft</p>
			<p class="mt-2 text-2xl font-bold text-neutral-950 dark:text-white">{stats.draft}</p>
		</div>
		<div class="rounded-3xl border border-neutral-200 bg-white p-5 dark:border-white/15 dark:bg-[#0d0d10]">
			<p class="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Total Dibaca</p>
			<p class="mt-2 text-2xl font-bold text-neutral-950 dark:text-white">
				{stats.totalViews.toLocaleString('id-ID')}
			</p>
		</div>
	</div>

	<!-- Filter & Pencarian -->
	<div
		class="flex flex-col gap-3 rounded-3xl border border-neutral-200 bg-white p-4 sm:flex-row sm:items-center dark:border-white/15 dark:bg-[#0d0d10]"
	>
		<input
			type="search"
			bind:value={search}
			placeholder="Cari judul, slug, kategori, tag, atau focus keyword..."
			class="flex-1 rounded-full border border-neutral-200 bg-surface px-4 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-black dark:text-white dark:focus:border-white"
		/>

		<select
			bind:value={categoryFilter}
			class="rounded-full border border-neutral-200 bg-surface px-4 py-2 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/15 dark:bg-black dark:text-white"
		>
			<option value="all">Semua Kategori</option>
			{#each categories as cat (cat)}
				<option value={cat}>{cat}</option>
			{/each}
		</select>

		<div class="flex gap-1.5">
			{#each [
				{ id: 'all', label: 'Semua' },
				{ id: 'published', label: 'Terbit' },
				{ id: 'draft', label: 'Draft' }
			] as tab (tab.id)}
				<button
					type="button"
					onclick={() => (statusFilter = tab.id as 'all' | 'published' | 'draft')}
					class="rounded-full px-3.5 py-2 text-xs font-bold transition {statusFilter === tab.id
						? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
						: 'border border-neutral-200 bg-surface text-neutral-600 hover:border-neutral-400 dark:border-white/15 dark:bg-black dark:text-neutral-300'}"
				>
					{tab.label}
				</button>
			{/each}
		</div>
	</div>

	<!-- Daftar Artikel -->
	{#if filteredPosts.length === 0}
		<div
			class="rounded-[2rem] border border-dashed border-neutral-300 bg-white p-12 text-center dark:border-white/20 dark:bg-[#0d0d10]"
		>
			<p class="text-base font-bold text-neutral-950 dark:text-white">
				{posts.length === 0 ? 'Belum ada artikel blog.' : 'Tidak ada artikel yang cocok dengan filter.'}
			</p>
			<p class="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
				{posts.length === 0
					? 'Mulai tulis artikel pertama untuk memperkuat visibilitas SEO ADASEWA di Google.'
					: 'Coba ubah kata kunci pencarian atau filter status.'}
			</p>
			{#if posts.length === 0}
				<button
					type="button"
					onclick={openCreate}
					class="mt-5 rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black"
				>
					+ Tulis Artikel Pertama
				</button>
			{/if}
		</div>
	{:else}
		<div class="space-y-3">
			{#each filteredPosts as post (post.id)}
				<article
					class="flex flex-col gap-4 rounded-3xl border border-neutral-200 bg-white p-4 transition hover:border-neutral-300 sm:flex-row sm:items-center sm:p-5 dark:border-white/15 dark:bg-[#0d0d10] dark:hover:border-white/30"
				>
					<!-- Thumbnail -->
					<div class="h-24 w-full shrink-0 overflow-hidden rounded-2xl bg-surface sm:w-36 dark:bg-black">
						{#if post.coverImageUrl}
							<img
								src={post.coverImageUrl}
								alt={post.coverImageAlt || post.title}
								class="h-full w-full object-cover"
							/>
						{:else}
							<div
								class="flex h-full w-full items-center justify-center text-xs font-semibold text-neutral-400"
							>
								Tanpa Sampul
							</div>
						{/if}
					</div>

					<!-- Info -->
					<div class="min-w-0 flex-1">
						<div class="flex flex-wrap items-center gap-1.5">
							<span
								class="rounded-full px-2.5 py-0.5 text-[11px] font-bold {post.isPublished
									? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
									: 'bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300'}"
							>
								{post.isPublished ? 'Terbit' : 'Draft'}
							</span>
							{#if post.isFeatured}
								<span
									class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300"
								>
									Unggulan
								</span>
							{/if}
							<span
								class="rounded-full border border-neutral-200 px-2.5 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-white/15 dark:text-neutral-300"
							>
								{post.category}
							</span>
							{#if post.focusKeyword}
								<span
									class="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
								>
									KW: {post.focusKeyword}
								</span>
							{/if}
						</div>

						<h2 class="mt-2 truncate text-base font-bold text-neutral-950 dark:text-white">
							{post.title}
						</h2>
						<p class="mt-0.5 line-clamp-1 text-xs text-neutral-500 dark:text-neutral-400">
							{post.excerpt}
						</p>
						<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
							<span class="font-mono text-[11px]">/blog/{post.slug}</span>
							<span>·</span>
							<span>{formatBlogDate(post.publishedAt ?? post.createdAt)}</span>
							<span>·</span>
							<span>{post.readingTimeMinutes} mnt baca</span>
							<span>·</span>
							<span>{post.viewCount.toLocaleString('id-ID')} dibaca</span>
						</div>
					</div>

					<!-- Aksi -->
					<div class="flex shrink-0 flex-wrap items-center gap-2">
						{#if post.isPublished}
							<a
								href={`/blog/${post.slug}`}
								target="_blank"
								rel="noopener noreferrer"
								class="rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/15 dark:text-neutral-200 dark:hover:border-white"
							>
								Buka ↗
							</a>
						{/if}
						<button
							type="button"
							disabled={busyId === post.id}
							onclick={() => togglePublish(post)}
							class="rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-semibold text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 disabled:opacity-50 dark:border-white/15 dark:text-neutral-200 dark:hover:border-white"
						>
							{post.isPublished ? 'Jadikan Draft' : 'Terbitkan'}
						</button>
						<button
							type="button"
							onclick={() => openEdit(post)}
							class="rounded-full bg-neutral-950 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
						>
							Edit
						</button>
						<button
							type="button"
							disabled={busyId === post.id}
							onclick={() => (deletingPost = post)}
							class="rounded-full border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-500/30 dark:text-red-400 dark:hover:bg-red-950/30"
						>
							Hapus
						</button>
					</div>
				</article>
			{/each}
		</div>
	{/if}
</div>

<!-- Modal Form Tambah / Edit -->
<Modal
	open={modalOpen}
	title={editingPost ? 'Edit Artikel Blog & SEO' : 'Tulis Artikel Blog Baru'}
	maxWidthClass="max-w-4xl"
	onClose={() => {
		modalOpen = false;
		editingPost = null;
	}}
>
	<BlogPostForm
		post={editingPost}
		defaultAuthorName={data.user?.name || `Tim ${data.companyName}`}
		companyName={data.companyName}
		onSaved={handleSaved}
		onCancel={() => {
			modalOpen = false;
			editingPost = null;
		}}
	/>
</Modal>

<!-- Modal Konfirmasi Hapus -->
<Modal
	open={Boolean(deletingPost)}
	title="Hapus Artikel Blog?"
	maxWidthClass="max-w-md"
	onClose={() => (deletingPost = null)}
>
	{#if deletingPost}
		<p class="text-sm text-neutral-600 dark:text-neutral-300">
			Artikel <strong class="text-neutral-950 dark:text-white">{deletingPost.title}</strong> akan dihapus
			secara permanen beserta gambar sampulnya. Tindakan ini tidak dapat dibatalkan.
		</p>
		<div class="mt-6 flex justify-end gap-2.5">
			<button
				type="button"
				onclick={() => (deletingPost = null)}
				class="rounded-full border border-neutral-300 px-4 py-2 text-sm font-semibold text-neutral-700 dark:border-white/20 dark:text-neutral-300"
			>
				Batal
			</button>
			<button
				type="button"
				disabled={busyId === deletingPost.id}
				onclick={confirmDelete}
				class="rounded-full bg-red-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
			>
				{busyId === deletingPost.id ? 'Menghapus...' : 'Ya, Hapus Permanen'}
			</button>
		</div>
	{/if}
</Modal>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
