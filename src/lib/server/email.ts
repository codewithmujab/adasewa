export interface SendOtpEmailParams {
	to: string;
	recipientName: string;
	otp: string;
	companyName: string;
	expiresMinutes: number;
	resendApiKey?: string;
	emailFrom?: string;
	isLocalDev?: boolean;
	purpose?: 'register' | 'password_reset';
}

export interface SendOtpEmailResult {
	ok: boolean;
	delivery: 'resend' | 'dev_console' | 'failed';
	errorMessage?: string;
}

function escapeHtml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');
}

export async function sendRegistrationOtpEmail(
	params: SendOtpEmailParams
): Promise<SendOtpEmailResult> {
	const apiKey = params.resendApiKey?.trim();
	const from = params.emailFrom?.trim() || `${params.companyName} <onboarding@resend.dev>`;

	const purpose = params.purpose ?? 'register';
	const isReset = purpose === 'password_reset';

	if (!apiKey) {
		if (params.isLocalDev) {
			console.info(
				`[DEV OTP:${purpose}] Kode untuk ${params.to} (${params.recipientName}): ${params.otp} (berlaku ${params.expiresMinutes} menit)`
			);
			return { ok: true, delivery: 'dev_console' };
		}
		return {
			ok: false,
			delivery: 'failed',
			errorMessage:
				'Layanan pengiriman email OTP belum dikonfigurasi (RESEND_API_KEY). Hubungi admin.'
		};
	}

	const safeCompany = escapeHtml(params.companyName);
	const safeName = escapeHtml(params.recipientName);
	const safeOtp = escapeHtml(params.otp);
	const heading = isReset ? 'Reset Kata Sandi Akun' : 'Kode Verifikasi Pendaftaran Akun';
	const introHtml = isReset
		? `Halo <strong>${safeName}</strong>, kami menerima permintaan reset kata sandi untuk akun Anda. Masukkan kode OTP 6 digit berikut di halaman lupa kata sandi:`
		: `Halo <strong>${safeName}</strong>, masukkan kode OTP 6 digit berikut di halaman pendaftaran untuk memverifikasi alamat email Anda:`;
	const footerNote = isReset
		? `Jika Anda tidak meminta reset kata sandi di ${safeCompany}, abaikan email ini — kata sandi akun Anda tetap aman.`
		: `Jika Anda tidak merasa mendaftar di ${safeCompany}, abaikan email ini.`;
	const subject = isReset
		? `${params.otp} — Kode OTP Reset Kata Sandi ${params.companyName}`
		: `${params.otp} — Kode OTP Pendaftaran ${params.companyName}`;

	const html = `<!doctype html>
<html lang="id">
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:24px;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#111111;">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e5e5e5;border-radius:20px;padding:32px;">
    <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666666;">${safeCompany}</p>
    <h1 style="margin:12px 0 0;font-size:22px;line-height:1.3;color:#0a0a0a;">${heading}</h1>
    <p style="margin:14px 0 0;font-size:14px;line-height:1.6;color:#404040;">
      ${introHtml}
    </p>
    <div style="margin:24px 0;padding:20px;border-radius:16px;background:#0a0a0a;text-align:center;">
      <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#ffffff;">${safeOtp}</span>
    </div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#525252;">
      Kode ini berlaku selama <strong>${params.expiresMinutes} menit</strong>. Demi keamanan, jangan bagikan kode OTP ini kepada siapa pun.
    </p>
    <p style="margin:20px 0 0;padding-top:16px;border-top:1px solid #ececec;font-size:12px;color:#737373;">
      ${footerNote}
    </p>
  </div>
</body>
</html>`;

	const text = isReset
		? `Halo ${params.recipientName},\n\nKode OTP reset kata sandi akun ${params.companyName} Anda adalah: ${params.otp}\n\nKode berlaku selama ${params.expiresMinutes} menit. Jika Anda tidak meminta reset kata sandi, abaikan email ini.`
		: `Halo ${params.recipientName},\n\nKode OTP verifikasi pendaftaran akun ${params.companyName} Anda adalah: ${params.otp}\n\nKode berlaku selama ${params.expiresMinutes} menit. Jangan bagikan kode ini kepada siapa pun.`;

	try {
		const response = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${apiKey}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({
				from,
				to: [params.to],
				subject,
				html,
				text
			})
		});

		if (!response.ok) {
			const errorBody = await response.text().catch(() => '');
			console.error('[sendRegistrationOtpEmail] Resend API error:', response.status, errorBody);
			return {
				ok: false,
				delivery: 'failed',
				errorMessage:
					response.status === 403
						? 'Pengiriman email ditolak Resend (pastikan domain EMAIL_FROM sudah terverifikasi di Resend).'
						: 'Gagal mengirim email OTP. Periksa alamat email Anda dan coba lagi.'
			};
		}

		return { ok: true, delivery: 'resend' };
	} catch (error: unknown) {
		console.error('[sendRegistrationOtpEmail] Network error:', error);
		return {
			ok: false,
			delivery: 'failed',
			errorMessage: 'Gangguan jaringan saat mengirim email OTP. Silakan coba beberapa saat lagi.'
		};
	}
}

export async function sendPasswordResetOtpEmail(
	params: Omit<SendOtpEmailParams, 'purpose'>
): Promise<SendOtpEmailResult> {
	return sendRegistrationOtpEmail({
		...params,
		purpose: 'password_reset'
	});
}
