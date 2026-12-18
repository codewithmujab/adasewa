<script lang="ts">
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import type { Branch, CompanySettings } from '#lib/server/db/schema';
	import { buildWhatsAppUrl } from '#lib/utils/catalog';
	import { resolveCmsConfig, type ResolvedCmsConfig } from '#lib/utils/cms';

	interface FooterCategory {
		id: string;
		name: string;
		slug: string;
	}

	interface Props {
		settings: CompanySettings;
		branches?: Branch[];
		categories?: FooterCategory[];
		cmsConfig?: ResolvedCmsConfig;
	}

	let { settings, branches = [], categories = [], cmsConfig }: Props = $props();

	const currentYear = new Date().getFullYear();

	let resolvedCms = $derived(cmsConfig ?? resolveCmsConfig(settings));
	let whatsappUrl = $derived(
		buildWhatsAppUrl(
			settings,
			`Halo ${settings.companyName}, saya ingin menanyakan ketersediaan dan informasi penyewaan barang.`
		)
	);

	let branchSummaryText = $derived(
		branches.length > 0
			? branches.map((b) => b.name).join(' · ')
			: settings.address || settings.companyName
	);

	let socialEntries = $derived.by(() => {
		const entries: Array<{ label: string; href: string }> = [];
		const links = settings.socialLinks;
		if (links.instagram) entries.push({ label: 'Instagram', href: links.instagram });
		if (links.tiktok) entries.push({ label: 'TikTok', href: links.tiktok });
		if (links.youtube) entries.push({ label: 'YouTube', href: links.youtube });
		if (links.linkedin) entries.push({ label: 'LinkedIn', href: links.linkedin });
		if (links.x) entries.push({ label: 'X', href: links.x });
		if (links.github) entries.push({ label: 'GitHub', href: links.github });
		if (links.whatsapp) entries.push({ label: 'WhatsApp', href: whatsappUrl });
		return entries;
	});
</script>

<footer
	class="border-t border-neutral-200/80 bg-surface text-neutral-600 dark:border-white/15 dark:bg-black dark:text-neutral-300"
>
	<div class="mx-auto max-w-6xl px-6 py-16">
		<div
			class="grid gap-10 rounded-[2.5rem] border border-neutral-200/90 bg-white p-8 shadow-sm sm:p-12 md:grid-cols-12 dark:border-white/15 dark:bg-[#0a0a0d] dark:shadow-none"
		>
			<div class="md:col-span-4">
				<div class="flex items-center gap-3">
					<img
						src={settings.logoUrl || '/logo-adasewa.jpg'}
						alt={settings.companyName}
						class="h-10 w-10 rounded-full object-cover ring-1 ring-neutral-200 dark:ring-2 dark:ring-white/25"
					/>
					<span class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
						{settings.companyName}
					</span>
				</div>
				<p class="mt-4 max-w-sm text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
					{settings.tagline}
				</p>
				<div class="mt-5 flex flex-wrap gap-1.5">
					{#each resolvedCms.deliveryRegions as region (region.value)}
						<span
							class="rounded-full border border-neutral-200 bg-surface px-3 py-1 text-xs font-medium text-neutral-700 dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-200"
						>
							{region.label}
						</span>
					{/each}
				</div>
			</div>

			<div class="md:col-span-3">
				<h3 class="text-sm font-semibold text-neutral-950 dark:text-white">
					Kategori Populer
				</h3>
				<ul class="mt-4 space-y-2.5 text-sm text-neutral-600 dark:text-neutral-400">
					{#if categories.length > 0}
						{#each categories as cat (cat.id)}
							<li>
								<a
									href={`/katalog?kategori=${cat.slug}`}
									class="transition hover:text-neutral-950 dark:hover:text-white"
								>
									{cat.name}
								</a>
							</li>
						{/each}
					{:else}
						<li>
							<a href="/katalog" class="transition hover:text-neutral-950 dark:hover:text-white">
								Lihat Semua Katalog
							</a>
						</li>
					{/if}
				</ul>
			</div>

			<div class="md:col-span-2">
				<h3 class="text-sm font-semibold text-neutral-950 dark:text-white">
					Layanan Pemesan
				</h3>
				<ul class="mt-4 space-y-2.5 text-sm text-neutral-600 dark:text-neutral-400">
					<li>
						<a href="/katalog" class="transition hover:text-neutral-950 dark:hover:text-white">
							Katalog Barang
						</a>
					</li>
					<li>
						<a href="/blog" class="transition hover:text-neutral-950 dark:hover:text-white">
							Blog &amp; Panduan
						</a>
					</li>
					<li>
						<a href="/services" class="transition hover:text-neutral-950 dark:hover:text-white">
							Paket Layanan
						</a>
					</li>
					<li>
						<a href="/portfolios" class="transition hover:text-neutral-950 dark:hover:text-white">
							Dokumentasi Acara
						</a>
					</li>
					<li>
						<a href="/keranjang" class="transition hover:text-neutral-950 dark:hover:text-white">
							Keranjang Sewa
						</a>
					</li>
					<li>
						<a href="/akun" class="transition hover:text-neutral-950 dark:hover:text-white">
							Dashboard Pemesan
						</a>
					</li>
					<li>
						<a href="/about" class="transition hover:text-neutral-950 dark:hover:text-white">
							Tentang Kami
						</a>
					</li>
				</ul>
			</div>

			<div class="md:col-span-3">
				<h3 class="text-sm font-semibold text-neutral-950 dark:text-white">
					Bantuan &amp; Kontak
				</h3>
				<ul class="mt-4 space-y-2.5 text-sm text-neutral-600 dark:text-neutral-400">
					{#if settings.phone}
						<li>
							<a
								href={whatsappUrl}
								target="_blank"
								rel="noopener noreferrer"
								class="font-semibold text-neutral-950 transition hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400"
							>
								WhatsApp CS: {settings.phone}
							</a>
						</li>
					{/if}
					<li>
						<a
							href={`mailto:${settings.email}`}
							class="transition hover:text-neutral-950 dark:hover:text-white"
						>
							{settings.email}
						</a>
					</li>
				</ul>

				{#if socialEntries.length > 0}
					<div class="mt-5 flex flex-wrap gap-2">
						{#each socialEntries as item (item.label)}
							<a
								href={item.href}
								target="_blank"
								rel="noopener noreferrer"
								class="rounded-full border border-neutral-300 bg-surface px-3.5 py-1.5 text-xs font-semibold text-neutral-800 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
							>
								{item.label}
							</a>
						{/each}
					</div>
				{/if}
			</div>
		</div>

		<div
			class="mt-8 flex flex-col items-start justify-between gap-4 px-2 text-xs text-neutral-500 sm:flex-row sm:items-center"
		>
			<p>&copy; {currentYear} {settings.companyName}. Pusat Sewa Barang Terlengkap.</p>
			<div class="flex items-center gap-3">
				<p class="text-neutral-500">{branchSummaryText}</p>
				<ThemeToggle variant="pill" />
			</div>
		</div>
	</div>
</footer>
