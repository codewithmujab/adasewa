<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { authClient } from '#lib/auth-client';
	import { rentalCart } from '#lib/stores/cart.svelte';
	import type { RentalOrder, RentalOrderItem } from '#lib/server/db/schema';
	import type { ApiResponse } from '#lib/types/api';
	import { formatRupiah } from '#lib/utils/catalog';
	import {
		PAYMENT_METHODS,
		buildOrderPaymentWhatsAppUrl,
		formatDateId,
		getDeliveryFee,
		getPaymentDestinationInfo,
		getPaymentInstruction,
		getTodayIsoDate,
		resolvePaymentWhatsAppNumber,
		type PaymentMethodId
	} from '#lib/utils/orders';
	import {
		calculateEarnedPoints,
		calculateMaxRedeemablePoints,
		calculatePointDiscountIdr
	} from '#lib/utils/points';
	import {
		calculatePromoDiscount,
		formatPromoBadge,
		formatPromoDetail,
		normalizePromoCode
	} from '#lib/utils/promo';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();
	const today = getTodayIsoDate();

	// State Auth Inline (jika pemesan belum login saat masuk checkout)
	let authMode = $state<'signup' | 'signin'>('signup');
	let authSignupStep = $state<'form' | 'otp'>('form');
	let authName = $state('');
	let authEmail = $state('');
	let authPassword = $state('');
	let authOtpCode = $state('');
	let authBusy = $state(false);
	let authSigningOut = $state(false);
	let authResendingOtp = $state(false);
	let authResendCooldown = $state(0);
	let authError = $state<string | null>(null);
	let authInfo = $state<string | null>(null);

	$effect(() => {
		if (authResendCooldown <= 0) return;
		const timer = setInterval(() => {
			authResendCooldown = Math.max(0, authResendCooldown - 1);
		}, 1000);
		return () => clearInterval(timer);
	});

	// State Form Checkout
	let customerName = $state('');
	let customerPhone = $state('');
	let emergencyPhone = $state('');
	let deliveryMethod = $state<'delivery' | 'pickup'>('delivery');
	let deliveryRegion = $state<string>('');
	let deliveryAddress = $state('');
	let deliveryRegions = $derived(data.cmsConfig.deliveryRegions);
	let infoSources = $derived(data.cmsConfig.infoSources);
	let pointRules = $derived(data.cmsConfig.pointRules);
	interface AppliedPromoInfo {
		id: string;
		code: string;
		title: string;
		branchId?: string | null;
		discountType: string;
		discountValue: number;
		maxDiscountAmount: number | null;
		minOrderAmount: number;
	}

	let activeBranch = $derived(
		data.branches.find((b) => b.id === rentalCart.branchId) ?? data.branches[0] ?? null
	);

	let branchEligiblePromos = $derived(
		data.activePromos.filter((p) => !p.branchId || p.branchId === activeBranch?.id)
	);

	function handleBranchSwitch(branch: (typeof data.branches)[number]): void {
		rentalCart.selectBranch(branch);
		if (appliedPromo && appliedPromo.branchId && appliedPromo.branchId !== branch.id) {
			appliedPromo = null;
			promoError = `Promo sebelumnya tidak berlaku untuk ${branch.name}.`;
		}
	}

	let paymentMethod = $state<PaymentMethodId>('bank_transfer');
	let promoCodeInput = $state('');
	let appliedPromo = $state<AppliedPromoInfo | null>(null);
	let promoBusy = $state(false);
	let promoError = $state<string | null>(null);
	let usePoints = $state(false);
	let pointsToRedeem = $state(0);
	let infoSource = $state('');
	let notes = $state('');

	let submitting = $state(false);
	let submitError = $state<string | null>(null);
	let fieldErrors = $state<Record<string, string[]>>({});
	let copiedField = $state<string | null>(null);

	async function copyText(key: string, value: string): Promise<void> {
		try {
			await navigator.clipboard.writeText(value);
			copiedField = key;
			setTimeout(() => {
				if (copiedField === key) copiedField = null;
			}, 2000);
		} catch {
			// Abaikan jika browser membatasi clipboard
		}
	}

	$effect(() => {
		const validRegions = deliveryRegions;
		const validSources = infoSources;

		if (!deliveryRegion && validRegions[0]) {
			deliveryRegion = validRegions[0].value;
		}
		if (!infoSource && validSources[0]) {
			infoSource = validSources[0];
		}

		if (data.currentUser) {
			if (!customerName) customerName = data.currentUser.name;
			if (!customerPhone && data.currentUser.phone) {
				customerPhone = data.currentUser.phone;
			}
			if (!emergencyPhone && data.currentUser.emergencyPhone) {
				emergencyPhone = data.currentUser.emergencyPhone;
			}
			if (
				data.currentUser.deliveryRegion &&
				validRegions.some((r) => r.value === data.currentUser?.deliveryRegion)
			) {
				deliveryRegion = data.currentUser.deliveryRegion;
			}
			if (!deliveryAddress && data.currentUser.deliveryAddress) {
				deliveryAddress = data.currentUser.deliveryAddress;
			}
		}

		if (data.lastOrderProfile) {
			if (!customerPhone) customerPhone = data.lastOrderProfile.customerPhone;
			if (!emergencyPhone && data.lastOrderProfile.emergencyPhone) {
				emergencyPhone = data.lastOrderProfile.emergencyPhone;
			}
			if (
				!data.currentUser?.deliveryRegion &&
				data.lastOrderProfile.deliveryRegion &&
				validRegions.some((r) => r.value === data.lastOrderProfile?.deliveryRegion)
			) {
				deliveryRegion = data.lastOrderProfile.deliveryRegion;
			}
			if (!deliveryAddress && data.lastOrderProfile.deliveryAddress) {
				deliveryAddress = data.lastOrderProfile.deliveryAddress;
			}
		}
	});

	let availablePaymentMethods = $derived(
		PAYMENT_METHODS.filter((method) =>
			deliveryMethod === 'delivery' ? method.deliveryAllowed : method.pickupAllowed
		)
	);
	let selectedPayDestination = $derived(
		getPaymentDestinationInfo(
			paymentMethod,
			data.settings,
			activeBranch?.name,
			activeBranch?.address
		)
	);
	let selectedPayInstruction = $derived(
		getPaymentInstruction(paymentMethod, data.settings, activeBranch?.name, activeBranch?.address)
	);
	let targetPaymentWa = $derived(
		resolvePaymentWhatsAppNumber(data.settings, activeBranch?.whatsapp)
	);

	$effect(() => {
		if (deliveryMethod === 'delivery' && paymentMethod === 'cod_kios') {
			paymentMethod = 'bank_transfer';
		}
	});

	let deliveryFee = $derived(
		deliveryMethod === 'pickup'
			? 0
			: (activeBranch?.deliveryFeeDefault ?? getDeliveryFee(deliveryMethod, deliveryRegion))
	);
	let promoDiscount = $derived(
		appliedPromo ? calculatePromoDiscount(appliedPromo, rentalCart.estimatedSubtotal) : 0
	);
	let subtotalAfterPromo = $derived(Math.max(0, rentalCart.estimatedSubtotal - promoDiscount));
	let availablePoints = $derived(data.currentUser?.pointBalance ?? 0);
	let maxRedeemablePoints = $derived(
		calculateMaxRedeemablePoints(subtotalAfterPromo, availablePoints, pointRules)
	);
	let effectivePointsToRedeem = $derived(
		usePoints ? Math.max(0, Math.min(maxRedeemablePoints, Math.trunc(Number(pointsToRedeem) || 0))) : 0
	);
	let pointsDiscount = $derived(calculatePointDiscountIdr(effectivePointsToRedeem, pointRules));
	let grandTotal = $derived(
		Math.max(0, rentalCart.estimatedSubtotal + deliveryFee - promoDiscount - pointsDiscount)
	);
	let estimatedEarnedPoints = $derived(
		calculateEarnedPoints(rentalCart.estimatedSubtotal, null, pointRules)
	);

	async function applyPromoCode(rawCode?: string): Promise<void> {
		const codeToCheck = normalizePromoCode(rawCode ?? promoCodeInput);
		if (!codeToCheck) {
			promoError = 'Masukkan kode promo terlebih dahulu.';
			return;
		}
		promoCodeInput = codeToCheck;
		promoBusy = true;
		promoError = null;

		try {
			const response = await fetch('/api/promos/validate', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					code: codeToCheck,
					subtotalAmount: rentalCart.estimatedSubtotal,
					branchId: activeBranch?.id ?? null
				})
			});

			const result = (await response.json()) as ApiResponse<{
				promo: AppliedPromoInfo;
				discountAmount: number;
			}>;

			if (!response.ok || !result.success || !result.data) {
				appliedPromo = null;
				promoError = result.message || 'Kode promo tidak dapat digunakan.';
				return;
			}

			appliedPromo = result.data.promo;
			promoError = null;
		} catch {
			promoError = 'Gangguan jaringan saat mengecek kode promo.';
		} finally {
			promoBusy = false;
		}
	}

	function removePromo(): void {
		appliedPromo = null;
		promoCodeInput = '';
		promoError = null;
	}

	function resetInlineOtpState(): void {
		authSignupStep = 'form';
		authOtpCode = '';
		authError = null;
		authInfo = null;
	}

	async function sendCheckoutRegistrationOtp(): Promise<boolean> {
		authError = null;
		authInfo = null;
		const response = await fetch('/api/register-otp/send', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				name: authName.trim(),
				email: authEmail.trim(),
				password: authPassword
			})
		});
		const result = (await response.json()) as ApiResponse<{
			email: string;
			expiresMinutes: number;
			cooldownSeconds: number;
		}>;
		if (!response.ok || !result.success) {
			authError = result.message || 'Gagal mengirim kode OTP ke email Anda.';
			return false;
		}
		authSignupStep = 'otp';
		authOtpCode = '';
		authResendCooldown = result.data?.cooldownSeconds ?? 60;
		authInfo =
			result.message ||
			`Kode OTP 6 digit telah dikirim ke ${authEmail.trim()}. Cek kotak masuk atau folder Spam.`;
		return true;
	}

	async function handleCheckoutResendOtp(): Promise<void> {
		if (authResendCooldown > 0 || authResendingOtp) return;
		authResendingOtp = true;
		try {
			await sendCheckoutRegistrationOtp();
		} catch {
			authError = 'Gangguan jaringan saat mengirim ulang OTP.';
		} finally {
			authResendingOtp = false;
		}
	}

	async function handleCheckoutSignOut(): Promise<void> {
		if (authSigningOut) return;
		authSigningOut = true;
		try {
			await authClient.signOut();
			await invalidateAll();
		} finally {
			authSigningOut = false;
		}
	}

	async function handleInlineAuth(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		authError = null;
		authBusy = true;

		try {
			if (authMode === 'signup') {
				if (authSignupStep === 'form') {
					await sendCheckoutRegistrationOtp();
					return;
				}

				const cleanOtp = authOtpCode.replace(/\D/g, '').slice(0, 6);
				if (cleanOtp.length !== 6) {
					authError = 'Masukkan 6 digit kode OTP yang dikirim ke email Anda.';
					return;
				}

				const response = await fetch('/api/register-otp/verify', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						name: authName.trim(),
						email: authEmail.trim(),
						password: authPassword,
						otp: cleanOtp
					})
				});
				const result = (await response.json()) as ApiResponse<unknown>;
				if (!response.ok || !result.success) {
					authError = result.message || 'Kode OTP tidak valid. Periksa kembali email Anda.';
					return;
				}
				customerName = authName.trim();
				resetInlineOtpState();
			} else {
				const res = await authClient.signIn.email({
					email: authEmail.trim(),
					password: authPassword
				});
				if (res.error) {
					authError = res.error.message || 'Email atau kata sandi tidak cocok.';
					return;
				}
			}

			await invalidateAll();
		} catch {
			authError = 'Gangguan jaringan saat menghubungi server autentikasi.';
		} finally {
			authBusy = false;
		}
	}

	async function handleCreateOrder(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		if (rentalCart.items.length === 0) return;

		submitting = true;
		submitError = null;
		fieldErrors = {};

		try {
			const response = await fetch('/api/orders', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					branchId: activeBranch?.id ?? undefined,
					customerName: customerName.trim(),
					customerPhone: customerPhone.trim(),
					emergencyPhone: emergencyPhone.trim() || null,
					deliveryMethod,
					deliveryRegion:
						deliveryMethod === 'delivery'
							? deliveryRegion
							: `Ambil di Kios ${activeBranch?.name ?? ''}`.trim(),
					deliveryAddress: deliveryMethod === 'delivery' ? deliveryAddress.trim() : null,
					startDate: rentalCart.startDate,
					endDate: rentalCart.endDate,
					paymentMethod,
					promoCode: appliedPromo && promoDiscount > 0 ? appliedPromo.code : null,
					pointsToRedeem: effectivePointsToRedeem,
					infoSource: infoSource || null,
					notes: notes.trim() || null,
					items: rentalCart.items.map((item) => ({
						itemId: item.itemId,
						variant: item.variant,
						quantity: item.quantity
					}))
				})
			});

			const result = (await response.json()) as ApiResponse<
				RentalOrder & { items: RentalOrderItem[] }
			>;

			if (!response.ok || !result.success || !result.data) {
				submitError = result.message || 'Gagal membuat pesanan. Periksa kembali isian Anda.';
				fieldErrors = result.errors ?? {};
				return;
			}

			const createdOrder = result.data;
			const createdCode = createdOrder.orderCode;
			const waUrl = buildOrderPaymentWhatsAppUrl({
				order: createdOrder,
				items: createdOrder.items,
				settings: data.settings
			});

			rentalCart.clear();
			const openedWa = window.open(waUrl, '_blank', 'noopener,noreferrer');
			const query = openedWa ? '?wa=1' : '?wa=1&openWa=1';
			await goto(`/akun/pesanan/${createdCode}${query}`, { refreshAll: true });
		} catch {
			submitError = 'Gangguan jaringan saat menyimpan transaksi pesanan.';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>Checkout &amp; Pembayaran — {data.settings.companyName}</title>
</svelte:head>

<section class="bg-surface py-10 pb-24 text-neutral-950 sm:py-14 dark:bg-black dark:text-white">
	<div class="mx-auto max-w-6xl px-6">
		<div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
			<div>
				<span
					class="inline-flex rounded-full border border-neutral-200 bg-white px-3.5 py-1 text-xs font-bold tracking-wide text-neutral-600 uppercase dark:border-white/15 dark:bg-white/[0.06] dark:text-neutral-300"
				>
					Langkah 2 dari 2
				</span>
				<h1 class="mt-3 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
					Checkout &amp; Pembayaran
				</h1>
				<p class="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
					Lengkapi akun pemesan, alamat pengiriman, dan metode pembayaran untuk mencatat transaksi.
				</p>
			</div>

			<a
				href="/keranjang"
				class="inline-flex items-center rounded-full border border-neutral-300 bg-white px-5 py-2.5 text-sm font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
			>
				← Ubah Isi Keranjang
			</a>
		</div>

		{#if rentalCart.items.length === 0}
			<div
				class="mt-10 rounded-[2.5rem] border border-neutral-200/90 bg-white p-14 text-center shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
			>
				<h2 class="text-xl font-bold text-neutral-950 dark:text-white">
					Belum ada barang di keranjang
				</h2>
				<p class="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
					Pilih barang di katalog terlebih dahulu sebelum masuk ke halaman checkout.
				</p>
				<a
					href="/katalog"
					class="mt-6 inline-flex rounded-full bg-neutral-950 px-8 py-3.5 text-sm font-bold text-white transition hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
				>
					Buka Katalog Barang
				</a>
			</div>
		{:else}
			<div class="mt-8 grid gap-8 lg:grid-cols-12">
				<!-- Kiri: Cabang Aktif + Gate Registrasi/Login ATAU Form Alamat & Pembayaran -->
				<div class="space-y-6 lg:col-span-7">
					<!-- Cabang Penyewaan Aktif -->
					{#if data.branches.length > 0}
						<div
							class="rounded-[2rem] border border-emerald-200 bg-emerald-50 p-5 sm:p-6 dark:border-emerald-400/25 dark:bg-emerald-400/10"
						>
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div>
									<p
										class="text-xs font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-300"
									>
										📍 Cabang Penyewaan Dipilih
									</p>
									<p class="mt-0.5 text-base font-semibold text-neutral-950 dark:text-white">
										{activeBranch?.name ?? 'Belum dipilih'}
									</p>
									{#if activeBranch}
										<p class="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
											Kios: {activeBranch.address}
										</p>
										<p class="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
											WA CS Cabang: <strong class="text-neutral-950 dark:text-white"
												>{activeBranch.phone}</strong
											> · Jam:
											{activeBranch.operatingHours}
										</p>
									{/if}
								</div>
								<div class="flex flex-wrap gap-1.5">
									{#each data.branches as branch (branch.id)}
										<button
											type="button"
											onclick={() => handleBranchSwitch(branch)}
											class="rounded-full px-3.5 py-1.5 text-xs font-bold transition {activeBranch?.id ===
											branch.id
												? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
												: 'border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-950 hover:text-neutral-950 dark:border-white/20 dark:bg-black/60 dark:text-neutral-200 dark:hover:border-white dark:hover:text-white'}"
										>
											{branch.name}
										</button>
									{/each}
								</div>
							</div>
						</div>
					{/if}

					{#if !data.isAuthenticated || !data.currentUser}
						<div
							class="rounded-[2.25rem] border border-neutral-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
						>
							<div>
								<span
									class="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3.5 py-1 text-xs font-bold text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-300"
								>
									Akun Pemesan Diperlukan
								</span>
								<h2 class="mt-3 text-xl font-bold tracking-tight text-neutral-950 dark:text-white">
									Daftar atau Masuk untuk Melanjutkan Pembayaran
								</h2>
								<p class="mt-1.5 text-sm text-neutral-500 dark:text-neutral-400">
									Dengan akun pemesan, riwayat transaksi, invoice, status pembayaran, dan jadwal
									pengembalian barang Anda tersimpan rapi di Dashboard Pemesan.
								</p>
							</div>

							<div
								class="mt-6 grid grid-cols-2 rounded-full border border-neutral-200 bg-surface p-1 text-xs font-bold dark:border-white/15 dark:bg-black"
							>
								<button
									type="button"
									onclick={() => {
										authMode = 'signup';
										resetInlineOtpState();
									}}
									class="rounded-full py-2.5 transition {authMode === 'signup'
										? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
										: 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
								>
									Daftar Pemesan Baru
								</button>
								<button
									type="button"
									onclick={() => {
										authMode = 'signin';
										resetInlineOtpState();
									}}
									class="rounded-full py-2.5 transition {authMode === 'signin'
										? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
										: 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
								>
									Sudah Punya Akun? Masuk
								</button>
							</div>

							{#if authError}
								<div
									role="alert"
									class="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
								>
									{authError}
								</div>
							{/if}

							{#if authInfo && authMode === 'signup' && authSignupStep === 'otp'}
								<div
									class="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
								>
									{authInfo}
								</div>
							{/if}

							<form onsubmit={handleInlineAuth} class="mt-5 space-y-4">
								{#if authMode === 'signup' && authSignupStep === 'otp'}
									<div
										class="rounded-2xl border border-neutral-200 bg-surface p-4 text-xs dark:border-white/15 dark:bg-black"
									>
										<div class="flex items-center justify-between gap-2">
											<span class="text-neutral-500 dark:text-neutral-400"
												>Verifikasi Email:</span
											>
											<button
												type="button"
												onclick={resetInlineOtpState}
												class="font-bold text-neutral-900 underline dark:text-white"
											>
												Ubah Email
											</button>
										</div>
										<p class="mt-1 font-mono text-sm font-bold text-neutral-950 dark:text-white">
											{authEmail.trim()}
										</p>
									</div>

									<div>
										<label
											for="co-auth-otp"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Kode OTP 6 Digit *
										</label>
										<input
											id="co-auth-otp"
											type="text"
											inputmode="numeric"
											autocomplete="one-time-code"
											required
											maxlength="6"
											value={authOtpCode}
											oninput={(e) => {
												authOtpCode = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
											}}
											placeholder="000000"
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3.5 text-center font-mono text-2xl font-bold tracking-[0.4em] text-neutral-950 placeholder:tracking-[0.2em] placeholder:text-neutral-300 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-700 dark:focus:border-white"
										/>
										<p class="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
											Masukkan 6 digit angka yang dikirim ke email Anda (berlaku 10 menit).
										</p>
									</div>

									<button
										type="submit"
										disabled={authBusy || authOtpCode.length !== 6}
										class="w-full rounded-full bg-neutral-950 px-6 py-4 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
									>
										{authBusy ? 'Memverifikasi...' : 'Verifikasi OTP & Lanjut Isi Alamat →'}
									</button>

									<div class="text-center text-xs text-neutral-500 dark:text-neutral-400">
										Belum menerima email?
										<button
											type="button"
											disabled={authResendCooldown > 0 || authResendingOtp}
											onclick={handleCheckoutResendOtp}
											class="ml-1 font-bold text-neutral-950 underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50 dark:text-white"
										>
											{#if authResendingOtp}
												Mengirim ulang...
											{:else if authResendCooldown > 0}
												Kirim ulang ({authResendCooldown} dtk)
											{:else}
												Kirim Ulang OTP
											{/if}
										</button>
									</div>
								{:else}
									{#if authMode === 'signup'}
										<div>
											<label
												for="co-auth-name"
												class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
											>
												Nama Lengkap *
											</label>
											<input
												id="co-auth-name"
												type="text"
												required
												minlength="2"
												bind:value={authName}
												placeholder="Nama lengkap sesuai identitas"
												class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
											/>
										</div>
									{/if}

									<div>
										<label
											for="co-auth-email"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Email *
										</label>
										<input
											id="co-auth-email"
											type="email"
											required
											bind:value={authEmail}
											placeholder="email@anda.com"
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
										/>
										{#if authMode === 'signup'}
											<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
												Kode OTP 6 digit akan dikirim ke email ini untuk verifikasi.
											</p>
										{/if}
									</div>

									<div>
										<div class="flex items-center justify-between gap-2">
											<label
												for="co-auth-pass"
												class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
											>
												Kata Sandi *
											</label>
											{#if authMode === 'signin'}
												<a
													href="/login?mode=forgot&redirectTo=%2Fcheckout"
													class="text-xs font-semibold text-neutral-600 underline transition hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
												>
													Lupa kata sandi?
												</a>
											{/if}
										</div>
										<input
											id="co-auth-pass"
											type="password"
											required
											minlength="8"
											bind:value={authPassword}
											placeholder="Minimal 8 karakter"
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
										/>
									</div>

									<button
										type="submit"
										disabled={authBusy}
										class="w-full rounded-full bg-neutral-950 px-6 py-4 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
									>
										{#if authBusy}
											{authMode === 'signup' ? 'Mengirim Kode OTP...' : 'Memproses...'}
										{:else if authMode === 'signup'}
											Kirim Kode OTP ke Email →
										{:else}
											Masuk &amp; Lanjut Isi Alamat →
										{/if}
									</button>
								{/if}
							</form>
						</div>
					{:else}
						<!-- Banner User Sudah Login -->
						<div
							class="flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] border border-neutral-200/90 bg-white px-5 py-3.5 shadow-sm dark:border-white/15 dark:bg-[#0e0e12] dark:shadow-none"
						>
							<div class="text-xs text-neutral-600 dark:text-neutral-300">
								<span class="font-bold text-neutral-950 dark:text-white"
									>Masuk sebagai {data.currentUser.name}</span
								>
								<span class="text-neutral-500 dark:text-neutral-400">
									({data.currentUser.email})</span
								>
							</div>
							<div class="flex items-center gap-3">
								<a
									href="/akun"
									class="text-xs font-bold text-emerald-700 underline dark:text-emerald-300"
								>
									Dashboard Pemesan
								</a>
								<button
									type="button"
									disabled={authSigningOut}
									onclick={handleCheckoutSignOut}
									class="rounded-full border border-neutral-300 px-3 py-1 text-xs font-bold text-neutral-600 transition hover:border-red-500 hover:text-red-600 disabled:opacity-50 dark:border-white/20 dark:text-neutral-300 dark:hover:border-red-400 dark:hover:text-red-300"
								>
									{authSigningOut ? 'Keluar...' : 'Keluar'}
								</button>
							</div>
						</div>

						<form onsubmit={handleCreateOrder} class="space-y-6">
							{#if submitError}
								<div
									role="alert"
									class="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
								>
									{submitError}
								</div>
							{/if}

							<!-- 1. Data Pemesan -->
							<section
								class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
							>
								<h2 class="text-base font-bold text-neutral-950 dark:text-white">
									1. Data Pemesan &amp; Kontak
								</h2>
								<div class="mt-4 grid gap-4 sm:grid-cols-2">
									<div class="sm:col-span-2">
										<label
											for="co-name"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Nama Lengkap Pemesan *
										</label>
										<input
											id="co-name"
											type="text"
											required
											bind:value={customerName}
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:focus:border-white"
										/>
										{#if fieldErrors.customerName?.[0]}
											<p class="mt-1 text-xs text-red-600 dark:text-red-400">
												{fieldErrors.customerName[0]}
											</p>
										{/if}
									</div>

									<div>
										<label
											for="co-phone"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Nomor HP / WhatsApp Aktif *
										</label>
										<input
											id="co-phone"
											type="tel"
											required
											bind:value={customerPhone}
											placeholder="0812xxxxxxxx"
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
										/>
										{#if fieldErrors.customerPhone?.[0]}
											<p class="mt-1 text-xs text-red-600 dark:text-red-400">
												{fieldErrors.customerPhone[0]}
											</p>
										{/if}
									</div>

									<div>
										<label
											for="co-emg"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Nomor HP Darurat (Keluarga/Rekan)
										</label>
										<input
											id="co-emg"
											type="tel"
											bind:value={emergencyPhone}
											placeholder="08xxxxxxxxxx (disarankan)"
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
										/>
									</div>
								</div>
							</section>

							<!-- 2. Jadwal Sewa & Pengembalian -->
							<section
								class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
							>
								<div class="flex items-center justify-between gap-2">
									<h2 class="text-base font-bold text-neutral-950 dark:text-white">
										2. Tanggal Pemakaian &amp; Pengembalian
									</h2>
									<span
										class="rounded-full bg-neutral-950 px-3.5 py-1 text-xs font-semibold text-white dark:bg-white dark:text-black"
									>
										{rentalCart.durationDays} hari
									</span>
								</div>
								<div class="mt-4 grid gap-4 sm:grid-cols-2">
									<div>
										<label
											for="co-start"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Mulai Tanggal Pemakaian *
										</label>
										<input
											id="co-start"
											type="date"
											required
											min={today}
											value={rentalCart.startDate}
											onchange={(e) => rentalCart.setDates(e.currentTarget.value, rentalCart.endDate)}
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
										/>
									</div>
									<div>
										<label
											for="co-end"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Sampai Tanggal (Batas Pengembalian) *
										</label>
										<input
											id="co-end"
											type="date"
											required
											min={rentalCart.startDate || today}
											value={rentalCart.endDate}
											onchange={(e) => rentalCart.setDates(rentalCart.startDate, e.currentTarget.value)}
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm font-semibold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
										/>
									</div>
								</div>
							</section>

							<!-- 3. Pengiriman & Alamat -->
							<section
								class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
							>
								<h2 class="text-base font-bold text-neutral-950 dark:text-white">
									3. Metode Pengiriman &amp; Alamat
								</h2>

								<div class="mt-4 grid gap-3 sm:grid-cols-2">
									<button
										type="button"
										onclick={() => (deliveryMethod = 'delivery')}
										class="rounded-[1.5rem] border p-4 text-left transition {deliveryMethod === 'delivery'
											? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
											: 'border-neutral-200 bg-surface text-neutral-950 hover:border-neutral-400 dark:border-white/15 dark:bg-black dark:text-white dark:hover:border-white/40'}"
									>
										<p class="text-sm font-bold">Antar ke Lokasi (Delivery)</p>
										<p
											class="mt-1 text-xs {deliveryMethod === 'delivery'
												? 'text-neutral-300 dark:text-neutral-700'
												: 'text-neutral-500 dark:text-neutral-400'}"
										>
											Tarif dasar {activeBranch?.name ?? 'cabang'}: {formatRupiah(
												activeBranch?.deliveryFeeDefault ?? 25000
											)}
										</p>
									</button>

									<button
										type="button"
										onclick={() => (deliveryMethod = 'pickup')}
										class="rounded-[1.5rem] border p-4 text-left transition {deliveryMethod === 'pickup'
											? 'border-neutral-950 bg-neutral-950 text-white dark:border-white dark:bg-white dark:text-black'
											: 'border-neutral-200 bg-surface text-neutral-950 hover:border-neutral-400 dark:border-white/15 dark:bg-black dark:text-white dark:hover:border-white/40'}"
									>
										<p class="text-sm font-bold">
											Ambil di Kios {activeBranch?.name ?? ''}
										</p>
										<p
											class="mt-1 text-xs {deliveryMethod === 'pickup'
												? 'text-neutral-300 dark:text-neutral-700'
												: 'text-neutral-500 dark:text-neutral-400'}"
										>
											Gratis ongkir (Rp 0) · {activeBranch?.address ?? 'Ambil & kembali di kios'}
										</p>
									</button>
								</div>

								{#if deliveryMethod === 'delivery'}
									<div class="mt-5 space-y-4">
										<div>
											<label
												for="co-region"
												class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
											>
												Wilayah Delivery *
											</label>
											<select
												id="co-region"
												bind:value={deliveryRegion}
												class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
											>
												{#each deliveryRegions as reg (reg.value)}
													<option
														value={reg.value}
														class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
													>
														{reg.label} — {reg.areas}
													</option>
												{/each}
											</select>
										</div>

										<div>
											<label
												for="co-address"
												class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
											>
												Alamat Pengiriman Lengkap *
											</label>
											<textarea
												id="co-address"
												rows="3"
												required
												bind:value={deliveryAddress}
												placeholder="Nama jalan, nomor rumah/gedung, patokan, kecamatan & kota..."
												class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
											></textarea>
											{#if fieldErrors.deliveryAddress?.[0]}
												<p class="mt-1 text-xs text-red-600 dark:text-red-400">
													{fieldErrors.deliveryAddress[0]}
												</p>
											{/if}
										</div>
									</div>
								{/if}
							</section>

							<!-- 4. Metode Pembayaran (Manual Direct WhatsApp) -->
							<section
								class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
							>
								<div class="flex flex-wrap items-center justify-between gap-2">
									<div>
										<h2 class="text-base font-bold text-neutral-950 dark:text-white">
											4. Pembayaran Manual via WhatsApp
										</h2>
										<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
											Pembayaran diproses manual ke
											<strong class="text-neutral-950 dark:text-white"
												>Rekening Resmi {data.settings.companyName}</strong
											>
											dengan konfirmasi langsung ke WhatsApp Admin (+{targetPaymentWa}).
										</p>
									</div>
									<span
										class="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-300"
									>
										Manual · Direct WhatsApp
									</span>
								</div>

								<div
									class="mt-4 rounded-[1.5rem] border border-emerald-200 bg-emerald-50/80 p-4 text-xs leading-relaxed text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-100"
								>
									<p class="font-bold text-emerald-800 dark:text-emerald-300">
										Alur Pembayaran Manual (Sementara)
									</p>
									<ol class="mt-1.5 list-decimal space-y-1 pl-4 text-neutral-700 dark:text-neutral-300">
										<li>
											Klik tombol <strong class="text-neutral-950 dark:text-white"
												>Buat Pesanan &amp; Bayar via WhatsApp</strong
											> — pesan WhatsApp otomatis terisi lengkap dengan data pesanan &amp; data pembayaran.
										</li>
										<li>
											Lakukan pembayaran sesuai nominal tagihan, lalu
											<strong class="text-neutral-950 dark:text-white"
												>lampirkan bukti transfer di chat WhatsApp</strong
											>.
										</li>
										<li>
											Admin akan melakukan <strong class="text-neutral-950 dark:text-white"
												>cek verifikasi pembayaran</strong
											> dan mengaktifkan status pesanan Anda menjadi Lunas &amp; Terkonfirmasi.
										</li>
									</ol>
								</div>

								<div class="mt-4 space-y-2.5">
									{#each availablePaymentMethods as method (method.id)}
										<label
											class="flex cursor-pointer items-start gap-3 rounded-[1.5rem] border p-4 transition {paymentMethod ===
											method.id
												? 'border-neutral-950 bg-neutral-100/80 dark:border-white dark:bg-white/[0.08]'
												: 'border-neutral-200 bg-surface hover:border-neutral-400 dark:border-white/15 dark:bg-black dark:hover:border-white/40'}"
										>
											<input
												type="radio"
												name="paymentMethod"
												value={method.id}
												bind:group={paymentMethod}
												class="mt-1 h-4 w-4 accent-neutral-950 dark:accent-white"
											/>
											<div>
												<p class="text-sm font-bold text-neutral-950 dark:text-white">
													{method.label}
												</p>
												<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
													{method.subtitle}
												</p>
											</div>
										</label>
									{/each}
								</div>

								<!-- Preview Data Pembayaran Tujuan -->
								<div
									class="mt-4 rounded-[1.5rem] border border-neutral-200 bg-surface p-4 dark:border-white/15 dark:bg-black/70"
								>
									<div class="flex flex-wrap items-start justify-between gap-3">
										<div>
											<p
												class="text-[11px] font-bold tracking-wider text-neutral-500 uppercase dark:text-neutral-400"
											>
												Data Pembayaran Tujuan
											</p>
											<p class="mt-1 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
												{selectedPayDestination.title}
											</p>
											<p class="mt-0.5 font-mono text-base font-bold text-neutral-950 dark:text-white">
												{selectedPayDestination.primaryValue}
											</p>
											<p class="text-xs text-neutral-500 dark:text-neutral-400">
												{selectedPayDestination.holderLine}
											</p>
										</div>
										{#if selectedPayDestination.copyValue}
											<button
												type="button"
												onclick={() =>
													copyText('account', selectedPayDestination.copyValue ?? '')}
												class="rounded-full border border-neutral-300 bg-white px-3.5 py-1.5 text-xs font-bold text-neutral-900 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-white/20 dark:bg-white/[0.06] dark:text-white dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
											>
												{copiedField === 'account'
													? '✓ Tersalin'
													: (selectedPayDestination.copyLabel ?? 'Salin')}
											</button>
										{/if}
									</div>

									{#if paymentMethod === 'qris'}
										{#if selectedPayDestination.qrisImageUrl}
											<div
												class="mt-4 rounded-2xl border border-neutral-200 bg-white p-4 text-center text-neutral-950"
											>
												<p class="text-[11px] font-bold tracking-wider text-neutral-500 uppercase">
													Scan QRIS — {selectedPayDestination.qrisMerchantName ||
														data.settings.companyName}
												</p>
												<img
													src={selectedPayDestination.qrisImageUrl}
													alt={`QRIS ${selectedPayDestination.qrisMerchantName || data.settings.companyName}`}
													class="mx-auto mt-3 max-h-72 w-auto max-w-full rounded-xl border border-neutral-100 object-contain"
												/>
												<p class="mt-3 text-sm font-extrabold text-neutral-950">
													Total Bayar: {formatRupiah(grandTotal)}
												</p>
												<p class="mt-0.5 text-[11px] text-neutral-500">
													Scan dari BCA Mobile, Livin, BRImo, GoPay, OVO, DANA, atau ShopeePay lalu
													simpan bukti bayar untuk dilampirkan di WhatsApp.
												</p>
												<div class="mt-3 flex flex-wrap items-center justify-center gap-2">
													<a
														href={selectedPayDestination.qrisImageUrl}
														download="qris-pembayaran.png"
														class="rounded-full bg-neutral-950 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
													>
														Unduh / Simpan QRIS
													</a>
													<a
														href={selectedPayDestination.qrisImageUrl}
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
												Gambar QRIS belum diunggah oleh admin. Setelah klik buat pesanan, silakan
												minta kode QRIS langsung melalui chat WhatsApp Admin yang terbuka.
											</div>
										{/if}
									{/if}

									<p
										class="mt-3 border-t border-neutral-200/80 pt-3 text-xs leading-relaxed text-neutral-600 dark:border-white/10 dark:text-neutral-300"
									>
										{selectedPayInstruction}
									</p>
								</div>

								<!-- Kode Promo & Voucher Diskon -->
								<div
									class="mt-5 rounded-[1.5rem] border border-rose-200 bg-rose-50 p-4 dark:border-rose-400/25 dark:bg-rose-500/10"
								>
									<p class="text-xs font-bold text-rose-800 dark:text-rose-200">
										Kode Promo / Voucher Diskon
									</p>
									<p class="mt-0.5 text-xs text-rose-700/80 dark:text-rose-300/80">
										Masukkan kode voucher atau klik promo yang tersedia di bawah.
									</p>

									{#if appliedPromo && promoDiscount > 0}
										<div
											class="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200"
										>
											<div>
												<p class="font-bold text-neutral-950 dark:text-white">
													✓ Kode <span class="font-mono">{appliedPromo.code}</span> diterapkan
												</p>
												<p class="text-xs text-emerald-700 dark:text-emerald-300">
													{appliedPromo.title} · Hemat {formatRupiah(promoDiscount)}
												</p>
											</div>
											<button
												type="button"
												onclick={removePromo}
												class="rounded-full border border-neutral-300 bg-white px-3.5 py-1 text-xs font-bold text-neutral-900 hover:border-red-500 hover:text-red-600 dark:border-white/25 dark:bg-black dark:text-white dark:hover:border-red-400 dark:hover:text-red-300"
											>
												Hapus
											</button>
										</div>
									{:else}
										<div class="mt-3 flex gap-2">
											<input
												type="text"
												bind:value={promoCodeInput}
												placeholder="Contoh: SEWABARU10"
												class="flex-1 rounded-full border border-neutral-300 bg-white px-4 py-2.5 font-mono text-xs font-bold text-neutral-950 uppercase placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
											/>
											<button
												type="button"
												disabled={promoBusy}
												onclick={() => applyPromoCode()}
												class="shrink-0 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-neutral-800 disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
											>
												{promoBusy ? 'Cek...' : 'Terapkan'}
											</button>
										</div>

										{#if promoError}
											<p class="mt-2 text-xs font-semibold text-red-600 dark:text-red-400">
												{promoError}
											</p>
										{/if}

										{#if branchEligiblePromos.length > 0}
											<div class="mt-3 flex flex-wrap gap-1.5">
												{#each branchEligiblePromos as p (p.id)}
													<button
														type="button"
														onclick={() => applyPromoCode(p.code)}
														title={formatPromoDetail(p)}
														class="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3.5 py-1 text-xs font-bold text-rose-700 transition hover:border-neutral-950 hover:bg-neutral-950 hover:text-white dark:border-rose-400/30 dark:bg-black dark:text-rose-200 dark:hover:border-white dark:hover:bg-white dark:hover:text-black"
													>
														<span class="font-mono">{p.code}</span>
														<span class="opacity-75">· {formatPromoBadge(p)}</span>
													</button>
												{/each}
											</div>
										{/if}
									{/if}
								</div>

								<!-- Rekening Poin Sewa (Redeem Poin) -->
								<div
									class="mt-5 rounded-[1.5rem] border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/25 dark:bg-amber-400/10"
								>
									<div class="flex flex-wrap items-center justify-between gap-2">
										<div>
											<p class="text-xs font-bold text-amber-800 dark:text-amber-200">
												★ Rekening Poin Anda: {availablePoints} Poin
											</p>
											<p class="text-xs text-amber-700/80 dark:text-amber-300/80">
												1 Poin = {formatRupiah(pointRules.valueIdr)} (maks. {Math.round(
													pointRules.maxRedeemRatio * 100
												)}% subtotal sewa)
											</p>
										</div>

										{#if maxRedeemablePoints > 0}
											<label
												class="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-neutral-950 dark:text-white"
											>
												<input
													type="checkbox"
													checked={usePoints}
													onchange={(e) => {
														usePoints = e.currentTarget.checked;
														pointsToRedeem = usePoints ? maxRedeemablePoints : 0;
													}}
													class="h-4 w-4 accent-neutral-950 dark:accent-white"
												/>
												<span>Gunakan Poin</span>
											</label>
										{/if}
									</div>

									{#if usePoints && maxRedeemablePoints > 0}
										<div
											class="mt-3 flex flex-wrap items-center gap-2.5 border-t border-amber-200 pt-3 dark:border-amber-400/20"
										>
											<input
												type="number"
												min="0"
												max={maxRedeemablePoints}
												bind:value={pointsToRedeem}
												class="w-28 rounded-full border border-amber-300 bg-white px-3.5 py-1.5 text-sm font-bold text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-amber-400/35 dark:bg-black dark:text-white dark:focus:border-white"
											/>
											<button
												type="button"
												onclick={() => (pointsToRedeem = maxRedeemablePoints)}
												class="rounded-full bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-600 dark:bg-amber-400 dark:text-black dark:hover:bg-amber-300"
											>
												Pakai Maksimal ({maxRedeemablePoints})
											</button>
											<span class="text-xs font-bold text-emerald-700 dark:text-emerald-300">
												Potongan −{formatRupiah(pointsDiscount)}
											</span>
										</div>
									{:else if availablePoints === 0 && estimatedEarnedPoints > 0}
										<p class="mt-2 text-xs text-amber-800/80 dark:text-amber-200/80">
											Setelah barang dikembalikan, Anda akan memperoleh
											<strong class="text-neutral-950 dark:text-white"
												>+{estimatedEarnedPoints.toLocaleString('id-ID')} Poin</strong
											> ke Rekening Poin Anda!
										</p>
									{/if}
								</div>
							</section>

							<!-- 5. Informasi Tambahan -->
							<section
								class="rounded-[2rem] border border-neutral-200/90 bg-white p-6 shadow-sm dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-none"
							>
								<h2 class="text-base font-bold text-neutral-950 dark:text-white">
									5. Informasi Tambahan (Opsional)
								</h2>
								<div class="mt-4 grid gap-4 sm:grid-cols-2">
									<div>
										<label
											for="co-source"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Tahu {data.settings.companyName} dari mana?
										</label>
										<select
											id="co-source"
											bind:value={infoSource}
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:[color-scheme:dark] dark:focus:border-white"
										>
											{#each infoSources as src (src)}
												<option
													value={src}
													class="bg-white text-neutral-950 dark:bg-neutral-950 dark:text-white"
													>{src}</option
												>
											{/each}
										</select>
									</div>

									<div class="sm:col-span-2">
										<label
											for="co-notes"
											class="block text-sm font-semibold text-neutral-600 dark:text-neutral-300"
										>
											Catatan Acara / Permintaan Khusus
										</label>
										<textarea
											id="co-notes"
											rows="2"
											bind:value={notes}
											placeholder="Mis. jam pengiriman yang diinginkan, butuh teknisi, atau catatan lain..."
											class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
										></textarea>
									</div>
								</div>
							</section>

							<button
								type="submit"
								disabled={submitting}
								class="flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-7 py-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60 dark:bg-emerald-500 dark:text-black dark:hover:bg-emerald-400"
							>
								{submitting
									? 'Menyiapkan Data Pembayaran WhatsApp...'
									: `Buat Pesanan & Bayar via WhatsApp (${formatRupiah(grandTotal)}) →`}
							</button>
						</form>
					{/if}
				</div>

				<!-- Kanan: Ringkasan Pesanan -->
				<aside class="lg:col-span-5">
					<div
						class="sticky top-24 rounded-[2.25rem] border-2 border-neutral-200/90 bg-white p-6 shadow-xl shadow-neutral-950/[0.05] dark:border-white/20 dark:bg-[#0d0d11] dark:shadow-2xl dark:shadow-black"
					>
						<h2 class="text-base font-bold text-neutral-950 dark:text-white">
							Ringkasan Pesanan ({rentalCart.totalUnits} unit)
						</h2>
						{#if activeBranch}
							<p class="mt-1 text-xs font-bold text-emerald-700 dark:text-emerald-300">
								📍 {activeBranch.name} ({activeBranch.code})
							</p>
						{/if}
						<p class="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
							Jadwal: {formatDateId(rentalCart.startDate)} – {formatDateId(rentalCart.endDate)} ({rentalCart.durationDays}
							hari)
						</p>

						<ul class="mt-5 divide-y divide-neutral-200/80 dark:divide-white/10">
							{#each rentalCart.items as item (item.key)}
								<li class="flex items-start justify-between gap-3 py-3 text-sm">
									<div class="min-w-0">
										<p class="font-bold text-neutral-950 dark:text-white">{item.name}</p>
										{#if item.variant}
											<p class="text-xs text-neutral-500 dark:text-neutral-400">
												Varian: {item.variant}
											</p>
										{/if}
										<p class="mt-0.5 text-xs text-neutral-500">
											{item.quantity} unit × {formatRupiah(item.pricePerDay)} × {rentalCart.durationDays}
											hari
										</p>
									</div>
									<p class="shrink-0 font-bold text-neutral-950 dark:text-white">
										{formatRupiah(item.pricePerDay * item.quantity * rentalCart.durationDays)}
									</p>
								</li>
							{/each}
						</ul>

						<dl
							class="mt-4 space-y-2.5 border-t border-neutral-200 pt-4 text-sm dark:border-white/15"
						>
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>Subtotal Sewa</dt>
								<dd class="font-semibold text-neutral-950 dark:text-white">
									{formatRupiah(rentalCart.estimatedSubtotal)}
								</dd>
							</div>
							<div class="flex justify-between text-neutral-500 dark:text-neutral-400">
								<dt>
									{deliveryMethod === 'delivery'
										? `Ongkir Delivery (${activeBranch?.name ?? deliveryRegion})`
										: `Ambil di Kios (${activeBranch?.name ?? 'Kios'})`}
								</dt>
								<dd class="font-semibold text-neutral-950 dark:text-white">
									{deliveryFee > 0 ? formatRupiah(deliveryFee) : 'Gratis (Rp 0)'}
								</dd>
							</div>
							{#if promoDiscount > 0 && appliedPromo}
								<div class="flex justify-between text-rose-700 dark:text-rose-300">
									<dt>Promo Diskon ({appliedPromo.code})</dt>
									<dd class="font-bold">−{formatRupiah(promoDiscount)}</dd>
								</div>
							{/if}
							{#if pointsDiscount > 0}
								<div class="flex justify-between text-emerald-700 dark:text-emerald-300">
									<dt>Potongan Poin ({effectivePointsToRedeem} Poin)</dt>
									<dd class="font-bold">−{formatRupiah(pointsDiscount)}</dd>
								</div>
							{/if}
						</dl>

						<div
							class="mt-4 flex items-baseline justify-between border-t border-neutral-300 pt-4 dark:border-white/20"
						>
							<span class="text-sm font-semibold text-neutral-950 dark:text-white"
								>Total Tagihan</span
							>
							<span class="text-2xl font-bold text-neutral-950 dark:text-white"
								>{formatRupiah(grandTotal)}</span
							>
						</div>

						<div
							class="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-200"
						>
							<p class="font-bold text-emerald-700 dark:text-emerald-300">
								★ Estimasi Bonus: +{estimatedEarnedPoints} Poin Sewa
							</p>
							<p class="mt-0.5 text-xs text-neutral-600 dark:text-neutral-300">
								Otomatis masuk ke <strong class="text-neutral-950 dark:text-white"
									>Rekening Poin</strong
								> Anda setelah seluruh barang dikembalikan dalam kondisi baik.
							</p>
						</div>
					</div>
				</aside>
			</div>
		{/if}
	</div>
</section>
