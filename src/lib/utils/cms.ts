import type {
	CmsDeliveryRegion,
	CmsFaqItem,
	CmsRentalStep,
	CmsRentalTerm,
	CompanyCmsConfig,
	CompanySettings
} from '#lib/server/db/schema';

export interface ResolvedPointRules {
	earnUnitIdr: number;
	valueIdr: number;
	maxRedeemRatio: number;
}

export interface ResolvedCmsConfig {
	faqs: CmsFaqItem[];
	rentalSteps: CmsRentalStep[];
	deliveryRegions: CmsDeliveryRegion[];
	rentalTerms: CmsRentalTerm[];
	popularSearches: string[];
	infoSources: string[];
	pointRules: ResolvedPointRules;
}

export const DEFAULT_POINT_RULES: ResolvedPointRules = {
	earnUnitIdr: 10_000,
	valueIdr: 500,
	maxRedeemRatio: 0.5
};

export const DEFAULT_DELIVERY_REGIONS: CmsDeliveryRegion[] = [
	{
		value: 'DKI Jakarta',
		label: 'DKI Jakarta',
		areas: 'Jakarta Pusat, Selatan, Barat, Timur & Utara'
	},
	{
		value: 'Jawa Barat',
		label: 'Jawa Barat',
		areas: 'Bogor, Depok, Bekasi, Bandung, Cikarang & sekitar'
	},
	{
		value: 'Jawa Tengah',
		label: 'Jawa Tengah',
		areas: 'Semarang, Solo, Magelang, Purwokerto & sekitar'
	},
	{
		value: 'D.I. Yogyakarta',
		label: 'D.I. Yogyakarta',
		areas: 'Kota Yogyakarta, Sleman, Bantul & sekitar'
	}
];

export const DEFAULT_INFO_SOURCES: string[] = [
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
];

export const DEFAULT_POPULAR_SEARCHES: string[] = [
	'Proyektor',
	'Sound System',
	'iPhone 16 Pro Max',
	'Laptop ROG',
	'Paket Streaming',
	'Genset',
	'Mobil',
	'Stroller',
	'Tenda',
	'Toga Wisuda'
];

export function getDefaultRentalSteps(companyName = 'Adasewa.id'): CmsRentalStep[] {
	return [
		{
			num: '01',
			title: 'Pilih Barang & Masukkan Keranjang',
			desc: `Telusuri katalog lengkap ${companyName}, cek spesifikasi, pilih varian & jumlah, lalu masukkan satu atau beberapa barang sekaligus ke keranjang.`
		},
		{
			num: '02',
			title: 'Cek Estimasi Biaya di Keranjang',
			desc: 'Atur tanggal mulai dan sampai pemakaian untuk langsung melihat rincian biaya per hari dan estimasi total sebelum lanjut checkout.'
		},
		{
			num: '03',
			title: 'Daftar / Masuk, Isi Alamat & Bayar',
			desc: 'Saat lanjut ke pembayaran, daftar atau login akun pemesan, isi alamat delivery (atau ambil di kios), dan pilih metode pembayaran.'
		},
		{
			num: '04',
			title: 'Pantau Sewa & Pengembalian di Dashboard',
			desc: 'Seluruh transaksi tercatat otomatis di Dashboard Pemesan — lengkap dengan status pembayaran, masa sewa aktif, dan pengajuan pengembalian barang.'
		}
	];
}

export function getDefaultRentalTerms(): CmsRentalTerm[] {
	return [
		{
			title: 'Siapkan data dasar:',
			desc: 'Nama lengkap, Nomor HP/WA aktif, Nomor HP Darurat, tanggal mulai & selesai pemakaian, serta alamat kirim.'
		},
		{
			title: 'Cek fungsi bersama:',
			desc: 'Setiap unit diuji nyala dan dicek kelengkapannya sebelum serah terima agar aman dipakai di acara Anda.'
		},
		{
			title: 'Verifikasi unit bernilai tinggi:',
			desc: 'Sewa gadget (iPhone, Laptop ROG, kamera, drone), kendaraan & perangkat besar mengikuti verifikasi identitas & ketentuan DP.'
		},
		{
			title: 'Booking lebih awal disarankan:',
			desc: 'Terutama untuk akhir pekan, musim wisuda, dan event skala besar agar stok pasti terkunci.'
		}
	];
}

export function getDefaultFaqs(companyName = 'Adasewa.id'): CmsFaqItem[] {
	return [
		{
			q: 'Bagaimana cara menghitung total biaya sebelum memesan?',
			a: 'Tambahkan satu atau beberapa barang ke Keranjang Sewa, pilih varian dan jumlah unit, lalu atur tanggal mulai–selesai pemakaian. Sistem langsung menampilkan rincian tarif per hari dan estimasi total biaya sebelum Anda lanjut ke halaman Checkout.'
		},
		{
			q: 'Wilayah mana saja yang dilayani untuk pengantaran (delivery)?',
			a: `${companyName} melayani pengiriman antar-jemput (delivery) ke wilayah layanan aktif kami. Anda juga dapat memilih opsi ambil sendiri langsung di kios cabang tanpa biaya pengiriman.`
		},
		{
			q: 'Bagaimana alur pembayaran dan pengembalian barang?',
			a: 'Saat lanjut ke Checkout, Anda cukup daftar atau masuk akun pemesan, mengisi alamat pengiriman, dan memilih metode pembayaran. Seluruh transaksi tercatat di Dashboard Pemesan (/akun) — termasuk tombol ajukan pengembalian barang (dijemput kurir atau antar ke kios) saat masa sewa selesai.'
		},
		{
			q: 'Mengapa saat pemesanan diminta Nomor HP Darurat?',
			a: 'Nomor HP darurat (keluarga/rekan/panitia pendamping) diperlukan sebagai kontak cadangan bila terjadi kendala teknis pengantaran, perubahan jadwal mendadak, serta sebagai standar keamanan penyewaan terutama untuk barang bernilai tinggi.'
		},
		{
			q: 'Apakah perlengkapan event besar seperti Sound System, Genset, Panggung & Videotron termasuk pemasangan?',
			a: 'Ya, untuk unit berskala event (Sound System besar, Panggung 6×10m, Videotron, Lighting Pro Set, Genset, dan Paket Streaming multi-kamera) tersedia layanan setup/instalasi dan dukungan teknisi sesuai paket yang disepakati.'
		},
		{
			q: 'Bagaimana kebersihan untuk perlengkapan bayi, alat camping, dan toga wisuda?',
			a: 'Seluruh perlengkapan bayi (stroller, car seat, bouncer, mainan anak), alat camping (tenda, sepatu hiking, carrier), dan toga wisuda S1/S2/S3 selalu dibersihkan, dicuci/disanitasi, dan dicek kelayakannya sebelum diserahkan ke penyewa berikutnya.'
		}
	];
}

export function resolvePointRules(
	settings?: Pick<CompanySettings, 'cmsConfig'> | null
): ResolvedPointRules {
	const raw = settings?.cmsConfig?.pointRules;
	const earnUnitIdr =
		typeof raw?.earnUnitIdr === 'number' && Number.isFinite(raw.earnUnitIdr) && raw.earnUnitIdr >= 1000
			? Math.trunc(raw.earnUnitIdr)
			: DEFAULT_POINT_RULES.earnUnitIdr;
	const valueIdr =
		typeof raw?.valueIdr === 'number' && Number.isFinite(raw.valueIdr) && raw.valueIdr >= 100
			? Math.trunc(raw.valueIdr)
			: DEFAULT_POINT_RULES.valueIdr;
	const maxRedeemRatio =
		typeof raw?.maxRedeemRatio === 'number' &&
		Number.isFinite(raw.maxRedeemRatio) &&
		raw.maxRedeemRatio > 0 &&
		raw.maxRedeemRatio <= 1
			? raw.maxRedeemRatio
			: DEFAULT_POINT_RULES.maxRedeemRatio;

	return { earnUnitIdr, valueIdr, maxRedeemRatio };
}

export function resolveCmsConfig(
	settings?: Pick<CompanySettings, 'companyName' | 'cmsConfig'> | null
): ResolvedCmsConfig {
	const companyName = settings?.companyName || 'Adasewa.id';
	const raw: CompanyCmsConfig = settings?.cmsConfig ?? {};

	return {
		faqs:
			Array.isArray(raw.faqs) && raw.faqs.length > 0
				? raw.faqs
				: getDefaultFaqs(companyName),
		rentalSteps:
			Array.isArray(raw.rentalSteps) && raw.rentalSteps.length > 0
				? raw.rentalSteps
				: getDefaultRentalSteps(companyName),
		deliveryRegions:
			Array.isArray(raw.deliveryRegions) && raw.deliveryRegions.length > 0
				? raw.deliveryRegions
				: DEFAULT_DELIVERY_REGIONS,
		rentalTerms:
			Array.isArray(raw.rentalTerms) && raw.rentalTerms.length > 0
				? raw.rentalTerms
				: getDefaultRentalTerms(),
		popularSearches:
			Array.isArray(raw.popularSearches) && raw.popularSearches.length > 0
				? raw.popularSearches
				: DEFAULT_POPULAR_SEARCHES,
		infoSources:
			Array.isArray(raw.infoSources) && raw.infoSources.length > 0
				? raw.infoSources
				: DEFAULT_INFO_SOURCES,
		pointRules: resolvePointRules(settings)
	};
}
