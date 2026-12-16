import type { CompanySettings, RentalOrder, RentalOrderItem } from '#lib/server/db/schema';
import { extractWhatsAppNumber, formatRupiah } from '#lib/utils/catalog';

export const DELIVERY_REGIONS = [
	{
		value: 'DKI Jakarta',
		label: 'DKI Jakarta',
		fee: 50000,
		areas: 'Jakarta Pusat, Selatan, Barat, Timur & Utara'
	},
	{
		value: 'Jawa Barat',
		label: 'Jawa Barat',
		fee: 75000,
		areas: 'Bogor, Depok, Bekasi, Bandung, Cikarang & sekitar'
	},
	{
		value: 'Jawa Tengah',
		label: 'Jawa Tengah',
		fee: 100000,
		areas: 'Semarang, Solo, Magelang, Purwokerto & sekitar'
	},
	{
		value: 'D.I. Yogyakarta',
		label: 'D.I. Yogyakarta',
		fee: 100000,
		areas: 'Kota Yogyakarta, Sleman, Bantul & sekitar'
	}
] as const;

export type DeliveryRegionValue = (typeof DELIVERY_REGIONS)[number]['value'];

export const PAYMENT_METHODS = [
	{
		id: 'bank_transfer',
		label: 'Transfer Bank (Konfirmasi via WhatsApp)',
		subtitle: 'Transfer ke rekening resmi lalu lampirkan bukti bayar di WhatsApp Admin',
		deliveryAllowed: true,
		pickupAllowed: true
	},
	{
		id: 'qris',
		label: 'QRIS (Scan & Konfirmasi via WhatsApp)',
		subtitle: 'Scan kode QRIS dari semua Bank & E-Wallet lalu lampirkan bukti bayar di WhatsApp',
		deliveryAllowed: true,
		pickupAllowed: true
	},
	{
		id: 'ewallet',
		label: 'E-Wallet (GoPay / OVO / DANA / ShopeePay)',
		subtitle: 'Transfer dompet digital lalu lampirkan bukti transfer di WhatsApp Admin',
		deliveryAllowed: true,
		pickupAllowed: true
	},
	{
		id: 'cod_kios',
		label: 'Bayar Langsung di Kios',
		subtitle: 'Khusus Ambil Langsung di Kios · Konfirmasi jadwal ambil via WhatsApp',
		deliveryAllowed: false,
		pickupAllowed: true
	}
] as const;

export type PaymentMethodId = (typeof PAYMENT_METHODS)[number]['id'];

export interface ResolvedManualPayment {
	bankName: string;
	bankAccountNumber: string;
	bankAccountHolder: string;
	ewalletProvider: string;
	ewalletNumber: string;
	ewalletHolder: string;
	qrisMerchantName: string;
	qrisImageKey: string | null;
	qrisImageUrl: string | null;
	whatsappNumber: string | null;
	paymentNote: string;
}

export const DEFAULT_MANUAL_PAYMENT: ResolvedManualPayment = {
	bankName: 'BCA',
	bankAccountNumber: '8820-1234-56',
	bankAccountHolder: 'Adasewa Indonesia',
	ewalletProvider: 'GoPay / OVO / DANA / ShopeePay',
	ewalletNumber: '0857-7713-9748',
	ewalletHolder: 'Adasewa.id',
	qrisMerchantName: 'Adasewa Indonesia',
	qrisImageKey: null,
	qrisImageUrl: null,
	whatsappNumber: null,
	paymentNote:
		'Lampirkan foto atau screenshot bukti pembayaran di WhatsApp agar admin dapat segera mengecek dan memverifikasi pesanan Anda.'
};

export function resolveManualPaymentConfig(
	settings?: CompanySettings | null
): ResolvedManualPayment {
	const mp = settings?.socialLinks?.manualPayment;
	const holderFallback = settings?.companyName || DEFAULT_MANUAL_PAYMENT.bankAccountHolder;
	const resolvedBankHolder = mp?.bankAccountHolder?.trim() || DEFAULT_MANUAL_PAYMENT.bankAccountHolder;
	return {
		bankName: mp?.bankName?.trim() || DEFAULT_MANUAL_PAYMENT.bankName,
		bankAccountNumber: mp?.bankAccountNumber?.trim() || DEFAULT_MANUAL_PAYMENT.bankAccountNumber,
		bankAccountHolder: resolvedBankHolder,
		ewalletProvider: mp?.ewalletProvider?.trim() || DEFAULT_MANUAL_PAYMENT.ewalletProvider,
		ewalletNumber: mp?.ewalletNumber?.trim() || DEFAULT_MANUAL_PAYMENT.ewalletNumber,
		ewalletHolder: mp?.ewalletHolder?.trim() || holderFallback,
		qrisMerchantName: mp?.qrisMerchantName?.trim() || resolvedBankHolder,
		qrisImageKey: mp?.qrisImageKey?.trim() || null,
		qrisImageUrl: mp?.qrisImageUrl?.trim() || null,
		whatsappNumber: mp?.whatsappNumber?.trim() || null,
		paymentNote: mp?.paymentNote?.trim() || DEFAULT_MANUAL_PAYMENT.paymentNote
	};
}

export interface PaymentDestinationInfo {
	title: string;
	primaryValue: string;
	copyValue: string | null;
	copyLabel: string | null;
	holderLine: string;
	detailLine: string;
	qrisImageUrl?: string | null;
	qrisMerchantName?: string | null;
}

export function getPaymentDestinationInfo(
	methodId: string,
	settings?: CompanySettings | null,
	branchName?: string | null,
	branchAddress?: string | null
): PaymentDestinationInfo {
	const mp = resolveManualPaymentConfig(settings);
	const companyName = settings?.companyName || 'Adasewa.id';

	switch (methodId) {
		case 'bank_transfer':
			return {
				title: `Rekening Transfer Bank (${mp.bankName})`,
				primaryValue: mp.bankAccountNumber,
				copyValue: mp.bankAccountNumber.replace(/\D/g, '') || mp.bankAccountNumber,
				copyLabel: 'Salin No. Rekening',
				holderLine: `a.n. ${mp.bankAccountHolder}`,
				detailLine: `${mp.bankName} ${mp.bankAccountNumber} a.n. ${mp.bankAccountHolder}`
			};
		case 'ewallet':
			return {
				title: `E-Wallet (${mp.ewalletProvider})`,
				primaryValue: mp.ewalletNumber,
				copyValue: mp.ewalletNumber.replace(/\D/g, '') || mp.ewalletNumber,
				copyLabel: 'Salin No. E-Wallet',
				holderLine: `a.n. ${mp.ewalletHolder}`,
				detailLine: `${mp.ewalletProvider} — ${mp.ewalletNumber} a.n. ${mp.ewalletHolder}`
			};
		case 'qris':
			return {
				title: `QRIS Resmi ${companyName}`,
				primaryValue: mp.qrisImageUrl
					? `Scan QRIS — ${mp.qrisMerchantName}`
					: 'Minta Kode QRIS via WhatsApp Admin',
				copyValue: null,
				copyLabel: null,
				holderLine: `Merchant: ${mp.qrisMerchantName}`,
				detailLine: mp.qrisImageUrl
					? `QRIS ${mp.qrisMerchantName} (Semua Bank & E-Wallet)`
					: `QRIS Resmi ${companyName} (a.n. ${mp.qrisMerchantName}) — koordinasi via WhatsApp Admin`,
				qrisImageUrl: mp.qrisImageUrl,
				qrisMerchantName: mp.qrisMerchantName
			};
		case 'cod_kios':
			return {
				title: `Bayar Langsung di Kios ${branchName || companyName}`,
				primaryValue: branchAddress || `Kios ${branchName || companyName}`,
				copyValue: null,
				copyLabel: null,
				holderLine: 'Tunai / QRIS saat pengambilan unit',
				detailLine: `Bayar di Kios ${branchName || companyName}`
			};
		default:
			return {
				title: `Rekening Transfer Bank (${mp.bankName})`,
				primaryValue: mp.bankAccountNumber,
				copyValue: mp.bankAccountNumber.replace(/\D/g, '') || mp.bankAccountNumber,
				copyLabel: 'Salin No. Rekening',
				holderLine: `a.n. ${mp.bankAccountHolder}`,
				detailLine: `${mp.bankName} ${mp.bankAccountNumber} a.n. ${mp.bankAccountHolder}`
			};
	}
}

export function getPaymentInstruction(
	methodId: string,
	settings?: CompanySettings | null,
	branchName?: string | null,
	branchAddress?: string | null
): string {
	const mp = resolveManualPaymentConfig(settings);
	const companyName = settings?.companyName || 'Adasewa.id';

	switch (methodId) {
		case 'bank_transfer':
			return `Transfer sesuai total tagihan ke rekening resmi ${companyName} (${mp.bankName} ${mp.bankAccountNumber} a.n. ${mp.bankAccountHolder}), lalu kirim pesan pembayaran beserta lampiran bukti transfer ke WhatsApp Admin untuk dicek dan diverifikasi.`;
		case 'ewallet':
			return `Transfer melalui ${mp.ewalletProvider} ke nomor ${mp.ewalletNumber} a.n. ${mp.ewalletHolder} dengan menyertakan Kode Pesanan, lalu lampirkan bukti transfer di WhatsApp Admin untuk verifikasi.`;
		case 'qris':
			return mp.qrisImageUrl
				? `Scan kode QRIS (${mp.qrisMerchantName}) di atas menggunakan aplikasi Mobile Banking atau E-Wallet sesuai total tagihan (atau simpan gambar QRIS), lalu kirim pesan & lampirkan bukti pembayaran di WhatsApp Admin untuk diverifikasi.`
				: `Buka chat WhatsApp Admin untuk menerima kode QRIS resmi ${companyName}, lakukan pembayaran sesuai total tagihan, lalu lampirkan bukti bayar di WhatsApp agar admin segera memverifikasi pesanan Anda.`;
		case 'cod_kios':
			return `Konfirmasi jadwal pengambilan melalui WhatsApp Admin, lalu tunjukkan Kode Pesanan saat datang ke Kios ${branchName || companyName}${branchAddress ? ` (${branchAddress})` : ''} untuk pembayaran langsung di tempat.`;
		default:
			return mp.paymentNote;
	}
}

export function normalizePhoneToWaNumber(raw: string | null | undefined): string | null {
	if (!raw) return null;
	const digits = raw.replace(/\D/g, '');
	if (digits.length < 9) return null;
	if (digits.startsWith('0')) return `62${digits.slice(1)}`;
	if (digits.startsWith('8')) return `62${digits}`;
	return digits;
}

export function resolvePaymentWhatsAppNumber(
	settings: CompanySettings,
	branchWhatsapp?: string | null
): string {
	const mp = resolveManualPaymentConfig(settings);
	const dedicatedPaymentWa = normalizePhoneToWaNumber(mp.whatsappNumber);
	if (dedicatedPaymentWa) return dedicatedPaymentWa;

	const branchWa = normalizePhoneToWaNumber(branchWhatsapp);
	if (branchWa) return branchWa;

	return extractWhatsAppNumber(settings);
}

export function buildCustomerWhatsAppUrl(
	customerPhone: string | null | undefined,
	message: string
): string | null {
	const normalized = normalizePhoneToWaNumber(customerPhone);
	if (!normalized) return null;
	return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export interface OrderPaymentWhatsAppPayload {
	order: Pick<
		RentalOrder,
		| 'orderCode'
		| 'paymentReference'
		| 'branchName'
		| 'branchAddress'
		| 'branchWhatsapp'
		| 'customerName'
		| 'customerPhone'
		| 'customerEmail'
		| 'deliveryMethod'
		| 'deliveryRegion'
		| 'deliveryAddress'
		| 'startDate'
		| 'endDate'
		| 'durationDays'
		| 'subtotalAmount'
		| 'deliveryFee'
		| 'promoCode'
		| 'promoDiscountAmount'
		| 'pointsRedeemed'
		| 'pointsDiscountAmount'
		| 'lateFee'
		| 'totalAmount'
		| 'paymentMethod'
		| 'notes'
	>;
	items: Array<
		Pick<
			RentalOrderItem,
			'itemName' | 'variant' | 'quantity' | 'unitPrice' | 'unitLabel' | 'durationDays' | 'lineTotal'
		>
	>;
	settings: CompanySettings;
	paymentProofNote?: string | null;
}

export function buildOrderPaymentWhatsAppMessage({
	order,
	items,
	settings,
	paymentProofNote
}: OrderPaymentWhatsAppPayload): string {
	const payMethod = getPaymentMethodInfo(order.paymentMethod);
	const destination = getPaymentDestinationInfo(
		order.paymentMethod,
		settings,
		order.branchName,
		order.branchAddress
	);
	const mp = resolveManualPaymentConfig(settings);

	const lines: string[] = [
		`Halo Admin *${settings.companyName}*${order.branchName ? ` (${order.branchName})` : ''},`,
		'Saya ingin melakukan *konfirmasi & pembayaran pesanan sewa* berikut:',
		'',
		'*DATA PESANAN*',
		`• Kode Pesanan: *${order.orderCode}*`,
		`• Referensi Bayar: ${order.paymentReference || `PAY-${order.orderCode}`}`,
		`• Nama Pemesan: ${order.customerName}`,
		`• No. HP/WA: ${order.customerPhone}`,
		`• Email: ${order.customerEmail}`,
		`• Jadwal Sewa: ${formatDateId(order.startDate)} s/d ${formatDateId(order.endDate)} (${order.durationDays} hari)`,
		`• Pengiriman: ${
			order.deliveryMethod === 'delivery'
				? `Delivery (${order.deliveryRegion || '-'})${order.deliveryAddress ? ` — ${order.deliveryAddress}` : ''}`
				: `Ambil di Kios ${order.branchName || settings.companyName}`
		}`
	];

	if (items.length > 0) {
		lines.push('', '*DAFTAR BARANG DISEWA*');
		items.forEach((item, index) => {
			const variantText = item.variant ? ` [${item.variant}]` : '';
			lines.push(
				`${index + 1}. ${item.itemName}${variantText} — ${item.quantity} unit × ${item.durationDays} ${item.unitLabel} = ${formatRupiah(item.lineTotal)}`
			);
		});
	}

	lines.push(
		'',
		'*DATA PEMBAYARAN*',
		`• Metode Bayar: ${payMethod.label}`,
		`• Tujuan Pembayaran: ${destination.detailLine}`,
		`• Subtotal Sewa: ${formatRupiah(order.subtotalAmount)}`,
		`• Biaya Pengiriman: ${order.deliveryFee > 0 ? formatRupiah(order.deliveryFee) : 'Gratis (Rp 0)'}`
	);

	if (order.promoDiscountAmount > 0) {
		lines.push(
			`• Diskon Promo${order.promoCode ? ` (${order.promoCode})` : ''}: -${formatRupiah(order.promoDiscountAmount)}`
		);
	}
	if (order.pointsDiscountAmount > 0) {
		lines.push(
			`• Potongan Poin (${order.pointsRedeemed} Poin): -${formatRupiah(order.pointsDiscountAmount)}`
		);
	}
	if (order.lateFee > 0) {
		lines.push(`• Denda / Penyesuaian: ${formatRupiah(order.lateFee)}`);
	}

	lines.push(`• *TOTAL TAGIHAN: ${formatRupiah(order.totalAmount)}*`);

	if (paymentProofNote?.trim()) {
		lines.push(`• Catatan Pembayaran: ${paymentProofNote.trim()}`);
	}
	if (order.notes?.trim()) {
		lines.push(`• Catatan Pesanan: ${order.notes.trim()}`);
	}

	lines.push(
		'',
		order.paymentMethod === 'cod_kios'
			? 'Mohon konfirmasi jadwal pengambilan di kios ya, Admin. Terima kasih!'
			: `Berikut saya *lampirkan bukti pembayaran* pada chat WhatsApp ini. Mohon bantu cek dan verifikasi pembayaran pesanan *${order.orderCode}* ya, Admin.`,
		`_(${mp.paymentNote})_`
	);

	return lines.join('\n');
}

export function buildOrderPaymentWhatsAppUrl(payload: OrderPaymentWhatsAppPayload): string {
	const waNumber = resolvePaymentWhatsAppNumber(payload.settings, payload.order.branchWhatsapp);
	const message = buildOrderPaymentWhatsAppMessage(payload);
	return `https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`;
}

export function getPaymentProviderLabel(provider: string | null | undefined): string {
	switch (provider) {
		case 'whatsapp_manual':
			return 'Manual · Direct WhatsApp';
		case 'manual':
			return 'Transfer Manual';
		default:
			return provider || 'Manual';
	}
}

export const INFO_SOURCES = [
	'Instagram',
	'TikTok',
	'Google',
	'Website',
	'Teman',
	'Saudara',
	'Kakak Tingkat',
	'Kios',
	'Facebook',
	'Poster'
] as const;

export function getPaymentMethodInfo(id: string) {
	return PAYMENT_METHODS.find((m) => m.id === id) ?? PAYMENT_METHODS[0];
}

export function getDeliveryFee(
	deliveryMethod: 'delivery' | 'pickup',
	region: string | null | undefined
): number {
	if (deliveryMethod === 'pickup') return 0;
	const found = DELIVERY_REGIONS.find((r) => r.value === region);
	return found ? found.fee : 75000;
}

export function isValidIsoCalendarDate(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
	const parts = value.split('-').map(Number);
	const y = parts[0];
	const m = parts[1];
	const d = parts[2];
	if (!y || !m || !d) return false;
	const dt = new Date(Date.UTC(y, m - 1, d));
	return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function getTodayWibIsoDate(): string {
	// Gunakan zona waktu Asia/Jakarta (WIB, UTC+7) agar validasi tanggal di Cloudflare Workers (UTC) konsisten dengan user Indonesia
	const nowWib = new Date(Date.now() + 7 * 60 * 60 * 1000);
	const y = nowWib.getUTCFullYear();
	const m = String(nowWib.getUTCMonth() + 1).padStart(2, '0');
	const d = String(nowWib.getUTCDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function getTodayIsoDate(): string {
	const now = new Date();
	const y = now.getFullYear();
	const m = String(now.getMonth() + 1).padStart(2, '0');
	const d = String(now.getDate()).padStart(2, '0');
	return `${y}-${m}-${d}`;
}

export function addDaysIsoDate(baseIso: string, daysToAdd: number): string {
	const parts = baseIso.split('-').map(Number);
	const y = parts[0] ?? 2026;
	const m = parts[1] ?? 1;
	const d = parts[2] ?? 1;
	const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd));
	const ry = dt.getUTCFullYear();
	const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
	const rd = String(dt.getUTCDate()).padStart(2, '0');
	return `${ry}-${rm}-${rd}`;
}

export function calculateDurationDays(startDate: string, endDate: string): number {
	if (!startDate || !endDate) return 1;
	const start = new Date(`${startDate}T00:00:00Z`);
	const end = new Date(`${endDate}T00:00:00Z`);
	if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1;
	const diffDays = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
	return Math.max(1, Math.min(365, diffDays));
}

export function formatDateId(value: string | Date | null | undefined): string {
	if (!value) return '-';
	const date =
		typeof value === 'string'
			? new Date(value.length === 10 ? `${value}T00:00:00` : value)
			: value;
	if (Number.isNaN(date.getTime())) return String(value);
	return new Intl.DateTimeFormat('id-ID', {
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	}).format(date);
}

export function formatDateTimeId(value: string | Date | null | undefined): string {
	if (!value) return '-';
	const date = typeof value === 'string' ? new Date(value) : value;
	if (Number.isNaN(date.getTime())) return String(value);
	return new Intl.DateTimeFormat('id-ID', {
		day: 'numeric',
		month: 'short',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit'
	}).format(date);
}

export interface StatusBadgeMeta {
	label: string;
	badgeClass: string;
	description: string;
}

export function getOrderStatusMeta(status: string): StatusBadgeMeta {
	switch (status) {
		case 'pending_payment':
			return {
				label: 'Menunggu Pembayaran',
				badgeClass:
					'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/30',
				description: 'Segera selesaikan pembayaran untuk mengunci jadwal & stok barang.'
			};
		case 'confirmed':
			return {
				label: 'Terkonfirmasi / Diproses',
				badgeClass:
					'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30',
				description: 'Pesanan sudah dikonfirmasi dan sedang disiapkan untuk serah terima.'
			};
		case 'active_rental':
			return {
				label: 'Sedang Disewa',
				badgeClass:
					'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-400/15 dark:text-indigo-300 dark:border-indigo-400/30',
				description: 'Barang sedang berada di pemesan. Jangan lupa jadwal pengembalian.'
			};
		case 'return_requested':
			return {
				label: 'Proses Pengembalian',
				badgeClass:
					'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-400/15 dark:text-violet-300 dark:border-violet-400/30',
				description: 'Pengembalian barang sedang dijadwalkan / menunggu verifikasi pengecekan tim.'
			};
		case 'returned':
			return {
				label: 'Selesai & Dikembalikan',
				badgeClass:
					'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30',
				description: 'Seluruh barang telah diterima kembali dan transaksi selesai.'
			};
		case 'cancelled':
			return {
				label: 'Dibatalkan',
				badgeClass:
					'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/30',
				description: 'Pesanan ini telah dibatalkan.'
			};
		default:
			return {
				label: status,
				badgeClass:
					'bg-neutral-100 text-neutral-700 border-neutral-200 dark:bg-white/10 dark:text-neutral-300 dark:border-white/15',
				description: ''
			};
	}
}

export function getPaymentStatusMeta(status: string): { label: string; badgeClass: string } {
	switch (status) {
		case 'unpaid':
			return {
				label: 'Belum Dibayar',
				badgeClass:
					'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/30'
			};
		case 'waiting_verification':
			return {
				label: 'Menunggu Verifikasi',
				badgeClass:
					'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30'
			};
		case 'paid':
			return {
				label: 'Lunas',
				badgeClass:
					'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30'
			};
		case 'failed':
			return {
				label: 'Gagal',
				badgeClass:
					'bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/30'
			};
		case 'refunded':
			return {
				label: 'Refund',
				badgeClass:
					'bg-neutral-100 text-neutral-700 border-neutral-200 dark:bg-white/10 dark:text-neutral-300 dark:border-white/15'
			};
		default:
			return {
				label: status,
				badgeClass:
					'bg-neutral-100 text-neutral-700 border-neutral-200 dark:bg-white/10 dark:text-neutral-300 dark:border-white/15'
			};
	}
}

export function getReturnConditionLabel(condition: string | null | undefined): string {
	switch (condition) {
		case 'good':
			return 'Baik & Lengkap';
		case 'minor_issue':
			return 'Catatan Ringan';
		case 'damaged':
			return 'Ada Kerusakan';
		case 'missing_part':
			return 'Kelengkapan Kurang';
		default:
			return 'Belum Diverifikasi';
	}
}
