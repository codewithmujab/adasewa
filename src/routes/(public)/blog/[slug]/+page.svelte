<script lang="ts">
	import BlogContentRenderer from '#lib/components/public/BlogContentRenderer.svelte';
	import { formatBlogDate, parseBlogContent, serializeJsonLd } from '#lib/utils/blog';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	let copied = $state(false);

	let canonicalUrl = $derived(`${data.origin}/blog/${data.post.slug}`);
	let seoTitle = $derived(
		data.post.metaTitle?.trim() || `${data.post.title} — Blog ${data.settings.companyName}`
	);
	let seoDescription = $derived(data.post.metaDescription?.trim() || data.post.excerpt);

	let absoluteCoverUrl = $derived.by(() => {
		const raw = data.post.coverImageUrl || data.settings.logoUrl || '/logo-adasewa.jpg';
		return raw.startsWith('http') ? raw : `${data.origin}${raw}`;
	});

	let publishedIso = $derived(
		new Date(data.post.publishedAt ?? data.post.createdAt).toISOString()
	);
	let modifiedIso = $derived(new Date(data.post.updatedAt).toISOString());

	let tocHeadings = $derived(
		parseBlogContent(data.post.content)
			.filter((b): b is { type: 'h2'; id: string; text: string } => b.type === 'h2')
	);

	let whatsappShareUrl = $derived(
		`https://wa.me/?text=${encodeURIComponent(`${data.post.title}\n${canonicalUrl}`)}`
	);

	let articleJsonLd = $derived(
		serializeJsonLd({
			'@context': 'https://schema.org',
			'@type': 'BlogPosting',
			headline: data.post.title,
			description: seoDescription,
			image: [absoluteCoverUrl],
			datePublished: publishedIso,
			dateModified: modifiedIso,
			author: {
				'@type': 'Person',
				name: data.post.authorName
			},
			publisher: {
				'@type': 'Organization',
				name: data.settings.companyName,
				logo: {
					'@type': 'ImageObject',
					url: `${data.origin}${data.settings.logoUrl || '/logo-adasewa.jpg'}`
				}
			},
			mainEntityOfPage: {
				'@type': 'WebPage',
				'@id': canonicalUrl
			},
			articleSection: data.post.category,
			keywords: [
				...(data.post.focusKeyword ? [data.post.focusKeyword] : []),
				...data.post.tags
			].join(', ')
		})
	);

	let breadcrumbJsonLd = $derived(
		serializeJsonLd({
			'@context': 'https://schema.org',
			'@type': 'BreadcrumbList',
			itemListElement: [
				{
					'@type': 'ListItem',
					position: 1,
					name: 'Beranda',
					item: data.origin
				},
				{
					'@type': 'ListItem',
					position: 2,
					name: 'Blog',
					item: `${data.origin}/blog`
				},
				{
					'@type': 'ListItem',
					position: 3,
					name: data.post.title,
					item: canonicalUrl
				}
			]
		})
	);

	async function copyLink(): Promise<void> {
		try {
			await navigator.clipboard.writeText(canonicalUrl);
			copied = true;
			setTimeout(() => {
				copied = false;
			}, 2500);
		} catch {
			// Abaikan jika browser memblokir clipboard
		}
	}
</script>

<svelte:head>
	<title>{seoTitle}</title>
	<meta name="description" content={seoDescription} />
	{#if data.isDraftPreview}
		<meta name="robots" content="noindex, nofollow" />
	{/if}
	<link rel="canonical" href={canonicalUrl} />
	<meta property="og:type" content="article" />
	<meta property="og:title" content={seoTitle} />
	<meta property="og:description" content={seoDescription} />
	<meta property="og:url" content={canonicalUrl} />
	<meta property="og:image" content={absoluteCoverUrl} />
	<meta property="article:published_time" content={publishedIso} />
	<meta property="article:modified_time" content={modifiedIso} />
	<meta property="article:section" content={data.post.category} />
	{#each data.post.tags as tag (tag)}
		<meta property="article:tag" content={tag} />
	{/each}
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={seoTitle} />
	<meta name="twitter:description" content={seoDescription} />
	<meta name="twitter:image" content={absoluteCoverUrl} />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html `<script type="application/ld+json">${articleJsonLd}</script>`}
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html `<script type="application/ld+json">${breadcrumbJsonLd}</script>`}
</svelte:head>

<article class="bg-surface pb-20 text-neutral-950 dark:bg-black dark:text-white">
	{#if data.isDraftPreview}
		<div class="border-b border-amber-300 bg-amber-50 px-6 py-3 text-center text-xs font-bold text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/50 dark:text-amber-200">
			Mode Pratinjau Draft (Khusus Admin Owner) — Artikel ini belum terbit di publik.
			<a href="/portal-asw/blog" class="ml-2 underline">Kembali ke Kelola Blog</a>
		</div>
	{/if}

	<!-- Header Artikel -->
	<header class="pt-8 pb-8 sm:pt-12 sm:pb-10">
		<div class="mx-auto max-w-4xl px-6">
			<!-- Breadcrumb -->
			<nav aria-label="Breadcrumb" class="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
				<a href="/" class="hover:text-neutral-950 dark:hover:text-white">Beranda</a>
				<span>/</span>
				<a href="/blog" class="hover:text-neutral-950 dark:hover:text-white">Blog</a>
				<span>/</span>
				<a
					href={`/blog?kategori=${encodeURIComponent(data.post.category)}`}
					class="hover:text-neutral-950 dark:hover:text-white"
				>
					{data.post.category}
				</a>
			</nav>

			<div class="mt-5 flex flex-wrap items-center gap-2">
				<a
					href={`/blog?kategori=${encodeURIComponent(data.post.category)}`}
					class="rounded-full border border-neutral-200 bg-white px-3.5 py-1 text-xs font-bold text-neutral-800 transition hover:border-neutral-950 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-200"
				>
					{data.post.category}
				</a>
				<span class="text-xs text-neutral-500 dark:text-neutral-400">
					{data.post.readingTimeMinutes} menit baca
				</span>
			</div>

			<h1 class="mt-4 text-3xl font-bold tracking-tight text-neutral-950 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.15] dark:text-white">
				{data.post.title}
			</h1>

			<p class="mt-4 text-base leading-relaxed text-neutral-600 sm:text-lg dark:text-neutral-400">
				{data.post.excerpt}
			</p>

			<div class="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-neutral-200/80 py-4 dark:border-white/10">
				<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-600 sm:text-sm dark:text-neutral-400">
					<span class="font-bold text-neutral-950 dark:text-white">{data.post.authorName}</span>
					<span>·</span>
					<time datetime={publishedIso}>
						{formatBlogDate(data.post.publishedAt ?? data.post.createdAt)}
					</time>
					<span>·</span>
					<span>{data.post.viewCount.toLocaleString('id-ID')}x dibaca</span>
				</div>

				<div class="flex items-center gap-2">
					<button
						type="button"
						onclick={copyLink}
						class="rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-800 transition hover:border-neutral-950 dark:border-white/20 dark:bg-white/[0.06] dark:text-white"
					>
						{copied ? '✓ Tautan Disalin' : 'Salin Link'}
					</button>
					<a
						href={whatsappShareUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-700"
					>
						Bagikan WA
					</a>
				</div>
			</div>
		</div>
	</header>

	<!-- Gambar Sampul -->
	{#if data.post.coverImageUrl}
		<div class="mx-auto mb-10 max-w-4xl px-6">
			<div class="overflow-hidden rounded-[2rem] border border-neutral-200 bg-white dark:border-white/15 dark:bg-[#0d0d10]">
				<img
					src={data.post.coverImageUrl}
					alt={data.post.coverImageAlt || data.post.title}
					class="max-h-[480px] w-full object-cover"
				/>
			</div>
		</div>
	{/if}

	<!-- Konten Utama -->
	<div class="mx-auto max-w-4xl px-6">
		<div class="rounded-[2.25rem] border border-neutral-200 bg-white p-6 sm:p-10 lg:p-12 dark:border-white/15 dark:bg-[#0d0d10]">
			<!-- Daftar Isi Otomatis jika ada >= 2 subjudul H2 -->
			{#if tocHeadings.length >= 2}
				<aside
					aria-label="Daftar isi artikel"
					class="mb-8 rounded-2xl border border-neutral-200 bg-surface p-5 dark:border-white/10 dark:bg-black/60"
				>
					<p class="text-xs font-bold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
						Daftar Isi
					</p>
					<ol class="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-neutral-700 dark:text-neutral-300">
						{#each tocHeadings as heading (heading.id)}
							<li>
								<a
									href={`#${heading.id}`}
									class="transition hover:text-neutral-950 hover:underline dark:hover:text-white"
								>
									{heading.text}
								</a>
							</li>
						{/each}
					</ol>
				</aside>
			{/if}

			<BlogContentRenderer content={data.post.content} />

			<!-- Tags -->
			{#if data.post.tags.length > 0}
				<div class="mt-10 flex flex-wrap items-center gap-2 border-t border-neutral-200/80 pt-6 dark:border-white/10">
					<span class="text-xs font-bold text-neutral-500 dark:text-neutral-400">Topik:</span>
					{#each data.post.tags as tag (tag)}
						<a
							href={`/blog?tag=${encodeURIComponent(tag)}`}
							class="rounded-full border border-neutral-200 bg-surface px-3 py-1 text-xs font-medium text-neutral-700 transition hover:border-neutral-950 hover:text-neutral-950 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300 dark:hover:border-white"
						>
							#{tag}
						</a>
					{/each}
				</div>
			{/if}
		</div>

		<!-- CTA Internal Link ke Katalog -->
		<div
			class="mt-8 flex flex-col justify-between gap-5 rounded-[2rem] border-2 border-neutral-950 bg-neutral-950 p-7 text-white sm:flex-row sm:items-center sm:p-9 dark:border-white/25 dark:bg-[#111115]"
		>
			<div class="max-w-xl">
				<p class="text-xs font-bold tracking-wide text-emerald-400 uppercase">
					Butuh Perlengkapan Siap Pakai?
				</p>
				<h2 class="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">
					Sewa perlengkapan acara &amp; harian langsung di {data.settings.companyName}.
				</h2>
				<p class="mt-2 text-sm text-neutral-300">
					Tersedia di Cabang Bogor &amp; Depok — unit terawat, cek fungsi sebelum serah terima, bisa
					antar-jemput atau ambil di kios.
				</p>
			</div>
			<div class="flex shrink-0 flex-wrap gap-2.5">
				<a
					href="/katalog"
					class="whitespace-nowrap rounded-full bg-white px-5 py-3 text-sm font-bold text-black transition hover:bg-neutral-200"
				>
					Lihat Katalog →
				</a>
			</div>
		</div>
	</div>

	<!-- Artikel Terkait -->
	{#if data.relatedPosts.length > 0}
		<section class="mx-auto mt-14 max-w-6xl px-6">
			<div class="flex items-end justify-between gap-4">
				<div>
					<p class="text-xs font-bold tracking-wide text-neutral-500 uppercase">Baca Juga</p>
					<h2 class="mt-1 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
						Artikel Terkait Lainnya
					</h2>
				</div>
				<a
					href="/blog"
					class="text-sm font-bold text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
				>
					Semua Blog →
				</a>
			</div>

			<div class="mt-6 grid gap-6 md:grid-cols-3">
				{#each data.relatedPosts as related (related.id)}
					<article
						class="group flex flex-col overflow-hidden rounded-[1.75rem] border border-neutral-200 bg-white transition hover:border-neutral-400 dark:border-white/15 dark:bg-[#0d0d10] dark:hover:border-white/35"
					>
						<a
							href={`/blog/${related.slug}`}
							class="block aspect-[16/10] overflow-hidden bg-surface dark:bg-black"
						>
							{#if related.coverImageUrl}
								<img
									src={related.coverImageUrl}
									alt={related.coverImageAlt || related.title}
									loading="lazy"
									class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
								/>
							{:else}
								<div class="flex h-full w-full items-center justify-center text-xs font-semibold text-neutral-400">
									{related.category}
								</div>
							{/if}
						</a>
						<div class="flex flex-1 flex-col justify-between p-5">
							<div>
								<span class="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
									{related.category} · {related.readingTimeMinutes} mnt baca
								</span>
								<h3 class="mt-2 line-clamp-2 text-base font-bold text-neutral-950 dark:text-white">
									<a href={`/blog/${related.slug}`} class="hover:opacity-80">
										{related.title}
									</a>
								</h3>
							</div>
							<p class="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
								{formatBlogDate(related.publishedAt ?? related.createdAt)}
							</p>
						</div>
					</article>
				{/each}
			</div>
		</section>
	{/if}
</article>
