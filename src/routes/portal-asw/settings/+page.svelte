<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import ImageUploader from '#lib/components/admin/ImageUploader.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type {
		CmsDeliveryRegion,
		CmsFaqItem,
		CmsRentalStep,
		CmsRentalTerm,
		CompanySettings
	} from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { resolveCmsConfig } from '#lib/utils/cms';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let companyName = $state('');
	let tagline = $state('');
	let aboutShort = $state('');
	let aboutFull = $state('');
	let vision = $state('');
	let mission = $state('');
	let email = $state('');
	let phone = $state('');
	let address = $state('');
	let logoKey = $state<string | null>(null);
	let logoUrl = $state<string | null>(null);
	let imageKey = $state<string | null>(null);
	let imageUrl = $state<string | null>(null);
	let instagram = $state('');
	let tiktok = $state('');
	let linkedin = $state('');
	let x = $state('');
	let youtube = $state('');
	let github = $state('');
	let whatsapp = $state('');
	let bookingForm = $state('');
	let mpBankName = $state('');
	let mpBankAccountNumber = $state('');
	let mpBankAccountHolder = $state('');
	let mpEwalletProvider = $state('');
	let mpEwalletNumber = $state('');
	let mpEwalletHolder = $state('');
	let mpQrisMerchantName = $state('');
	let mpQrisImageKey = $state<string | null>(null);
	let mpQrisImageUrl = $state<string | null>(null);
	let mpWhatsappNumber = $state('');
	let mpPaymentNote = $state('');
	let metaTitle = $state('');
	let metaDescription = $state('');

	// Konten Dinamis CMS (Beranda & Operasional)
	let deliveryRegionsText = $state('');
	let popularSearchesText = $state('');
	let infoSourcesText = $state('');
	let rentalSteps = $state<CmsRentalStep[]>([]);
	let rentalTerms = $state<CmsRentalTerm[]>([]);
	let faqs = $state<CmsFaqItem[]>([]);

	let saving = $state(false);
	let fieldErrors = $state<Record<string, string[]>>({});
	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	$effect(() => {
		const s = data.settings;
		companyName = s.companyName;
		tagline = s.tagline;
		aboutShort = s.aboutShort;
		aboutFull = s.aboutFull;
		vision = s.vision ?? '';
		mission = s.mission ?? '';
		email = s.email;
		phone = s.phone ?? '';
		address = s.address ?? '';
		logoKey = s.logoKey;
		logoUrl = s.logoUrl;
		imageKey = s.imageKey;
		imageUrl = s.imageUrl;
		instagram = s.socialLinks.instagram ?? '';
		tiktok = s.socialLinks.tiktok ?? '';
		linkedin = s.socialLinks.linkedin ?? '';
		x = s.socialLinks.x ?? '';
		youtube = s.socialLinks.youtube ?? '';
		github = s.socialLinks.github ?? '';
		whatsapp = s.socialLinks.whatsapp ?? '';
		bookingForm = s.socialLinks.bookingForm ?? '';
		const mp = s.socialLinks.manualPayment;
		mpBankName = mp?.bankName ?? '';
		mpBankAccountNumber = mp?.bankAccountNumber ?? '';
		mpBankAccountHolder = mp?.bankAccountHolder ?? '';
		mpEwalletProvider = mp?.ewalletProvider ?? '';
		mpEwalletNumber = mp?.ewalletNumber ?? '';
		mpEwalletHolder = mp?.ewalletHolder ?? '';
		mpQrisMerchantName = mp?.qrisMerchantName ?? mp?.bankAccountHolder ?? '';
		mpQrisImageKey = mp?.qrisImageKey ?? null;
		mpQrisImageUrl = mp?.qrisImageUrl ?? null;
		mpWhatsappNumber = mp?.whatsappNumber ?? '';
		mpPaymentNote = mp?.paymentNote ?? '';
		metaTitle = s.metaTitle ?? '';
		metaDescription = s.metaDescription ?? '';

		const cms = resolveCmsConfig(s);
		deliveryRegionsText = cms.deliveryRegions.map((r) => `${r.label} | ${r.areas}`).join('\n');
		popularSearchesText = cms.popularSearches.join(', ');
		infoSourcesText = cms.infoSources.join(', ');
		rentalSteps = cms.rentalSteps.map((step) => ({ ...step }));
		rentalTerms = cms.rentalTerms.map((term) => ({ ...term }));
		faqs = cms.faqs.map((faq) => ({ ...faq }));
	});

	function parseDeliveryRegions(raw: string): CmsDeliveryRegion[] {
		return raw
			.split('\n')
			.map((line) => line.trim())
			.filter((line) => line.length > 0)
			.map((line) => {
				const parts = line.split('|');
				const label = (parts[0] ?? '').trim();
				const areas = parts.slice(1).join('|').trim() || label;
				return { value: label, label, areas };
			})
			.filter((r) => r.label.length >= 2);
	}

	function parseCsvList(raw: string): string[] {
		return raw
			.split(/[,\n]/)
			.map((item) => item.trim())
			.filter((item) => item.length > 0);
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		saving = true;
		fieldErrors = {};

		const payload = {
			companyName: companyName.trim(),
			tagline: tagline.trim(),
			aboutShort: aboutShort.trim(),
			aboutFull: aboutFull.trim(),
			vision: vision.trim() || null,
			mission: mission.trim() || null,
			email: email.trim(),
			phone: phone.trim() || null,
			address: address.trim() || null,
			logoKey,
			logoUrl,
			imageKey,
			imageUrl,
			socialLinks: {
				instagram: instagram.trim(),
				tiktok: tiktok.trim(),
				linkedin: linkedin.trim(),
				x: x.trim(),
				youtube: youtube.trim(),
				github: github.trim(),
				whatsapp: whatsapp.trim(),
				bookingForm: bookingForm.trim(),
				manualPayment: {
					bankName: mpBankName.trim(),
					bankAccountNumber: mpBankAccountNumber.trim(),
					bankAccountHolder: mpBankAccountHolder.trim(),
					ewalletProvider: mpEwalletProvider.trim(),
					ewalletNumber: mpEwalletNumber.trim(),
					ewalletHolder: mpEwalletHolder.trim(),
					qrisMerchantName: mpQrisMerchantName.trim(),
					qrisImageKey: mpQrisImageKey ?? null,
					qrisImageUrl: mpQrisImageUrl ?? null,
					whatsappNumber: mpWhatsappNumber.trim(),
					paymentNote: mpPaymentNote.trim()
				}
			},
			cmsConfig: {
				...(data.settings.cmsConfig ?? {}),
				deliveryRegions: parseDeliveryRegions(deliveryRegionsText),
				popularSearches: parseCsvList(popularSearchesText),
				infoSources: parseCsvList(infoSourcesText),
				rentalSteps: rentalSteps
					.map((st, i) => ({
						num: st.num.trim() || String(i + 1).padStart(2, '0'),
						title: st.title.trim(),
						desc: st.desc.trim()
					}))
					.filter((st) => st.title.length >= 2 && st.desc.length >= 3),
				rentalTerms: rentalTerms
					.map((t) => ({
						title: t.title.trim(),
						desc: t.desc.trim()
					}))
					.filter((t) => t.title.length >= 2 && t.desc.length >= 3),
				faqs: faqs
					.map((f) => ({
						q: f.q.trim(),
						a: f.a.trim()
					}))
					.filter((f) => f.q.length >= 5 && f.a.length >= 5)
			},
			metaTitle: metaTitle.trim() || null,
			metaDescription: metaDescription.trim() || null
		};

		try {
			const response = await fetch('/api/settings', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			const result = (await response.json()) as ApiResponse<CompanySettings>;

			if (!response.ok || !result.success) {
				fieldErrors = result.errors ?? {};
				toastVariant = 'error';
				toastMessage = result.message || 'Gagal menyimpan pengaturan perusahaan.';
				return;
			}

			await refreshAll();
			toastVariant = 'success';
			toastMessage = 'Pengaturan perusahaan berhasil disimpan.';
		} catch {
			toastVariant = 'error';
			toastMessage = 'Terjadi gangguan jaringan saat menyimpan pengaturan.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head>
	<title>Pengaturan Perusahaan — Admin {data.companyName}</title>
</svelte:head>

<form onsubmit={handleSubmit} class="space-y-8">
	<header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-neutral-200 bg-surface px-3 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
			>
				Konfigurasi
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				Pengaturan Perusahaan
			</h1>
			<p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
				Atur identitas brand, profil tentang kami, media R2, kontak pusat, dan SEO.
			</p>
		</div>

		<button
			type="submit"
			disabled={saving}
			class="inline-flex items-center justify-center rounded-full bg-neutral-950 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
		>
			{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
		</button>
	</header>

	<!-- Identitas & Media -->
	<section
		class="space-y-5 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
			Identitas &amp; Visual
		</h2>

		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label for="st-name" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nama Perusahaan *
				</label>
				<input
					id="st-name"
					type="text"
					required
					bind:value={companyName}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
				{#if fieldErrors.companyName?.[0]}
					<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.companyName[0]}</p>
				{/if}
			</div>

			<div>
				<label for="st-tagline" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Tagline *
				</label>
				<input
					id="st-tagline"
					type="text"
					required
					bind:value={tagline}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
				{#if fieldErrors.tagline?.[0]}
					<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.tagline[0]}</p>
				{/if}
			</div>
		</div>

		<div class="grid gap-6 md:grid-cols-2">
			<ImageUploader
				label="Logo Perusahaan (R2)"
				folder="settings"
				imageKey={logoKey}
				imageUrl={logoUrl}
				hint="Disarankan rasio 1:1 (PNG/WebP/JPG bulat)"
				onChange={(val) => {
					logoKey = val.imageKey;
					logoUrl = val.imageUrl;
				}}
			/>

			<ImageUploader
				label="Gambar Hero / Profil (R2)"
				folder="settings"
				{imageKey}
				{imageUrl}
				hint="Disarankan rasio landscape 16:9 atau 21:9"
				onChange={(val) => {
					imageKey = val.imageKey;
					imageUrl = val.imageUrl;
				}}
			/>
		</div>
	</section>

	<!-- Profil, Visi & Misi -->
	<section
		class="space-y-5 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
			Tentang, Visi &amp; Misi
		</h2>

		<div>
			<label for="st-about-short" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Ringkasan Tentang Perusahaan (Beranda) *
			</label>
			<textarea
				id="st-about-short"
				rows="3"
				required
				bind:value={aboutShort}
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			></textarea>
			{#if fieldErrors.aboutShort?.[0]}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.aboutShort[0]}</p>
			{/if}
		</div>

		<div>
			<label for="st-about-full" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Profil Lengkap (Halaman Tentang) *
			</label>
			<textarea
				id="st-about-full"
				rows="6"
				required
				bind:value={aboutFull}
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			></textarea>
			{#if fieldErrors.aboutFull?.[0]}
				<p class="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.aboutFull[0]}</p>
			{/if}
		</div>

		<div class="grid gap-4 md:grid-cols-2">
			<div>
				<label for="st-vision" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Visi
				</label>
				<textarea
					id="st-vision"
					rows="3"
					bind:value={vision}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>

			<div>
				<label for="st-mission" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Misi
				</label>
				<textarea
					id="st-mission"
					rows="3"
					bind:value={mission}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>
		</div>
	</section>

	<!-- Kontak & Media Sosial -->
	<section
		class="space-y-5 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
			Kontak &amp; Media Sosial
		</h2>

		<div class="grid gap-4 sm:grid-cols-2">
			<div>
				<label for="st-email" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Email *
				</label>
				<input
					id="st-email"
					type="email"
					required
					bind:value={email}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-phone" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Telepon
				</label>
				<input
					id="st-phone"
					type="text"
					bind:value={phone}
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				/>
			</div>
		</div>

		<div>
			<label for="st-address" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Alamat Kantor / Jangkauan
			</label>
			<textarea
				id="st-address"
				rows="2"
				bind:value={address}
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			></textarea>
		</div>

		<div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
			<div>
				<label for="st-ig" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Instagram URL
				</label>
				<input
					id="st-ig"
					type="url"
					bind:value={instagram}
					placeholder="https://instagram.com/..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-li" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					LinkedIn URL
				</label>
				<input
					id="st-li"
					type="url"
					bind:value={linkedin}
					placeholder="https://linkedin.com/company/..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-gh" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					GitHub URL
				</label>
				<input
					id="st-gh"
					type="url"
					bind:value={github}
					placeholder="https://github.com/..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-x" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					X / Twitter URL
				</label>
				<input
					id="st-x"
					type="url"
					bind:value={x}
					placeholder="https://x.com/..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-yt" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					YouTube URL
				</label>
				<input
					id="st-yt"
					type="url"
					bind:value={youtube}
					placeholder="https://youtube.com/..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-wa" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					WhatsApp URL
				</label>
				<input
					id="st-wa"
					type="url"
					bind:value={whatsapp}
					placeholder="https://wa.me/62..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-tiktok" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					TikTok URL
				</label>
				<input
					id="st-tiktok"
					type="url"
					bind:value={tiktok}
					placeholder="https://tiktok.com/@..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div class="sm:col-span-2">
				<label for="st-form" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Link Form Pemesanan (Google Form / Checkout)
				</label>
				<input
					id="st-form"
					type="url"
					bind:value={bookingForm}
					placeholder="https://docs.google.com/forms/..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
		</div>
	</section>

	<!-- Pembayaran Manual & Direct WhatsApp -->
	<section
		class="space-y-5 rounded-[2.25rem] border border-emerald-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-emerald-400/25 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<div>
				<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
					Pembayaran Manual &amp; Direct WhatsApp
				</h2>
				<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
					Data rekening &amp; e-wallet ini otomatis ditampilkan di halaman checkout, detail pesanan,
					invoice, dan disertakan pada pesan Direct WhatsApp pemesan.
				</p>
			</div>
			<span
				class="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
			>
				Aktif Sementara (Non-PG)
			</span>
		</div>

		<div class="grid gap-4 sm:grid-cols-3">
			<div>
				<label for="st-mp-bank" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nama Bank
				</label>
				<input
					id="st-mp-bank"
					type="text"
					bind:value={mpBankName}
					placeholder="Contoh: BCA / Mandiri / BRI"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-mp-norek" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nomor Rekening
				</label>
				<input
					id="st-mp-norek"
					type="text"
					bind:value={mpBankAccountNumber}
					placeholder="Contoh: 8820-1234-56"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-mp-an" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Atas Nama Rekening
				</label>
				<input
					id="st-mp-an"
					type="text"
					bind:value={mpBankAccountHolder}
					placeholder="Contoh: Adasewa Indonesia"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
		</div>

		<div class="grid gap-4 sm:grid-cols-3">
			<div>
				<label for="st-mp-ewp" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					E-Wallet / Dompet Digital
				</label>
				<input
					id="st-mp-ewp"
					type="text"
					bind:value={mpEwalletProvider}
					placeholder="GoPay / OVO / DANA / ShopeePay"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-mp-ewnum" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nomor E-Wallet
				</label>
				<input
					id="st-mp-ewnum"
					type="text"
					bind:value={mpEwalletNumber}
					placeholder="Contoh: 0857-7713-9748"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="st-mp-ewan" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Atas Nama E-Wallet
				</label>
				<input
					id="st-mp-ewan"
					type="text"
					bind:value={mpEwalletHolder}
					placeholder="Contoh: ADASEWA"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
		</div>

		<div class="grid gap-5 border-t border-neutral-200/80 pt-5 md:grid-cols-2 dark:border-white/10">
			<div class="space-y-4">
				<div>
					<label
						for="st-mp-qris-name"
						class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
					>
						Nama Merchant QRIS
					</label>
					<input
						id="st-mp-qris-name"
						type="text"
						bind:value={mpQrisMerchantName}
						placeholder="Contoh: Nama Usaha / Merchant QRIS"
						class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
					/>
				</div>
				<p class="text-xs text-neutral-500 dark:text-neutral-400">
					Anda juga dapat mengelola upload QRIS beserta pratinjaunya secara khusus di menu
					<a href="/portal-asw/payment" class="font-bold text-emerald-700 underline dark:text-emerald-300"
						>Pembayaran &amp; QRIS</a
					>.
				</p>
			</div>

			<ImageUploader
				label="Gambar QRIS Pembayaran (R2)"
				folder="settings"
				previewMode="contain"
				imageKey={mpQrisImageKey}
				imageUrl={mpQrisImageUrl}
				hint="Unggah gambar QRIS utuh (PNG/JPG/WebP, maks. 5 MB)"
				onChange={(val) => {
					mpQrisImageKey = val.imageKey;
					mpQrisImageUrl = val.imageUrl;
				}}
			/>
		</div>

		<div class="grid gap-4 md:grid-cols-2">
			<div>
				<label for="st-mp-wa" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nomor WhatsApp Khusus Verifikasi Pembayaran (Opsional)
				</label>
				<input
					id="st-mp-wa"
					type="text"
					bind:value={mpWhatsappNumber}
					placeholder="Kosongkan untuk pakai WA Cabang / WA Pusat (mis: 6285777139748)"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
				<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
					Jika diisi, semua bukti bayar Direct WhatsApp akan diarahkan terpusat ke nomor ini.
				</p>
			</div>

			<div>
				<label for="st-mp-note" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Catatan Instruksi Pembayaran
				</label>
				<textarea
					id="st-mp-note"
					rows="2"
					bind:value={mpPaymentNote}
					placeholder="Instruksi lampirkan bukti bayar di WhatsApp..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				></textarea>
			</div>
		</div>
	</section>

	<!-- Konten Dinamis Beranda & Operasional (Database CMS) -->
	<section
		class="space-y-6 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<div>
			<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
				Konten Dinamis Beranda &amp; Operasional (CMS)
			</h2>
			<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
				Kelola wilayah delivery, pencarian populer, sumber info checkout, langkah cara sewa,
				ketentuan layanan, dan daftar FAQ yang tampil di website publik.
			</p>
		</div>

		<div class="grid gap-4 md:grid-cols-2">
			<div class="md:col-span-2">
				<label
					for="st-cms-regions"
					class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
				>
					Wilayah Pengiriman Delivery (1 baris = Nama Wilayah | Area Cakupan)
				</label>
				<textarea
					id="st-cms-regions"
					rows="4"
					bind:value={deliveryRegionsText}
					placeholder="DKI Jakarta | Jakarta Pusat, Selatan, Barat, Timur & Utara"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>

			<div>
				<label
					for="st-cms-searches"
					class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
				>
					Kata Kunci Pencarian Populer Beranda (pisahkan koma)
				</label>
				<textarea
					id="st-cms-searches"
					rows="2"
					bind:value={popularSearchesText}
					placeholder="Proyektor, Sound System, Laptop ROG, Tenda"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>

			<div>
				<label
					for="st-cms-sources"
					class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
				>
					Pilihan Sumber Info di Checkout (pisahkan koma)
				</label>
				<textarea
					id="st-cms-sources"
					rows="2"
					bind:value={infoSourcesText}
					placeholder="Instagram, TikTok, Google, Teman, Kios"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
				></textarea>
			</div>
		</div>

		<!-- Langkah Cara Sewa -->
		<div class="space-y-3 border-t border-neutral-200/80 pt-5 dark:border-white/10">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-sm font-bold text-neutral-950 dark:text-white">
					Alur / Langkah Cara Sewa ({rentalSteps.length})
				</h3>
				<button
					type="button"
					onclick={() =>
						(rentalSteps = [
							...rentalSteps,
							{ num: String(rentalSteps.length + 1).padStart(2, '0'), title: '', desc: '' }
						])}
					class="rounded-full border border-neutral-300 px-3.5 py-1 text-xs font-bold text-neutral-800 hover:border-neutral-950 dark:border-white/20 dark:text-white"
				>
					+ Tambah Langkah
				</button>
			</div>
			<div class="space-y-2.5">
				{#each rentalSteps as step, idx (idx)}
					<div class="grid gap-2.5 rounded-2xl border border-neutral-200 bg-surface p-3.5 sm:grid-cols-12 dark:border-white/15 dark:bg-black/60">
						<input
							type="text"
							bind:value={step.num}
							placeholder="01"
							class="rounded-xl border border-neutral-300 bg-white px-3 py-2 font-mono text-xs font-bold text-neutral-950 sm:col-span-2 dark:border-white/20 dark:bg-black dark:text-white"
						/>
						<input
							type="text"
							bind:value={step.title}
							placeholder="Judul langkah"
							class="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-950 sm:col-span-4 dark:border-white/20 dark:bg-black dark:text-white"
						/>
						<input
							type="text"
							bind:value={step.desc}
							placeholder="Deskripsi singkat langkah..."
							class="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 sm:col-span-5 dark:border-white/20 dark:bg-black dark:text-white"
						/>
						<button
							type="button"
							onclick={() => (rentalSteps = rentalSteps.filter((_, i) => i !== idx))}
							class="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 sm:col-span-1 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300"
						>
							×
						</button>
					</div>
				{/each}
			</div>
		</div>

		<!-- Ketentuan & Jaminan Kualitas -->
		<div class="space-y-3 border-t border-neutral-200/80 pt-5 dark:border-white/10">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-sm font-bold text-neutral-950 dark:text-white">
					Ketentuan &amp; Jaminan Kualitas ({rentalTerms.length})
				</h3>
				<button
					type="button"
					onclick={() => (rentalTerms = [...rentalTerms, { title: '', desc: '' }])}
					class="rounded-full border border-neutral-300 px-3.5 py-1 text-xs font-bold text-neutral-800 hover:border-neutral-950 dark:border-white/20 dark:text-white"
				>
					+ Tambah Ketentuan
				</button>
			</div>
			<div class="space-y-2.5">
				{#each rentalTerms as term, idx (idx)}
					<div class="grid gap-2.5 rounded-2xl border border-neutral-200 bg-surface p-3.5 sm:grid-cols-12 dark:border-white/15 dark:bg-black/60">
						<input
							type="text"
							bind:value={term.title}
							placeholder="Judul poin ketentuan:"
							class="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-950 sm:col-span-4 dark:border-white/20 dark:bg-black dark:text-white"
						/>
						<input
							type="text"
							bind:value={term.desc}
							placeholder="Penjelasan ketentuan..."
							class="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 sm:col-span-7 dark:border-white/20 dark:bg-black dark:text-white"
						/>
						<button
							type="button"
							onclick={() => (rentalTerms = rentalTerms.filter((_, i) => i !== idx))}
							class="rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 sm:col-span-1 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300"
						>
							×
						</button>
					</div>
				{/each}
			</div>
		</div>

		<!-- Daftar FAQ Beranda -->
		<div class="space-y-3 border-t border-neutral-200/80 pt-5 dark:border-white/10">
			<div class="flex items-center justify-between gap-2">
				<h3 class="text-sm font-bold text-neutral-950 dark:text-white">
					FAQ Beranda ({faqs.length})
				</h3>
				<button
					type="button"
					onclick={() => (faqs = [...faqs, { q: '', a: '' }])}
					class="rounded-full border border-neutral-300 px-3.5 py-1 text-xs font-bold text-neutral-800 hover:border-neutral-950 dark:border-white/20 dark:text-white"
				>
					+ Tambah FAQ
				</button>
			</div>
			<div class="space-y-3">
				{#each faqs as faq, idx (idx)}
					<div class="space-y-2 rounded-2xl border border-neutral-200 bg-surface p-3.5 dark:border-white/15 dark:bg-black/60">
						<div class="flex items-center gap-2">
							<input
								type="text"
								bind:value={faq.q}
								placeholder="Pertanyaan FAQ..."
								class="flex-1 rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-950 dark:border-white/20 dark:bg-black dark:text-white"
							/>
							<button
								type="button"
								onclick={() => (faqs = faqs.filter((_, i) => i !== idx))}
								class="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-100 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300"
							>
								Hapus
							</button>
						</div>
						<textarea
							rows="2"
							bind:value={faq.a}
							placeholder="Jawaban FAQ..."
							class="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs text-neutral-950 dark:border-white/20 dark:bg-black dark:text-white"
						></textarea>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- SEO -->
	<section
		class="space-y-4 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
			SEO Metadata
		</h2>

		<div>
			<label for="st-meta-title" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Meta Title
			</label>
			<input
				id="st-meta-title"
				type="text"
				bind:value={metaTitle}
				placeholder="ADASEWA — Pusat Sewa Barang Terlengkap"
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
			/>
		</div>

		<div>
			<label for="st-meta-desc" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
				Meta Description
			</label>
			<textarea
				id="st-meta-desc"
				rows="2"
				bind:value={metaDescription}
				class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
			></textarea>
		</div>
	</section>
</form>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
