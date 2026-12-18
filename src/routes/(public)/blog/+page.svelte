<script lang="ts">
	import { goto } from '$app/navigation';
	import { formatBlogDate, serializeJsonLd } from '#lib/utils/blog';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let searchInput = $state('');

	$effect(() => {
		searchInput = data.filters.search;
	});

	let hasFilters = $derived(
		Boolean(data.filters.search || data.filters.category || data.filters.tag)
	);

	let featuredPost = $derived(
		!hasFilters && data.pagination.page === 1 && data.posts.length > 0 ? data.posts[0]! : null
	);

	let gridPosts = $derived(featuredPost ? data.posts.slice(1) : data.posts);

	let canonicalUrl = $derived(
		data.pagination.page > 1
			? `${data.origin}/blog?page=${data.pagination.page}`
			: `${data.origin}/blog`
	);

	let pageTitle = $derived(
		data.filters.category
			? `${data.filters.category} — Blog ${data.settings.companyName}`
			: data.filters.tag
				? `Tag #${data.filters.tag} — Blog ${data.settings.companyName}`
				: `Blog & Panduan Sewa — ${data.settings.companyName}`
	);

	let pageDescription = $derived(
		`Artikel tips acara, panduan memilih perangkat, review unit sewa, dan informasi terbaru dari ${data.settings.companyName} untuk area Bogor, Depok & sekitar.`
	);

	let blogJsonLd = $derived(
		serializeJsonLd({
			'@context': 'https://schema.org',
			'@type': 'Blog',
			name: `Blog ${data.settings.companyName}`,
			description: pageDescription,
			url: `${data.origin}/blog`,
			publisher: {
				'@type': 'Organization',
				name: data.settings.companyName,
				logo: {
					'@type': 'ImageObject',
					url: `${data.origin}${data.settings.logoUrl || '/logo-adasewa.jpg'}`
				}
			}
		})
	);

	function buildFilterHref(params: {
		search?: string;
		category?: string;
		tag?: string;
		page?: number;
	}): string {
		const sp = new URLSearchParams();
		if (params.search) sp.set('q', params.search);
		if (params.category) sp.set('kategori', params.category);
		if (params.tag) sp.set('tag', params.tag);
		if (params.page && params.page > 1) sp.set('page', String(params.page));
		const qs = sp.toString();
		return qs ? `/blog?${qs}` : '/blog';
	}

	function handleSearchSubmit(event: SubmitEvent): void {
		event.preventDefault();
		goto(
			buildFilterHref({
				search: searchInput.trim() || undefined,
				category: data.filters.category || undefined
			})
		);
	}
</script>

<svelte:head>
	<title>{pageTitle}</title>
	<meta name="description" content={pageDescription} />
	<link rel="canonical" href={canonicalUrl} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={pageTitle} />
	<meta property="og:description" content={pageDescription} />
	<meta property="og:url" content={canonicalUrl} />
	<meta
		property="og:image"
		content={featuredPost?.coverImageUrl
			? featuredPost.coverImageUrl.startsWith('http')
				? featuredPost.coverImageUrl
				: `${data.origin}${featuredPost.coverImageUrl}`
			: `${data.origin}${data.settings.logoUrl || '/logo-adasewa.jpg'}`}
	/>
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={pageTitle} />
	<meta name="twitter:description" content={pageDescription} />
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	{@html `<script type="application/ld+json">${blogJsonLd}</script>`}
</svelte:head>

<div class="bg-surface pb-20 text-neutral-950 dark:bg-black dark:text-white">
	<!-- Hero Blog -->
	<section class="border-b border-neutral-200/80 pt-10 pb-12 sm:pt-14 sm:pb-16 dark:border-white/10">
		<div class="mx-auto max-w-6xl px-6">
			<div class="max-w-3xl">
				<span
					class="inline-flex rounded-full border border-neutral-200 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-neutral-700 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
				>
					Blog &amp; Panduan Sewa {data.settings.companyName}
				</span>
				<h1 class="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
					Tips Acara, Panduan Unit &amp; Inspirasi Kebutuhan Sewa.
				</h1>
				<p class="mt-4 text-base leading-relaxed text-neutral-600 sm:text-lg dark:text-neutral-400">
					Pelajari cara memilih proyektor, sound system, kamera, perlengkapan camping, hingga
					persiapan event yang hemat dan praktis bersama {data.settings.companyName}.
				</p>
			</div>

			<!-- Search & Filter Kategori -->
			<div class="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
				<form onsubmit={handleSearchSubmit} class="flex w-full max-w-md gap-2">
					<input
						type="search"
						bind:value={searchInput}
						placeholder="Cari artikel panduan atau topik..."
						class="flex-1 rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-[#0d0d10] dark:text-white dark:focus:border-white"
					/>
					<button
						type="submit"
						class="shrink-0 rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						Cari
					</button>
				</form>

				{#if data.categories.length > 0}
					<div class="flex flex-wrap gap-2">
						<a
							href="/blog"
							class="rounded-full px-3.5 py-1.5 text-xs font-bold transition {!data.filters.category &&
							!data.filters.tag
								? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
								: 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300 dark:hover:border-white'}"
						>
							Semua Artikel
						</a>
						{#each data.categories as cat (cat.name)}
							<a
								href={buildFilterHref({ category: cat.name })}
								class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition {data.filters
									.category === cat.name
									? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
									: 'border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-950 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300 dark:hover:border-white'}"
							>
								{cat.name} ({cat.count})
							</a>
						{/each}
					</div>
				{/if}
			</div>

			{#if hasFilters}
				<div class="mt-4 flex flex-wrap items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
					<span>Menampilkan {data.pagination.total} artikel</span>
					{#if data.filters.search}
						<span class="rounded-full bg-white px-2.5 py-1 font-semibold text-neutral-900 dark:bg-white/10 dark:text-white">
							Kata kunci: "{data.filters.search}"
						</span>
					{/if}
					{#if data.filters.category}
						<span class="rounded-full bg-white px-2.5 py-1 font-semibold text-neutral-900 dark:bg-white/10 dark:text-white">
							Kategori: {data.filters.category}
						</span>
					{/if}
					{#if data.filters.tag}
						<span class="rounded-full bg-white px-2.5 py-1 font-semibold text-neutral-900 dark:bg-white/10 dark:text-white">
							Tag: #{data.filters.tag}
						</span>
					{/if}
					<a href="/blog" class="font-semibold text-emerald-700 underline dark:text-emerald-400">
						Reset filter
					</a>
				</div>
			{/if}
		</div>
	</section>

	<!-- Daftar Artikel -->
	<section class="pt-12">
		<div class="mx-auto max-w-6xl px-6">
			{#if data.posts.length === 0}
				<div
					class="rounded-[2.25rem] border border-neutral-200 bg-white p-12 text-center dark:border-white/15 dark:bg-[#0d0d10]"
				>
					<h2 class="text-xl font-bold text-neutral-950 dark:text-white">
						{hasFilters ? 'Artikel tidak ditemukan' : 'Belum ada artikel yang diterbitkan'}
					</h2>
					<p class="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
						{hasFilters
							? 'Coba kata kunci atau kategori lain, atau lihat katalog barang siap sewa kami.'
							: 'Artikel panduan & tips sewa segera hadir di sini. Sementara itu, silakan jelajahi katalog barang kami.'}
					</p>
					<div class="mt-6 flex flex-wrap justify-center gap-3">
						{#if hasFilters}
							<a
								href="/blog"
								class="rounded-full border border-neutral-300 px-5 py-2.5 text-sm font-bold text-neutral-900 dark:border-white/20 dark:text-white"
							>
								Lihat Semua Blog
							</a>
						{/if}
						<a
							href="/katalog"
							class="rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black"
						>
							Jelajahi Katalog Barang →
						</a>
					</div>
				</div>
			{:else}
				<!-- Featured Post Hero Card -->
				{#if featuredPost}
					<article
						class="group mb-10 grid overflow-hidden rounded-[2.25rem] border border-neutral-200 bg-white shadow-sm transition hover:border-neutral-400 lg:grid-cols-12 dark:border-white/15 dark:bg-[#0d0d10] dark:hover:border-white/35"
					>
						<a
							href={`/blog/${featuredPost.slug}`}
							class="relative block aspect-[16/10] overflow-hidden bg-surface lg:col-span-6 lg:aspect-auto lg:min-h-[340px] dark:bg-black"
						>
							{#if featuredPost.coverImageUrl}
								<img
									src={featuredPost.coverImageUrl}
									alt={featuredPost.coverImageAlt || featuredPost.title}
									class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
								/>
							{:else}
								<div
									class="flex h-full w-full items-center justify-center bg-gradient-to-br from-neutral-100 to-neutral-200 p-8 text-center dark:from-neutral-900 dark:to-neutral-800"
								>
									<span class="text-sm font-bold tracking-wide text-neutral-500 uppercase">
										{featuredPost.category}
									</span>
								</div>
							{/if}
						</a>

						<div class="flex flex-col justify-between p-7 sm:p-10 lg:col-span-6">
							<div>
								<div class="flex flex-wrap items-center gap-2">
									{#if featuredPost.isFeatured}
										<span
											class="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
										>
											Artikel Pilihan
										</span>
									{/if}
									<span
										class="rounded-full border border-neutral-200 bg-surface px-3 py-1 text-xs font-semibold text-neutral-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
									>
										{featuredPost.category}
									</span>
								</div>

								<h2 class="mt-4 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
									<a href={`/blog/${featuredPost.slug}`} class="transition hover:opacity-80">
										{featuredPost.title}
									</a>
								</h2>
								<p class="mt-3 line-clamp-3 text-sm leading-relaxed text-neutral-600 sm:text-base dark:text-neutral-400">
									{featuredPost.excerpt}
								</p>
							</div>

							<div class="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200/80 pt-5 dark:border-white/10">
								<div class="text-xs text-neutral-500 dark:text-neutral-400">
									<span class="font-semibold text-neutral-800 dark:text-neutral-200">
										{featuredPost.authorName}
									</span>
									<span> · </span>
									<span>{formatBlogDate(featuredPost.publishedAt ?? featuredPost.createdAt)}</span>
									<span> · </span>
									<span>{featuredPost.readingTimeMinutes} menit baca</span>
								</div>
								<a
									href={`/blog/${featuredPost.slug}`}
									class="inline-flex items-center gap-1 rounded-full bg-neutral-950 px-4 py-2 text-xs font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
								>
									Baca Artikel →
								</a>
							</div>
						</div>
					</article>
				{/if}

				<!-- Grid Artikel Lainnya -->
				{#if gridPosts.length > 0}
					<div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
						{#each gridPosts as post (post.id)}
							<article
								class="group flex flex-col overflow-hidden rounded-[2rem] border border-neutral-200 bg-white transition hover:border-neutral-400 hover:shadow-md dark:border-white/15 dark:bg-[#0d0d10] dark:hover:border-white/35"
							>
								<a
									href={`/blog/${post.slug}`}
									class="relative block aspect-[16/10] overflow-hidden bg-surface dark:bg-black"
								>
									{#if post.coverImageUrl}
										<img
											src={post.coverImageUrl}
											alt={post.coverImageAlt || post.title}
											loading="lazy"
											class="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
										/>
									{:else}
										<div
											class="flex h-full w-full items-center justify-center bg-gradient-to-br from-neutral-100 to-neutral-200 p-6 text-center dark:from-neutral-900 dark:to-neutral-800"
										>
											<span class="text-xs font-bold tracking-wide text-neutral-500 uppercase">
												{post.category}
											</span>
										</div>
									{/if}
								</a>

								<div class="flex flex-1 flex-col justify-between p-6">
									<div>
										<div class="flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
											<span
												class="rounded-full border border-neutral-200 bg-surface px-2.5 py-0.5 font-semibold text-neutral-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
											>
												{post.category}
											</span>
											<span>{post.readingTimeMinutes} mnt baca</span>
										</div>

										<h3 class="mt-3 line-clamp-2 text-lg font-bold tracking-tight text-neutral-950 dark:text-white">
											<a href={`/blog/${post.slug}`} class="transition hover:opacity-80">
												{post.title}
											</a>
										</h3>
										<p class="mt-2 line-clamp-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
											{post.excerpt}
										</p>
									</div>

									<div
										class="mt-5 flex items-center justify-between border-t border-neutral-200/80 pt-4 text-xs text-neutral-500 dark:border-white/10 dark:text-neutral-400"
									>
										<span>{formatBlogDate(post.publishedAt ?? post.createdAt)}</span>
										<a
											href={`/blog/${post.slug}`}
											class="font-bold text-neutral-950 transition group-hover:translate-x-0.5 dark:text-white"
										>
											Baca →
										</a>
									</div>
								</div>
							</article>
						{/each}
					</div>
				{/if}

				<!-- Pagination -->
				{#if data.pagination.totalPages > 1}
					<nav
						aria-label="Navigasi halaman blog"
						class="mt-12 flex items-center justify-center gap-2"
					>
						{#if data.pagination.page > 1}
							<a
								href={buildFilterHref({
									search: data.filters.search || undefined,
									category: data.filters.category || undefined,
									tag: data.filters.tag || undefined,
									page: data.pagination.page - 1
								})}
								class="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-900 transition hover:border-neutral-950 dark:border-white/20 dark:bg-white/[0.06] dark:text-white"
							>
								← Sebelumnya
							</a>
						{/if}

						<span class="px-3 text-sm font-medium text-neutral-600 dark:text-neutral-400">
							Halaman {data.pagination.page} dari {data.pagination.totalPages}
						</span>

						{#if data.pagination.page < data.pagination.totalPages}
							<a
								href={buildFilterHref({
									search: data.filters.search || undefined,
									category: data.filters.category || undefined,
									tag: data.filters.tag || undefined,
									page: data.pagination.page + 1
								})}
								class="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-semibold text-neutral-900 transition hover:border-neutral-950 dark:border-white/20 dark:bg-white/[0.06] dark:text-white"
							>
								Berikutnya →
							</a>
						{/if}
					</nav>
				{/if}
			{/if}
		</div>
	</section>
</div>
