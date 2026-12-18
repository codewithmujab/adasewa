<script lang="ts">
	import { goto } from '$app/navigation';
	import { authClient } from '#lib/auth-client';
	import ThemeToggle from '#lib/components/ui/ThemeToggle.svelte';
	import type { ApiResponse } from '#lib/types/api';
	import type { PageData } from './$types';

	interface Props {
		data: PageData;
	}

	let { data }: Props = $props();

	let mode = $state<'signin' | 'signup' | 'forgot'>('signin');
	let signupStep = $state<'form' | 'otp'>('form');
	let forgotStep = $state<'email' | 'otp'>('email');
	let name = $state('');
	let email = $state('');
	let password = $state('');
	let newPassword = $state('');
	let confirmNewPassword = $state('');
	let otpCode = $state('');
	let submitting = $state(false);
	let resendingOtp = $state(false);
	let resendCooldown = $state(0);
	let errorMessage = $state<string | null>(null);
	let infoMessage = $state<string | null>(null);

	$effect(() => {
		mode = data.initialMode;
	});

	$effect(() => {
		if (resendCooldown <= 0) return;
		const timer = setInterval(() => {
			resendCooldown = Math.max(0, resendCooldown - 1);
		}, 1000);
		return () => clearInterval(timer);
	});

	function resetFlowState(): void {
		signupStep = 'form';
		forgotStep = 'email';
		otpCode = '';
		newPassword = '';
		confirmNewPassword = '';
		errorMessage = null;
		infoMessage = null;
	}

	async function sendRegistrationOtp(): Promise<boolean> {
		errorMessage = null;
		infoMessage = null;
		const response = await fetch('/api/register-otp/send', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				name: name.trim(),
				email: email.trim(),
				password
			})
		});
		const result = (await response.json()) as ApiResponse<{
			email: string;
			expiresMinutes: number;
			cooldownSeconds: number;
		}>;

		if (!response.ok || !result.success) {
			errorMessage =
				result.message || 'Gagal mengirim kode OTP. Periksa kembali alamat email Anda.';
			return false;
		}

		signupStep = 'otp';
		otpCode = '';
		resendCooldown = result.data?.cooldownSeconds ?? 60;
		infoMessage =
			result.message ||
			`Kode OTP 6 digit telah dikirim ke ${email.trim()}. Periksa kotak masuk atau folder Spam Anda.`;
		return true;
	}

	async function sendPasswordResetOtp(): Promise<boolean> {
		errorMessage = null;
		infoMessage = null;
		const response = await fetch('/api/password-reset/send', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				email: email.trim()
			})
		});
		const result = (await response.json()) as ApiResponse<{
			email: string;
			expiresMinutes: number;
			cooldownSeconds: number;
		}>;

		if (!response.ok || !result.success) {
			errorMessage =
				result.message || 'Gagal mengirim kode OTP reset sandi. Periksa kembali email Anda.';
			return false;
		}

		forgotStep = 'otp';
		otpCode = '';
		newPassword = '';
		confirmNewPassword = '';
		resendCooldown = result.data?.cooldownSeconds ?? 60;
		infoMessage =
			result.message ||
			`Kode OTP reset kata sandi telah dikirim ke ${email.trim()}. Periksa kotak masuk atau folder Spam Anda.`;
		return true;
	}

	async function handleResendOtp(): Promise<void> {
		if (resendCooldown > 0 || resendingOtp) return;
		resendingOtp = true;
		try {
			if (mode === 'forgot') {
				await sendPasswordResetOtp();
			} else {
				await sendRegistrationOtp();
			}
		} catch {
			errorMessage = 'Tidak dapat terhubung ke server untuk mengirim ulang OTP.';
		} finally {
			resendingOtp = false;
		}
	}

	async function handleSubmit(event: SubmitEvent): Promise<void> {
		event.preventDefault();
		errorMessage = null;
		submitting = true;

		try {
			if (mode === 'forgot') {
				if (forgotStep === 'email') {
					await sendPasswordResetOtp();
					return;
				}

				const cleanOtp = otpCode.replace(/\D/g, '').slice(0, 6);
				if (cleanOtp.length !== 6) {
					errorMessage = 'Masukkan 6 digit kode OTP dari email Anda.';
					return;
				}
				if (newPassword.length < 8) {
					errorMessage = 'Kata sandi baru minimal 8 karakter.';
					return;
				}
				if (newPassword !== confirmNewPassword) {
					errorMessage = 'Konfirmasi kata sandi baru tidak cocok.';
					return;
				}

				const response = await fetch('/api/password-reset/verify', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						email: email.trim(),
						otp: cleanOtp,
						newPassword
					})
				});
				const result = (await response.json()) as ApiResponse<unknown>;
				if (!response.ok || !result.success) {
					errorMessage = result.message || 'Gagal mereset kata sandi. Periksa kembali kode OTP.';
					return;
				}

				password = '';
				newPassword = '';
				confirmNewPassword = '';
				otpCode = '';
				forgotStep = 'email';
				mode = 'signin';
				infoMessage =
					result.message || 'Kata sandi berhasil diperbarui! Silakan masuk dengan sandi baru Anda.';
				return;
			}

			if (mode === 'signup') {
				if (signupStep === 'form') {
					await sendRegistrationOtp();
					return;
				}

				const cleanOtp = otpCode.replace(/\D/g, '').slice(0, 6);
				if (cleanOtp.length !== 6) {
					errorMessage = 'Masukkan 6 digit kode OTP yang dikirim ke email Anda.';
					return;
				}

				const response = await fetch('/api/register-otp/verify', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						name: name.trim(),
						email: email.trim(),
						password,
						otp: cleanOtp
					})
				});
				const result = (await response.json()) as ApiResponse<unknown>;
				if (!response.ok || !result.success) {
					errorMessage = result.message || 'Kode OTP tidak valid. Silakan periksa kembali.';
					return;
				}

				await goto(data.redirectTo ?? '/akun', { refreshAll: true });
			} else {
				const result = await authClient.signIn.email({
					email: email.trim(),
					password
				});
				if (result.error) {
					errorMessage =
						result.error.message ||
						(result.error.status && result.error.status >= 500
							? 'Server autentikasi sedang bermasalah. Coba beberapa saat lagi.'
							: 'Email atau kata sandi tidak valid.');
					return;
				}

				const userRole = (result.data?.user as { role?: string } | undefined)?.role;
				const defaultTarget =
					userRole === 'admin' || userRole === 'branch_admin' ? '/portal-asw' : '/akun';
				await goto(data.redirectTo ?? defaultTarget, { refreshAll: true });
			}
		} catch {
			errorMessage = 'Tidak dapat terhubung ke server autentikasi. Coba lagi beberapa saat.';
		} finally {
			submitting = false;
		}
	}
</script>

<svelte:head>
	<title>
		{mode === 'signup'
			? 'Daftar Akun'
			: mode === 'forgot'
				? 'Lupa Kata Sandi'
				: 'Masuk'} — {data.companyName}
	</title>
</svelte:head>

<main
	class="relative flex min-h-screen flex-col items-center justify-center bg-surface px-6 py-16 text-neutral-950 dark:bg-black dark:text-white"
>
	<div class="fixed top-5 right-5 z-20">
		<ThemeToggle variant="pill" />
	</div>

	<div class="w-full max-w-md">
		<div class="mb-8 text-center">
			<a
				href="/"
				class="inline-flex flex-col items-center gap-3 text-base font-semibold tracking-tight text-neutral-950 dark:text-white"
			>
				<img
					src={data.logoUrl}
					alt={data.companyName}
					class="h-16 w-16 rounded-full object-cover shadow-lg ring-1 ring-neutral-200 dark:shadow-xl dark:ring-2 dark:ring-white/25"
				/>
				<span>{data.companyName}</span>
			</a>
			<h1 class="mt-5 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl dark:text-white">
				{mode === 'signup'
					? 'Buat Akun Pemesan'
					: mode === 'forgot'
						? 'Reset Kata Sandi'
						: 'Masuk ke Akun Anda'}
			</h1>
			<p class="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
				{mode === 'signup'
					? 'Daftar gratis untuk menyimpan transaksi sewa, status pembayaran, dan jadwal pengembalian barang.'
					: mode === 'forgot'
						? 'Masukkan email akun Anda untuk menerima kode OTP 6 digit guna mengatur ulang kata sandi.'
						: 'Pantau pesanan sewa, Rekening Poin, dan jadwal pengembalian barang Anda.'}
			</p>
		</div>

		<div
			class="rounded-[2.25rem] border border-neutral-200 bg-white p-7 shadow-xl shadow-neutral-950/[0.04] sm:p-8 dark:border-white/15 dark:bg-[#0c0c0f] dark:shadow-2xl"
		>
			{#if mode !== 'forgot'}
				<div
					class="mb-6 grid grid-cols-2 rounded-full border border-neutral-200 bg-surface p-1 text-sm font-semibold dark:border-white/15 dark:bg-black"
				>
					<button
						type="button"
						onclick={() => {
							mode = 'signin';
							resetFlowState();
						}}
						class="rounded-full py-2.5 transition {mode === 'signin'
							? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
							: 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
					>
						Masuk
					</button>
					<button
						type="button"
						onclick={() => {
							mode = 'signup';
							resetFlowState();
						}}
						class="rounded-full py-2.5 transition {mode === 'signup'
							? 'bg-neutral-950 text-white dark:bg-white dark:text-black'
							: 'text-neutral-500 hover:text-neutral-950 dark:text-neutral-400 dark:hover:text-white'}"
					>
						Daftar Pemesan
					</button>
				</div>
			{/if}

			{#if errorMessage}
				<div
					role="alert"
					class="mb-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-200"
				>
					{errorMessage}
				</div>
			{/if}

			{#if infoMessage}
				<div
					class="mb-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
				>
					{infoMessage}
				</div>
			{/if}

			<form onsubmit={handleSubmit} class="space-y-4">
				{#if mode === 'forgot'}
					{#if forgotStep === 'email'}
						<div>
							<label
								for="forgot-email"
								class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
							>
								Email Akun Terdaftar
							</label>
							<input
								id="forgot-email"
								type="email"
								required
								bind:value={email}
								placeholder="nama@email.com"
								autocomplete="email"
								class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
							/>
							<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
								Berlaku untuk semua akun (Pemesan, Admin Cabang, maupun Owner).
							</p>
						</div>

						<button
							type="submit"
							disabled={submitting}
							class="mt-2 inline-flex w-full items-center justify-center rounded-full bg-neutral-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
						>
							{submitting ? 'Mengirim Kode OTP...' : 'Kirim Kode OTP Reset Sandi'}
						</button>
					{:else}
						<div
							class="rounded-2xl border border-neutral-200 bg-surface p-4 text-xs dark:border-white/15 dark:bg-black"
						>
							<div class="flex items-center justify-between gap-2">
								<span class="text-neutral-500 dark:text-neutral-400">Reset Sandi untuk:</span>
								<button
									type="button"
									onclick={() => {
										forgotStep = 'email';
										otpCode = '';
										errorMessage = null;
										infoMessage = null;
									}}
									class="font-bold text-neutral-900 underline hover:text-neutral-600 dark:text-white dark:hover:text-neutral-300"
								>
									Ubah Email
								</button>
							</div>
							<p class="mt-1 font-mono text-sm font-bold text-neutral-950 dark:text-white">
								{email.trim()}
							</p>
						</div>

						<div>
							<label
								for="reset-otp"
								class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
							>
								Kode OTP 6 Digit *
							</label>
							<input
								id="reset-otp"
								type="text"
								inputmode="numeric"
								autocomplete="one-time-code"
								required
								maxlength="6"
								value={otpCode}
								oninput={(e) => {
									otpCode = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
								}}
								placeholder="000000"
								class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.4em] text-neutral-950 placeholder:tracking-[0.2em] placeholder:text-neutral-300 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-700 dark:focus:border-white"
							/>
						</div>

						<div>
							<label
								for="reset-new-pw"
								class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
							>
								Kata Sandi Baru *
							</label>
							<input
								id="reset-new-pw"
								type="password"
								required
								minlength="8"
								bind:value={newPassword}
								placeholder="Minimal 8 karakter"
								autocomplete="new-password"
								class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
							/>
						</div>

						<div>
							<label
								for="reset-confirm-pw"
								class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
							>
								Konfirmasi Kata Sandi Baru *
							</label>
							<input
								id="reset-confirm-pw"
								type="password"
								required
								minlength="8"
								bind:value={confirmNewPassword}
								placeholder="Ulangi kata sandi baru"
								autocomplete="new-password"
								class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
							/>
						</div>

						<button
							type="submit"
							disabled={submitting || otpCode.length !== 6}
							class="mt-2 inline-flex w-full items-center justify-center rounded-full bg-neutral-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
						>
							{submitting ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}
						</button>

						<div class="pt-1 text-center text-xs text-neutral-500 dark:text-neutral-400">
							Tidak menerima email?
							<button
								type="button"
								disabled={resendCooldown > 0 || resendingOtp}
								onclick={handleResendOtp}
								class="ml-1 font-bold text-neutral-950 underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50 dark:text-white"
							>
								{#if resendingOtp}
									Mengirim ulang...
								{:else if resendCooldown > 0}
									Kirim ulang ({resendCooldown} dtk)
								{:else}
									Kirim Ulang OTP
								{/if}
							</button>
						</div>
					{/if}

					<div class="border-t border-neutral-200/80 pt-3 text-center dark:border-white/10">
						<button
							type="button"
							onclick={() => {
								mode = 'signin';
								resetFlowState();
							}}
							class="text-xs font-bold text-neutral-600 transition hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
						>
							← Kembali ke Halaman Masuk
						</button>
					</div>
				{:else if mode === 'signup' && signupStep === 'otp'}
					<div
						class="rounded-2xl border border-neutral-200 bg-surface p-4 text-xs dark:border-white/15 dark:bg-black"
					>
						<div class="flex items-center justify-between gap-2">
							<span class="text-neutral-500 dark:text-neutral-400">Verifikasi Email:</span>
							<button
								type="button"
								onclick={() => {
									signupStep = 'form';
									otpCode = '';
									errorMessage = null;
									infoMessage = null;
								}}
								class="font-bold text-neutral-900 underline hover:text-neutral-600 dark:text-white dark:hover:text-neutral-300"
							>
								Ubah Email
							</button>
						</div>
						<p class="mt-1 font-mono text-sm font-bold text-neutral-950 dark:text-white">
							{email.trim()}
						</p>
					</div>

					<div>
						<label
							for="otp"
							class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
						>
							Kode OTP 6 Digit *
						</label>
						<input
							id="otp"
							type="text"
							inputmode="numeric"
							autocomplete="one-time-code"
							required
							maxlength="6"
							value={otpCode}
							oninput={(e) => {
								otpCode = e.currentTarget.value.replace(/\D/g, '').slice(0, 6);
							}}
							placeholder="000000"
							class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3.5 text-center font-mono text-2xl font-bold tracking-[0.4em] text-neutral-950 placeholder:tracking-[0.2em] placeholder:text-neutral-300 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-700 dark:focus:border-white"
						/>
						<p class="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
							Masukkan 6 digit angka dari email Anda (berlaku 10 menit).
						</p>
					</div>

					<button
						type="submit"
						disabled={submitting || otpCode.length !== 6}
						class="mt-2 inline-flex w-full items-center justify-center rounded-full bg-neutral-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						{submitting ? 'Memverifikasi...' : 'Verifikasi OTP & Buat Akun'}
					</button>

					<div class="pt-1 text-center text-xs text-neutral-500 dark:text-neutral-400">
						Tidak menerima email?
						<button
							type="button"
							disabled={resendCooldown > 0 || resendingOtp}
							onclick={handleResendOtp}
							class="ml-1 font-bold text-neutral-950 underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50 dark:text-white"
						>
							{#if resendingOtp}
								Mengirim ulang...
							{:else if resendCooldown > 0}
								Kirim ulang ({resendCooldown} dtk)
							{:else}
								Kirim Ulang OTP
							{/if}
						</button>
					</div>
				{:else}
					{#if mode === 'signup'}
						<div>
							<label
								for="name"
								class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
							>
								Nama Lengkap
							</label>
							<input
								id="name"
								type="text"
								required
								minlength="2"
								bind:value={name}
								placeholder="Nama sesuai KTP"
								autocomplete="name"
								class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
							/>
						</div>
					{/if}

					<div>
						<label
							for="email"
							class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
						>
							Email
						</label>
						<input
							id="email"
							type="email"
							required
							bind:value={email}
							placeholder="nama@email.com"
							autocomplete="email"
							class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
						/>
						{#if mode === 'signup'}
							<p class="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
								Gunakan email aktif — kode OTP 6 digit akan dikirim ke email ini untuk verifikasi.
							</p>
						{/if}
					</div>

					<div>
						<div class="flex items-center justify-between gap-2">
							<label
								for="password"
								class="block text-sm font-semibold text-neutral-700 dark:text-neutral-300"
							>
								Kata Sandi
							</label>
							{#if mode === 'signin'}
								<button
									type="button"
									onclick={() => {
										mode = 'forgot';
										resetFlowState();
									}}
									class="text-xs font-semibold text-neutral-600 underline transition hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white"
								>
									Lupa kata sandi?
								</button>
							{/if}
						</div>
						<input
							id="password"
							type="password"
							required
							minlength="8"
							bind:value={password}
							placeholder="Minimal 8 karakter"
							autocomplete={mode === 'signup' ? 'new-password' : 'current-password'}
							class="mt-1.5 w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none dark:border-white/20 dark:bg-black dark:text-white dark:placeholder:text-neutral-500 dark:focus:border-white"
						/>
					</div>

					<button
						type="submit"
						disabled={submitting}
						class="mt-2 inline-flex w-full items-center justify-center rounded-full bg-neutral-950 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
					>
						{#if submitting}
							{mode === 'signup' ? 'Mengirim Kode OTP...' : 'Memproses...'}
						{:else if mode === 'signup'}
							Kirim Kode OTP ke Email
						{:else}
							Masuk
						{/if}
					</button>
				{/if}
			</form>
		</div>

		<p class="mt-6 text-center text-sm text-neutral-500 dark:text-neutral-400">
			<a href="/katalog" class="transition hover:text-neutral-950 dark:hover:text-white">
				← Kembali ke Katalog Barang
			</a>
		</p>
	</div>
</main>
