<script lang="ts">
	import { refreshAll } from '$app/navigation';
	import ImageUploader from '#lib/components/admin/ImageUploader.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { CompanySettings } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { DEFAULT_MANUAL_PAYMENT } from '#lib/utils/orders';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let qrisMerchantName = $state('');
	let qrisImageKey = $state<string | null>(null);
	let qrisImageUrl = $state<string | null>(null);

	let bankName = $state('');
	let bankAccountNumber = $state('');
	let bankAccountHolder = $state('');

	let ewalletProvider = $state('');
	let ewalletNumber = $state('');
	let ewalletHolder = $state('');

	let whatsappNumber = $state('');
	let paymentNote = $state('');

	let saving = $state(false);
	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	$effect(() => {
		const mp = data.settings.socialLinks.manualPayment;
		qrisMerchantName =
			mp?.qrisMerchantName ??
			mp?.bankAccountHolder ??
			DEFAULT_MANUAL_PAYMENT.qrisMerchantName;
		qrisImageKey = mp?.qrisImageKey ?? null;
		qrisImageUrl = mp?.qrisImageUrl ?? null;

		bankName = mp?.bankName ?? DEFAULT_MANUAL_PAYMENT.bankName;
		bankAccountNumber = mp?.bankAccountNumber ?? DEFAULT_MANUAL_PAYMENT.bankAccountNumber;
		bankAccountHolder = mp?.bankAccountHolder ?? DEFAULT_MANUAL_PAYMENT.bankAccountHolder;

		ewalletProvider = mp?.ewalletProvider ?? DEFAULT_MANUAL_PAYMENT.ewalletProvider;
		ewalletNumber = mp?.ewalletNumber ?? DEFAULT_MANUAL_PAYMENT.ewalletNumber;
		ewalletHolder = mp?.ewalletHolder ?? DEFAULT_MANUAL_PAYMENT.ewalletHolder;

		whatsappNumber = mp?.whatsappNumber ?? '';
		paymentNote = mp?.paymentNote ?? DEFAULT_MANUAL_PAYMENT.paymentNote;
	});

	async function handleSave(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		saving = true;

		const s = data.settings;
		const payload = {
			companyName: s.companyName,
			tagline: s.tagline,
			aboutShort: s.aboutShort,
			aboutFull: s.aboutFull,
			vision: s.vision,
			mission: s.mission,
			email: s.email,
			phone: s.phone,
			address: s.address,
			logoKey: s.logoKey,
			logoUrl: s.logoUrl,
			imageKey: s.imageKey,
			imageUrl: s.imageUrl,
			socialLinks: {
				instagram: s.socialLinks.instagram ?? '',
				tiktok: s.socialLinks.tiktok ?? '',
				linkedin: s.socialLinks.linkedin ?? '',
				x: s.socialLinks.x ?? '',
				youtube: s.socialLinks.youtube ?? '',
				github: s.socialLinks.github ?? '',
				whatsapp: s.socialLinks.whatsapp ?? '',
				bookingForm: s.socialLinks.bookingForm ?? '',
				manualPayment: {
					bankName: bankName.trim(),
					bankAccountNumber: bankAccountNumber.trim(),
					bankAccountHolder: bankAccountHolder.trim(),
					ewalletProvider: ewalletProvider.trim(),
					ewalletNumber: ewalletNumber.trim(),
					ewalletHolder: ewalletHolder.trim(),
					qrisMerchantName: qrisMerchantName.trim(),
					qrisImageKey: qrisImageKey ?? null,
					qrisImageUrl: qrisImageUrl ?? null,
					whatsappNumber: whatsappNumber.trim(),
					paymentNote: paymentNote.trim()
				}
			},
			metaTitle: s.metaTitle,
			metaDescription: s.metaDescription
		};

		try {
			const response = await fetch('/api/settings', {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(payload)
			});

			const result = (await response.json()) as ApiResponse<CompanySettings>;
			if (!response.ok || !result.success) {
				toastVariant = 'error';
				toastMessage = result.message || 'Gagal menyimpan pengaturan pembayaran & QRIS.';
				return;
			}

			await refreshAll();
			toastVariant = 'success';
			toastMessage = 'Pengaturan pembayaran & QRIS berhasil disimpan!';
		} catch {
			toastVariant = 'error';
			toastMessage = 'Terjadi gangguan jaringan saat menyimpan pengaturan pembayaran.';
		} finally {
			saving = false;
		}
	}
</script>

<svelte:head>
	<title>Pembayaran &amp; QRIS — Admin {data.companyName}</title>
</svelte:head>

<form onsubmit={handleSave} class="space-y-8">
	<header class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
		<div>
			<span
				class="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold tracking-wide text-emerald-800 uppercase dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
			>
				Pembayaran Manual · Direct WhatsApp
			</span>
			<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
				Pembayaran &amp; Upload QRIS
			</h1>
			<p class="mt-1 text-sm text-neutral-500 dark:text-neutral-400">
				Unggah gambar QRIS pribadi, atur rekening bank, e-wallet, dan nomor WhatsApp verifikasi
				pembayaran. Data ini otomatis tampil ke pemesan saat checkout.
			</p>
		</div>

		<button
			type="submit"
			disabled={saving}
			class="inline-flex items-center justify-center rounded-full bg-neutral-950 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
		>
			{saving ? 'Menyimpan...' : 'Simpan Pengaturan Pembayaran'}
		</button>
	</header>

	<!-- Upload QRIS + Live Preview -->
	<div class="grid gap-6 lg:grid-cols-12">
		<section
			class="space-y-5 rounded-[2.25rem] border border-emerald-200/90 bg-white p-6 shadow-sm sm:p-8 lg:col-span-7 dark:border-emerald-400/25 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div>
				<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
					1. Kode QRIS Pembayaran
				</h2>
				<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
					Unggah foto/gambar QRIS resmi Anda (PNG/JPG/WebP). Gambar ini akan langsung muncul saat
					customer memilih metode pembayaran <strong>QRIS</strong> di halaman checkout &amp; detail
					pesanan.
				</p>
			</div>

			<div>
				<label
					for="pay-qris-merchant"
					class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
				>
					Nama Merchant / Penerima QRIS
				</label>
				<input
					id="pay-qris-merchant"
					type="text"
					bind:value={qrisMerchantName}
					placeholder="Contoh: ADASEWA / Nama Toko QRIS Anda"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>

			<ImageUploader
				label="Gambar QRIS Pembayaran (Cloudflare R2)"
				folder="settings"
				previewMode="contain"
				imageKey={qrisImageKey}
				imageUrl={qrisImageUrl}
				hint="Unggah gambar QRIS utuh (PNG/JPG/WebP, maks. 5 MB) agar mudah di-scan customer"
				onChange={(val) => {
					qrisImageKey = val.imageKey;
					qrisImageUrl = val.imageUrl;
				}}
			/>

			<p class="text-xs text-neutral-500 dark:text-neutral-400">
				Setelah mengunggah atau mengganti gambar QRIS, jangan lupa klik tombol
				<strong class="text-neutral-950 dark:text-white">Simpan Pengaturan Pembayaran</strong>.
			</p>
		</section>

		<!-- Pratinjau Tampilan Customer -->
		<aside
			class="flex flex-col justify-between rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm lg:col-span-5 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
		>
			<div>
				<p class="text-xs font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
					Pratinjau di Halaman Checkout Customer
				</p>
				<h3 class="mt-1 text-base font-bold text-neutral-950 dark:text-white">
					Tampilan Saat Customer Pilih QRIS
				</h3>

				<div
					class="mt-4 rounded-[1.5rem] border border-neutral-200 bg-surface p-4 text-center dark:border-white/15 dark:bg-black"
				>
					{#if qrisImageUrl}
						<div class="mx-auto inline-block rounded-2xl border border-neutral-200 bg-white p-3">
							<img
								src={qrisImageUrl}
								alt="Pratinjau QRIS Pembayaran"
								class="mx-auto max-h-60 w-auto max-w-full rounded-lg object-contain"
							/>
						</div>
						<p class="mt-3 text-xs font-bold text-neutral-950 dark:text-white">
							{qrisMerchantName || data.settings.companyName}
						</p>
						<p class="mt-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
							Scan dari BCA Mobile, Livin, BRImo, GoPay, OVO, DANA, ShopeePay
						</p>
					{:else}
						<div class="py-10">
							<p class="text-sm font-bold text-neutral-700 dark:text-neutral-300">
								Belum ada gambar QRIS diunggah
							</p>
							<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
								Unggah gambar QRIS di sebelah kiri agar langsung muncul saat pemesan memilih bayar
								via QRIS.
							</p>
						</div>
					{/if}
				</div>
			</div>

			<div
				class="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200"
			>
				Customer bisa langsung <strong>scan QRIS</strong> atau klik
				<strong>Unduh / Simpan QRIS</strong>, lalu melampirkan bukti pembayaran di WhatsApp Admin
				untuk diverifikasi di menu
				<a href="/portal-asw/orders?tab=needs_verification" class="font-bold underline"
					>Transaksi &amp; Pengembalian</a
				>.
			</div>
		</aside>
	</div>

	<!-- Transfer Bank & E-Wallet -->
	<section
		class="space-y-5 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
			2. Rekening Transfer Bank &amp; E-Wallet
		</h2>

		<div class="grid gap-4 sm:grid-cols-3">
			<div>
				<label for="pay-bank" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nama Bank
				</label>
				<input
					id="pay-bank"
					type="text"
					bind:value={bankName}
					placeholder="Contoh: BCA / Mandiri / BRI"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="pay-norek" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nomor Rekening
				</label>
				<input
					id="pay-norek"
					type="text"
					bind:value={bankAccountNumber}
					placeholder="Contoh: 8820-1234-56"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="pay-an" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Atas Nama Rekening
				</label>
				<input
					id="pay-an"
					type="text"
					bind:value={bankAccountHolder}
					placeholder="Contoh: Adasewa Indonesia"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
		</div>

		<div class="grid gap-4 sm:grid-cols-3">
			<div>
				<label for="pay-ewp" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					E-Wallet / Dompet Digital
				</label>
				<input
					id="pay-ewp"
					type="text"
					bind:value={ewalletProvider}
					placeholder="GoPay / OVO / DANA / ShopeePay"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="pay-ewnum" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nomor E-Wallet
				</label>
				<input
					id="pay-ewnum"
					type="text"
					bind:value={ewalletNumber}
					placeholder="Contoh: 0857-7713-9748"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
			<div>
				<label for="pay-ewan" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Atas Nama E-Wallet
				</label>
				<input
					id="pay-ewan"
					type="text"
					bind:value={ewalletHolder}
					placeholder="Contoh: ADASEWA"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
			</div>
		</div>
	</section>

	<!-- WhatsApp Konfirmasi & Catatan -->
	<section
		class="space-y-5 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
	>
		<h2 class="text-base font-bold tracking-tight text-neutral-950 dark:text-white">
			3. Nomor WhatsApp Verifikasi &amp; Catatan Instruksi
		</h2>

		<div class="grid gap-4 md:grid-cols-2">
			<div>
				<label for="pay-wa" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Nomor WhatsApp Khusus Verifikasi Pembayaran (Opsional)
				</label>
				<input
					id="pay-wa"
					type="text"
					bind:value={whatsappNumber}
					placeholder="Kosongkan untuk pakai WA Cabang / WA Pusat (mis: 6285777139748)"
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 font-mono text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				/>
				<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
					Jika diisi, seluruh pesan Direct WhatsApp pembayaran dari semua cabang akan diarahkan ke
					nomor ini.
				</p>
			</div>

			<div>
				<label for="pay-note" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
					Catatan Instruksi Pembayaran
				</label>
				<textarea
					id="pay-note"
					rows="3"
					bind:value={paymentNote}
					placeholder="Instruksi lampirkan bukti bayar di WhatsApp..."
					class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-2.5 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
				></textarea>
			</div>
		</div>
	</section>
</form>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
