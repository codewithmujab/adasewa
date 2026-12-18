<script lang="ts">
	import { page } from '$app/state';
	import InvoiceSheet from '#lib/components/invoice/InvoiceSheet.svelte';
	import Toast from '#lib/components/ui/Toast.svelte';
	import type { RentalOrder, RentalOrderItem } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { formatRupiah } from '#lib/utils/catalog';
	import {
		buildOrderPaymentWhatsAppMessage,
		buildOrderPaymentWhatsAppUrl,
		formatDateId,
		formatDateTimeId,
		getOrderStatusMeta,
		getPaymentDestinationInfo,
		getPaymentInstruction,
		getPaymentMethodInfo,
		getPaymentStatusMeta,
		getReturnConditionLabel,
		resolvePaymentWhatsAppNumber
	} from '#lib/utils/orders';
	import { calculateEarnedPoints } from '#lib/utils/points';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let orderOverride = $state<RentalOrder | null>(null);
	let itemsOverride = $state<RentalOrderItem[] | null>(null);
	let order = $derived(orderOverride ?? data.order);
	let items = $derived(itemsOverride ?? data.items);

	// Form konfirmasi pembayaran
	let paymentProofNote = $state('');
	let submittingPayment = $state(false);
	let showMessagePreview = $state(false);
	let copiedKey = $state<string | null>(null);

	// Form pengajuan pengembalian barang
	let returnMethod = $state<'pickup_courier' | 'drop_off_kios'>('pickup_courier');
	let returnNotes = $state('');
	let submittingReturn = $state(false);

	let toastMessage = $state<string | null>(null);
	let toastVariant = $state<'success' | 'error' | 'info'>('success');

	$effect(() => {
		orderOverride = null;
		itemsOverride = null;
		returnMethod = data.order.deliveryMethod === 'pickup' ? 'drop_off_kios' : 'pickup_courier';
	});

	let orderMeta = $derived(getOrderStatusMeta(order.orderStatus));
	let payMeta = $derived(getPaymentStatusMeta(order.paymentStatus));
	let payMethod = $derived(getPaymentMethodInfo(order.paymentMethod));
	let payDestination = $derived(
		getPaymentDestinationInfo(
			order.paymentMethod,
			data.settings,
			order.branchName,
			order.branchAddress
		)
	);
	let payInstruction = $derived(
		getPaymentInstruction(
			order.paymentMethod,
			data.settings,
			order.branchName,
			order.branchAddress
		)
	);
	let paymentWaNumber = $derived(
		resolvePaymentWhatsAppNumber(data.settings, order.branchWhatsapp)
	);
	let justRedirectedToWa = $derived(page.url.searchParams.get('wa') === '1');
	let waPopupWasBlocked = $derived(page.url.searchParams.get('openWa') === '1');

	let currentStepIndex = $derived.by(() => {
		switch (order.orderStatus) {
			case 'pending_payment':
				return 1;
			case 'confirmed':
				return 2;
			case 'active_rental':
				return 3;
			case 'return_requested':
				return 4;
			case 'returned':
				return 5;
			default:
				return 0;
		}
	});

	let canRequestReturn = $derived(
		(order.orderStatus === 'active_rental' || order.orderStatus === 'confirmed') &&
			(data.isAdmin || order.paymentStatus === 'paid')
	);

	let whatsappPaymentMessage = $derived(
		buildOrderPaymentWhatsAppMessage({
			order,
			items,
			settings: data.settings,
			paymentProofNote: paymentProofNote.trim() || order.paymentProofNote
		})
	);

	let whatsappConfirmUrl = $derived(
		buildOrderPaymentWhatsAppUrl({
			order,
			items,
			settings: data.settings,
			paymentProofNote: paymentProofNote.trim() || order.paymentProofNote
		})
	);

	async function copyValue(key: string, text: string, label: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(text);
			copiedKey = key;
			showToast(`${label} berhasil disalin.`);
			setTimeout(() => {
				if (copiedKey === key) copiedKey = null;
			}, 2000);
		} catch {
			showToast('Browser tidak mengizinkan salin otomatis. Silakan salin manual.', 'info');
		}
	}

	function showToast(message: string, variant: 'success' | 'error' | 'info' = 'success'): void {
		toastVariant = variant;
		toastMessage = message;
	}

	async function handleConfirmPayment(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		submittingPayment = true;
		try {
			const response = await fetch(`/api/orders/${order.id}`, {
				method: 'PATCH',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: 'confirm_payment',
					paymentProofNote: paymentProofNote.trim()
				})
			});
			const result = (await response.json()) as ApiResponse<
				RentalOrder & { items: RentalOrderItem[] }
			>;
			if (!response.ok || !result.success || !result.data) {
				showToast(result.message || 'Gagal mengirim konfirmasi pembayaran.', 'error');
				return;
			}
			orderOverride = result.data;
			itemsOverride = result.data.items;
			paymentProofNote = '';
			showToast(
				'Status konfirmasi bukti WA tercatat! Admin akan mengecek bukti pembayaran Anda di WhatsApp.'
			);
		} catch {
			showToast('Gangguan jaringan saat mengirim konfirmasi pembayaran.', 'error');
		} finally {
			submittingPayment = false;
		}
	}

	async function handleRequestReturn(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		submittingReturn = true;
		try {
			const response = await fetch(`/api/orders/${order.id}/return`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					returnMethod,
					returnNotes: returnNotes.trim() || null
				})
			});
			const result = (await response.json()) as ApiResponse<
				RentalOrder & { items: RentalOrderItem[] }
			>;
			if (!response.ok || !result.success || !result.data) {
				showToast(result.message || 'Gagal mengajukan pengembalian barang.', 'error');
				return;
			}
			orderOverride = result.data;
			itemsOverride = result.data.items;
			returnNotes = '';
			showToast('Pengajuan pengembalian barang berhasil dicatat!');
		} catch {
			showToast('Gangguan jaringan saat mengajukan pengembalian.', 'error');
		} finally {
			submittingReturn = false;
		}
	}

	const timelineSteps = [
		{ step: 1, label: 'Pesanan Dibuat' },
		{ step: 2, label: 'Pembayaran & Konfirmasi' },
		{ step: 3, label: 'Sedang Disewa' },
		{ step: 4, label: 'Pengembalian Barang' },
		{ step: 5, label: 'Selesai' }
	] as const;
</script>

<svelte:head>
	<title>Pesanan {order.orderCode} — {data.settings.companyName}</title>
</svelte:head>

<!-- Tampilan Khusus Cetak 1 Lembar A4 (tetap putih bersih saat Ctrl+P) -->
<div class="hidden bg-white text-neutral-950 print:block">
	<InvoiceSheet settings={data.settings} {order} {items} />
</div>

<section class="bg-surface py-10 pb-24 sm:py-14 print:hidden dark:bg-black">
	<div class="mx-auto max-w-5xl px-6">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<a
				href="/akun"
				class="inline-flex items-center rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
			>
				← Kembali ke Dashboard Pemesan
			</a>

			<div class="flex flex-wrap gap-2">
				{#if data.isAdmin}
					<a
						href="/portal-asw/orders"
						class="rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white/15"
					>
						Kelola di Admin
					</a>
				{/if}
				<a
					href={`/invoice/${order.orderCode}`}
					class="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					Lihat &amp; Cetak Invoice (1 Lembar)
				</a>
			</div>
		</div>

		<!-- Banner Baru Checkout Direct WhatsApp -->
		{#if justRedirectedToWa && order.paymentStatus !== 'paid' && order.orderStatus !== 'cancelled'}
			<div
				class="mt-6 rounded-[2rem] border-2 border-emerald-300 bg-emerald-50 p-5 shadow-sm sm:p-6 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:shadow-none"
			>
				<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
					<div>
						<span
							class="inline-flex rounded-full bg-emerald-600 px-3 py-0.5 text-[11px] font-bold tracking-wide text-white uppercase dark:bg-emerald-400 dark:text-black"
						>
							Pesanan Berhasil Dibuat · Pembayaran Manual WhatsApp
						</span>
						<h2 class="mt-2 text-lg font-bold text-neutral-950 dark:text-white">
							{waPopupWasBlocked
								? 'Klik tombol WhatsApp di samping untuk mengirim data pembayaran Anda'
								: 'Lanjutkan Pembayaran & Lampirkan Bukti Bayar di WhatsApp'}
						</h2>
						<p class="mt-1 text-xs leading-relaxed text-emerald-900 dark:text-emerald-100">
							{waPopupWasBlocked
								? 'Browser memblokir pembukaan tab otomatis. Klik tombol hijau di samping agar pesan WhatsApp berisi data pembayaran & rincian tagihan langsung terbuka.'
								: 'Tab WhatsApp berisi data pesanan & data pembayaran telah disiapkan. Setelah transfer, lampirkan foto/screenshot bukti bayar di chat WhatsApp agar admin segera melakukan cek verifikasi.'}
						</p>
					</div>
					<a
						href={whatsappConfirmUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 dark:bg-emerald-400 dark:text-black dark:hover:bg-emerald-300"
					>
						Buka WhatsApp Sekarang →
					</a>
				</div>
			</div>
		{/if}

		<!-- Header Pesanan & Timeline -->
		<div class="mt-6 rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
			<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
				<div>
					<p class="text-xs font-bold tracking-wide text-neutral-500 uppercase dark:text-neutral-400">
						Kode Transaksi Sewa
					</p>
					<h1 class="mt-1 font-mono text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
						{order.orderCode}
					</h1>
					<p class="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
						Dibuat pada {formatDateTimeId(order.createdAt)} · Ref Pembayaran:
						<span class="font-mono font-semibold text-neutral-700 dark:text-neutral-200"
							>{order.paymentReference ?? '-'}</span
						>
					</p>
				</div>

				<div class="flex flex-wrap gap-2">
					{#if order.branchName}
						<span
							class="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
						>
							📍 {order.branchName}
						</span>
					{/if}
					<span
						class="rounded-full border px-3.5 py-1 text-xs font-bold {orderMeta.badgeClass}"
					>
						{orderMeta.label}
					</span>
					<span
						class="rounded-full border px-3.5 py-1 text-xs font-bold {payMeta.badgeClass}"
					>
						Pembayaran: {payMeta.label}
					</span>
				</div>
			</div>

			{#if order.orderStatus !== 'cancelled'}
				<ol class="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-5">
					{#each timelineSteps as t (t.step)}
						{@const reached = currentStepIndex >= t.step}
						<li
							class="rounded-[1.25rem] border p-3.5 text-center transition {reached
								? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
								: 'border-neutral-200 bg-surface text-neutral-500 dark:border-white/15 dark:bg-black dark:text-neutral-500'}"
						>
							<p class="font-mono text-xs font-semibold">0{t.step}</p>
							<p class="mt-1 text-xs font-bold">{t.label}</p>
						</li>
					{/each}
				</ol>
			{/if}
		</div>

		<div class="mt-6 grid gap-6 lg:grid-cols-12">
			<!-- Kolom Kiri: Pembayaran & Pengembalian + Daftar Barang -->
			<div class="space-y-6 lg:col-span-7">
				<!-- Panel Pembayaran Manual Direct WhatsApp -->
				<section class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
					<div class="flex flex-wrap items-center justify-between gap-2">
						<div>
							<h2 class="text-base font-bold text-neutral-950 dark:text-white">
								Pembayaran Manual via WhatsApp
							</h2>
							<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
								WA Verifikasi Admin: +{paymentWaNumber}
							</p>
						</div>
						<span
							class="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
						>
							{payMethod.label}
						</span>
					</div>

					<!-- Kartu Data Pembayaran Lengkap -->
					<div
						class="mt-4 rounded-[1.5rem] border border-neutral-200/90 bg-surface p-4 dark:border-white/15 dark:bg-black"
					>
						<p class="text-[11px] font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400">
							Data Pembayaran Resmi ({data.settings.companyName})
						</p>

						<div class="mt-3 grid gap-3 sm:grid-cols-2">
							<div
								class="rounded-2xl border border-neutral-200/80 bg-white p-3.5 dark:border-white/10 dark:bg-[#121216]"
							>
								<p class="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
									{payDestination.title}
								</p>
								<p class="mt-1 font-mono text-sm font-bold text-neutral-950 dark:text-white">
									{payDestination.primaryValue}
								</p>
								<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
									{payDestination.holderLine}
								</p>
								{#if payDestination.copyValue}
									<button
										type="button"
										onclick={() =>
											copyValue(
												'dest',
												payDestination.copyValue ?? '',
												payDestination.copyLabel ?? 'Nomor tujuan'
											)}
										class="mt-2.5 inline-flex rounded-full border border-neutral-300 bg-surface px-3 py-1 text-[11px] font-bold text-neutral-800 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
									>
										{copiedKey === 'dest' ? '✓ Tersalin' : (payDestination.copyLabel ?? 'Salin')}
									</button>
								{/if}
							</div>

							<div
								class="rounded-2xl border border-neutral-200/80 bg-white p-3.5 dark:border-white/10 dark:bg-[#121216]"
							>
								<p class="text-[11px] font-semibold text-neutral-500 dark:text-neutral-400">
									Total Tagihan Dibayar
								</p>
								<p class="mt-1 text-lg font-extrabold text-neutral-950 dark:text-white">
									{formatRupiah(order.totalAmount)}
								</p>
								<p class="mt-0.5 font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
									Ref: {order.paymentReference ?? `PAY-${order.orderCode}`}
								</p>
								<button
									type="button"
									onclick={() => copyValue('amount', String(order.totalAmount), 'Nominal tagihan')}
									class="mt-2 inline-flex rounded-full border border-neutral-300 bg-surface px-3 py-1 text-[11px] font-bold text-neutral-800 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-neutral-200 dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
								>
									{copiedKey === 'amount' ? '✓ Nominal Tersalin' : 'Salin Nominal'}
								</button>
							</div>
						</div>

						{#if order.paymentMethod === 'qris' && order.paymentStatus !== 'paid' && order.orderStatus !== 'cancelled'}
							{#if payDestination.qrisImageUrl}
								<div
									class="mt-4 rounded-2xl border border-neutral-200 bg-white p-5 text-center text-neutral-950"
								>
									<p class="text-[11px] font-bold tracking-wider text-neutral-500 uppercase">
										Scan Kode QRIS — {payDestination.qrisMerchantName || data.settings.companyName}
									</p>
									<img
										src={payDestination.qrisImageUrl}
										alt={`QRIS ${payDestination.qrisMerchantName || data.settings.companyName}`}
										class="mx-auto mt-3 max-h-80 w-auto max-w-full rounded-xl border border-neutral-100 object-contain"
									/>
									<p class="mt-3 text-sm font-extrabold text-neutral-950">
										Nominal Bayar: {formatRupiah(order.totalAmount)}
									</p>
									<p class="mt-0.5 text-[11px] text-neutral-500">
										Scan dari aplikasi Bank / E-Wallet Anda lalu lampirkan bukti pembayaran di chat
										WhatsApp Admin.
									</p>
									<div class="mt-3 flex flex-wrap items-center justify-center gap-2">
										<a
											href={payDestination.qrisImageUrl}
											download={`qris-${order.orderCode}.png`}
											class="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
										>
											Unduh / Simpan QRIS
										</a>
										<a
											href={payDestination.qrisImageUrl}
											target="_blank"
											rel="noopener noreferrer"
											class="rounded-full border border-neutral-300 bg-white px-4 py-1.5 text-xs font-bold text-neutral-900 transition hover:border-neutral-950"
										>
											Buka Ukuran Penuh ↗
										</a>
									</div>
								</div>
							{:else}
								<div
									class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200"
								>
									Gambar QRIS belum diunggah oleh admin. Silakan klik tombol WhatsApp di bawah untuk
									menerima kode QRIS resmi dari Admin.
								</div>
							{/if}
						{/if}

						<p class="mt-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
							{payInstruction}
						</p>
					</div>

					{#if order.paymentStatus === 'paid'}
						<div
							class="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200"
						>
							<p class="font-bold text-emerald-900 dark:text-emerald-300">
								✓ Pembayaran Terverifikasi Lunas oleh Admin
							</p>
							{#if order.paidAt}
								<p class="mt-0.5">Diverifikasi pada {formatDateTimeId(order.paidAt)}</p>
							{/if}
							{#if order.paymentProofNote}
								<p class="mt-1 text-emerald-800/90 dark:text-emerald-200/90">
									Catatan: {order.paymentProofNote}
								</p>
							{/if}
						</div>
					{:else if order.orderStatus !== 'cancelled'}
						{#if order.paymentStatus === 'waiting_verification'}
							<div
								class="mt-4 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-xs text-sky-900 dark:border-sky-400/30 dark:bg-sky-400/15 dark:text-sky-100"
							>
								<p class="font-bold text-sky-950 dark:text-white">
									⏳ Menunggu Cek Verifikasi Pembayaran oleh Admin
								</p>
								<p class="mt-1 leading-relaxed text-sky-800 dark:text-sky-200">
									Pastikan Anda sudah melampirkan foto/screenshot bukti bayar di chat WhatsApp
									Admin (+{paymentWaNumber}). Setelah admin memverifikasi, status pesanan otomatis
									berubah menjadi <strong>Lunas &amp; Terkonfirmasi</strong>.
								</p>
								{#if order.paymentProofNote}
									<p class="mt-1.5 font-medium text-sky-900 dark:text-sky-200">
										Catatan: "{order.paymentProofNote}"
									</p>
								{/if}
							</div>
						{:else if order.paymentStatus === 'failed'}
							<div
								class="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
							>
								<p class="font-bold text-red-900 dark:text-red-200">
									⚠ Pembayaran Belum Terverifikasi / Perlu Bukti Ulang
								</p>
								{#if order.paymentProofNote}
									<p class="mt-1">Catatan Admin: "{order.paymentProofNote}"</p>
								{/if}
								<p class="mt-1">
									Silakan kirim ulang bukti pembayaran yang jelas melalui tombol WhatsApp di bawah.
								</p>
							</div>
						{/if}

						<!-- Tombol Direct WhatsApp Utama + Salin Pesan -->
						<div class="mt-5 space-y-3 border-t border-neutral-200/80 pt-4 dark:border-white/10">
							<div class="flex flex-wrap items-center gap-2.5">
								<a
									href={whatsappConfirmUrl}
									target="_blank"
									rel="noopener noreferrer"
									class="inline-flex items-center justify-center rounded-full bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400"
								>
									{order.paymentStatus === 'waiting_verification'
										? 'Buka WhatsApp / Kirim Ulang Bukti →'
										: 'Kirim Data & Lampirkan Bukti di WhatsApp →'}
								</a>
								<button
									type="button"
									onclick={() =>
										copyValue('wa-msg', whatsappPaymentMessage, 'Format pesan pembayaran')}
									class="rounded-full border border-neutral-300 bg-white px-4 py-2.5 text-xs font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-100 dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white/15"
								>
									{copiedKey === 'wa-msg' ? '✓ Pesan Tersalin' : 'Salin Data Pembayaran'}
								</button>
								<button
									type="button"
									onclick={() => (showMessagePreview = !showMessagePreview)}
									class="text-xs font-bold text-neutral-500 underline hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white"
								>
									{showMessagePreview ? 'Sembunyikan pratinjau pesan' : 'Lihat isi pesan WA'}
								</button>
							</div>

							{#if showMessagePreview}
								<pre
									class="max-h-64 overflow-auto rounded-2xl border border-neutral-200 bg-surface p-3.5 font-sans text-xs leading-relaxed whitespace-pre-wrap text-neutral-700 dark:border-white/15 dark:bg-black dark:text-neutral-300"
								>{whatsappPaymentMessage}</pre>
							{/if}
						</div>

						<!-- Konfirmasi Sudah Kirim Bukti di WhatsApp -->
						{#if order.paymentStatus === 'unpaid' || order.paymentStatus === 'failed'}
							<form
								onsubmit={handleConfirmPayment}
								class="mt-5 space-y-3 rounded-[1.5rem] border border-neutral-200/80 bg-surface p-4 dark:border-white/10 dark:bg-black/60"
							>
								<div>
									<label
										for="pay-proof"
										class="block text-sm font-bold text-neutral-900 dark:text-white"
									>
										Sudah Melampirkan Bukti Bayar di WhatsApp?
									</label>
									<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
										Klik tombol di bawah agar pesanan Anda langsung masuk daftar antrean cek
										verifikasi admin.
									</p>
								</div>
								<textarea
									id="pay-proof"
									rows="2"
									bind:value={paymentProofNote}
									placeholder="Catatan tambahan (opsional), mis: Transfer BCA a.n. Budi Santoso jam 14.30 — bukti sudah dilampirkan di WA"
									class="w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
								></textarea>
								<button
									type="submit"
									disabled={submittingPayment}
									class="rounded-full bg-neutral-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
								>
									{submittingPayment
										? 'Mencatat Konfirmasi...'
										: '✓ Saya Sudah Kirim Bukti di WhatsApp'}
								</button>
							</form>
						{/if}
					{/if}
				</section>

				<!-- Panel Pelacakan & Pengajuan Pengembalian Barang -->
				<section class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
					<div>
						<h2 class="text-base font-bold text-neutral-950 dark:text-white">Data &amp; Status Pengembalian Barang</h2>
						<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
							Jatuh tempo pengembalian:
							<strong class="text-neutral-950 dark:text-white">{formatDateId(order.endDate)}</strong>
						</p>
					</div>

					{#if order.orderStatus === 'returned'}
						<div
							class="mt-4 space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-100"
						>
							<p class="font-bold text-emerald-800 dark:text-emerald-300">
								✓ Seluruh barang telah dikembalikan &amp; diverifikasi
							</p>
							<p>Waktu diterima kembali: <strong class="text-neutral-950 dark:text-white">{formatDateTimeId(order.returnedAt)}</strong></p>
							<p>
								Hasil cek kondisi:
								<strong class="text-neutral-950 dark:text-white">{getReturnConditionLabel(order.returnCondition)}</strong>
							</p>
							{#if order.lateFee > 0}
								<p>
									Biaya keterlambatan / penyesuaian:
									<strong class="text-neutral-950 dark:text-white">{formatRupiah(order.lateFee)}</strong>
								</p>
							{/if}
							{#if order.returnNotes}
								<p>Catatan: {order.returnNotes}</p>
							{/if}
						</div>
					{:else if order.orderStatus === 'return_requested'}
						<div
							class="mt-4 space-y-1.5 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-xs text-violet-800 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-100"
						>
							<p class="font-bold text-violet-900 dark:text-violet-200">⏳ Pengembalian barang sedang diproses</p>
							<p>
								Metode pengembalian:
								<strong class="text-neutral-950 dark:text-white">
									{order.returnMethod === 'pickup_courier'
										? `Dijemput Kurir ${data.settings.companyName}`
										: 'Diantar Kembali ke Kios'}
								</strong>
							</p>
							<p>Diajukan pada: {formatDateTimeId(order.returnRequestedAt)}</p>
							{#if order.returnNotes}
								<p>Catatan Anda: "{order.returnNotes}"</p>
							{/if}
							<p class="pt-1 text-violet-700 dark:text-violet-300">
								Admin akan memperbarui status menjadi Selesai setelah barang diterima dan dicek
								kelengkapannya.
							</p>
						</div>
					{:else if canRequestReturn}
						<form
							onsubmit={handleRequestReturn}
							class="mt-4 space-y-4 border-t border-neutral-200/80 pt-4 dark:border-white/10"
						>
							<p class="text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
								Sudah selesai menggunakan barang? Ajukan pengembalian di sini agar tim kami bisa
								menjadwalkan penjemputan atau menyiapkan penerimaan di kios.
							</p>

							<div class="grid gap-2.5 sm:grid-cols-2">
								<button
									type="button"
									onclick={() => (returnMethod = 'pickup_courier')}
									class="rounded-2xl border p-3.5 text-left text-xs transition {returnMethod ===
									'pickup_courier'
										? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
										: 'border-neutral-200 bg-surface text-neutral-700 hover:border-neutral-400 dark:border-white/15 dark:bg-black dark:text-neutral-200 dark:hover:border-white/40'}"
								>
									<p class="font-bold">Dijemput Kurir {data.settings.companyName}</p>
									<p class="mt-0.5 opacity-75">Kurir jemput ke alamat pengiriman</p>
								</button>
								<button
									type="button"
									onclick={() => (returnMethod = 'drop_off_kios')}
									class="rounded-2xl border p-3.5 text-left text-xs transition {returnMethod ===
									'drop_off_kios'
										? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
										: 'border-neutral-200 bg-surface text-neutral-700 hover:border-neutral-400 dark:border-white/15 dark:bg-black dark:text-neutral-200 dark:hover:border-white/40'}"
								>
									<p class="font-bold">Antar ke Kios {order.branchName ?? ''}</p>
									<p class="mt-0.5 opacity-75">
										{order.branchAddress ?? `Serahkan langsung di kios ${data.settings.companyName}`}
									</p>
								</button>
							</div>

							<div>
								<label for="ret-notes" class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300">
									Catatan Jadwal / Kondisi Barang (Opsional)
								</label>
								<textarea
									id="ret-notes"
									rows="2"
									bind:value={returnNotes}
									placeholder="Contoh: Barang lengkap & rapi, siap dijemput besok jam 10.00 WIB"
									class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
								></textarea>
							</div>

							<button
								type="submit"
								disabled={submittingReturn}
								class="rounded-full bg-neutral-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
							>
								{submittingReturn ? 'Mencatat Pengembalian...' : 'Ajukan Pengembalian Barang'}
							</button>
						</form>
					{:else}
						<p class="mt-3 text-xs text-neutral-500 dark:text-neutral-400">
							Form pengajuan pengembalian barang akan aktif otomatis setelah pembayaran diverifikasi
							dan barang berstatus Sedang Disewa.
						</p>
					{/if}
				</section>

				<!-- Daftar Barang & Status Pengembalian per Item -->
				<section class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
					<h2 class="text-base font-bold text-neutral-950 dark:text-white">
						Daftar Barang Disewa ({items.length} jenis)
					</h2>
					<ul class="mt-4 divide-y divide-neutral-200/80 dark:divide-white/10">
						{#each items as line (line.id)}
							<li class="flex flex-col justify-between gap-2 py-3.5 sm:flex-row sm:items-center">
								<div class="min-w-0">
									<a
										href={`/katalog/${line.itemSlug}`}
										class="text-sm font-bold text-neutral-950 hover:underline dark:text-white"
									>
										{line.itemName}
									</a>
									<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
										{line.categoryName}
										{#if line.variant}
											· Varian: {line.variant}
										{/if}
									</p>
									<p class="mt-0.5 text-xs text-neutral-500">
										{line.quantity} unit × {formatRupiah(line.unitPrice)} × {line.durationDays}
										{line.unitLabel}
									</p>
								</div>
								<div class="text-left sm:text-right">
									<p class="text-sm font-semibold text-neutral-950 dark:text-white">{formatRupiah(line.lineTotal)}</p>
									<p
										class="mt-0.5 text-xs font-semibold {line.returnedQty >= line.quantity
											? 'text-emerald-700 dark:text-emerald-400'
											: 'text-neutral-500'}"
									>
										Kembali: {line.returnedQty} / {line.quantity} unit
									</p>
								</div>
							</li>
						{/each}
					</ul>
				</section>
			</div>

			<!-- Kolom Kanan: Rincian Biaya & Data Pengiriman -->
			<aside class="space-y-6 lg:col-span-5">
				<section class="rounded-[2rem] border-2 border-neutral-300 bg-white p-6 shadow-sm dark:border-white/20 dark:bg-[#0d0d11] dark:shadow-none">
					<h2 class="text-base font-bold text-neutral-950 dark:text-white">Rincian Biaya</h2>
					<dl class="mt-4 space-y-2.5 text-sm">
						<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
							<dt>Subtotal Sewa ({order.durationDays} hari)</dt>
							<dd class="font-semibold text-neutral-950 dark:text-white">{formatRupiah(order.subtotalAmount)}</dd>
						</div>
						<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
							<dt>Biaya Pengiriman</dt>
							<dd class="font-semibold text-neutral-950 dark:text-white">
								{order.deliveryFee > 0 ? formatRupiah(order.deliveryFee) : 'Gratis (Rp 0)'}
							</dd>
						</div>
						{#if order.promoDiscountAmount > 0}
							<div class="flex justify-between text-rose-700 dark:text-rose-300">
								<dt>Promo Diskon ({order.promoCode ?? 'Voucher'})</dt>
								<dd class="font-bold">−{formatRupiah(order.promoDiscountAmount)}</dd>
							</div>
						{/if}
						{#if order.pointsDiscountAmount > 0}
							<div class="flex justify-between text-emerald-700 dark:text-emerald-300">
								<dt>Potongan Poin ({order.pointsRedeemed} Poin)</dt>
								<dd class="font-bold">−{formatRupiah(order.pointsDiscountAmount)}</dd>
							</div>
						{/if}
						{#if order.depositAmount > 0}
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>Uang Jaminan (Deposit)</dt>
								<dd class="font-semibold text-neutral-950 dark:text-white">{formatRupiah(order.depositAmount)}</dd>
							</div>
						{/if}
						{#if order.lateFee > 0}
							<div class="flex justify-between text-red-600 dark:text-red-400">
								<dt>Denda / Penyesuaian Kembali</dt>
								<dd class="font-bold">{formatRupiah(order.lateFee)}</dd>
							</div>
						{/if}
					</dl>
					<div class="mt-4 flex items-baseline justify-between border-t border-neutral-300 pt-4 dark:border-white/20">
						<span class="text-sm font-semibold text-neutral-950 dark:text-white">Total Tagihan</span>
						<span class="text-2xl font-bold text-neutral-950 dark:text-white">{formatRupiah(order.totalAmount)}</span>
					</div>

					<!-- Status Poin Sewa Pesanan -->
					{#if order.pointsEarned > 0}
						<div
							class="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200"
						>
							<p class="font-bold text-amber-800 dark:text-amber-300">
								★ +{order.pointsEarned} Poin Masuk ke Rekening Poin
							</p>
							{#if order.pointsAwardedAt}
								<p class="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/80">
									Dikreditkan pada {formatDateTimeId(order.pointsAwardedAt)} ·
									<a href="/akun#rekening-poin" class="font-bold text-neutral-950 underline dark:text-white"
										>Lihat Rekening Poin</a
									>
								</p>
							{/if}
						</div>
					{:else if order.orderStatus !== 'cancelled' && order.orderStatus !== 'returned'}
						<div class="mt-4 rounded-2xl border border-neutral-200/80 bg-surface p-3.5 text-xs text-neutral-500 dark:border-white/10 dark:bg-black dark:text-neutral-400">
							<p class="font-bold text-neutral-950 dark:text-white">
								★ Estimasi +{calculateEarnedPoints(
									order.subtotalAmount,
									null,
									data.cmsConfig.pointRules
								)} Poin Sewa
							</p>
							<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
								Otomatis masuk ke Rekening Poin Anda setelah seluruh barang dikembalikan dalam
								kondisi baik.
							</p>
						</div>
					{/if}
				</section>

				<section class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none">
					<h2 class="text-base font-bold text-neutral-950 dark:text-white">Data Cabang, Pemesan &amp; Pengiriman</h2>
					<dl class="mt-4 space-y-3 text-xs sm:text-sm">
						{#if order.branchName}
							<div class="rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 dark:border-emerald-400/25 dark:bg-emerald-400/10">
								<dt class="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
									📍 Cabang Pelaksana
								</dt>
								<dd class="mt-0.5 font-semibold text-neutral-950 dark:text-white">{order.branchName}</dd>
								{#if order.branchAddress}
									<dd class="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">{order.branchAddress}</dd>
								{/if}
								{#if order.branchWhatsapp}
									<dd class="mt-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
										WA CS Cabang: +{order.branchWhatsapp}
									</dd>
								{/if}
							</div>
						{/if}
						<div>
							<dt class="text-xs text-neutral-500 dark:text-neutral-400">Nama Pemesan</dt>
							<dd class="font-bold text-neutral-950 dark:text-white">{order.customerName}</dd>
						</div>
						<div>
							<dt class="text-xs text-neutral-500 dark:text-neutral-400">Nomor HP / WhatsApp</dt>
							<dd class="font-bold text-neutral-950 dark:text-white">
								{order.customerPhone}
								{#if order.emergencyPhone}
									<span class="block text-xs font-normal text-neutral-500 dark:text-neutral-400">
										Darurat: {order.emergencyPhone}
									</span>
								{/if}
							</dd>
						</div>
						<div>
							<dt class="text-xs text-neutral-500 dark:text-neutral-400">Jadwal Sewa</dt>
							<dd class="font-bold text-neutral-950 dark:text-white">
								{formatDateId(order.startDate)} s/d {formatDateId(order.endDate)} ({order.durationDays}
								hari)
							</dd>
						</div>
						<div>
							<dt class="text-xs text-neutral-500 dark:text-neutral-400">Metode &amp; Alamat</dt>
							<dd class="font-bold text-neutral-950 dark:text-white">
								{order.deliveryMethod === 'delivery'
									? `Delivery — ${order.deliveryRegion ?? ''}`
									: 'Ambil Langsung di Kios'}
							</dd>
							{#if order.deliveryAddress}
								<dd class="mt-1 leading-relaxed text-neutral-600 dark:text-neutral-300">{order.deliveryAddress}</dd>
							{/if}
						</div>
						{#if order.notes}
							<div>
								<dt class="text-xs text-neutral-500 dark:text-neutral-400">Catatan Pemesan</dt>
								<dd class="text-neutral-600 dark:text-neutral-300">{order.notes}</dd>
							</div>
						{/if}
					</dl>
				</section>
			</aside>
		</div>
	</div>
</section>

<Toast message={toastMessage} variant={toastVariant} onDismiss={() => (toastMessage = null)} />
