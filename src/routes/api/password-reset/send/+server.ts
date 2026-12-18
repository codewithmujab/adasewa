import { BETTER_AUTH_SECRET, EMAIL_FROM, RESEND_API_KEY } from '$app/env/private';
import { eq } from 'drizzle-orm';
import { sendPasswordResetOtpSchema } from '#lib/schemas/auth-otp';
import { apiError, apiSuccess, formatZodErrors, parseJsonBody } from '#lib/server/api/response';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { user } from '#lib/server/db/schema';
import { sendPasswordResetOtpEmail } from '#lib/server/email';
import { checkRateLimit, getClientIp } from '#lib/server/rate-limit';
import {
	checkEmailOtpCooldown,
	clearEmailOtp,
	generateSixDigitOtp,
	REGISTER_OTP_EXPIRES_MINUTES,
	REGISTER_OTP_RESEND_COOLDOWN_SEC,
	saveEmailOtp
} from '#lib/server/register-otp';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const ip = getClientIp(request);
	const ipLimit = checkRateLimit(`pw-reset-send:${ip}`, 10, 10 * 60 * 1000);
	if (!ipLimit.allowed) {
		return apiError(
			`Terlalu banyak permintaan reset kata sandi. Coba lagi dalam ${ipLimit.retryAfterSec} detik.`,
			{ status: 429 }
		);
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = sendPasswordResetOtpSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Alamat email tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const { email } = validation.data;

	const [targetUser] = await locals.db
		.select({ id: user.id, name: user.name, email: user.email })
		.from(user)
		.where(eq(user.email, email))
		.limit(1);

	if (!targetUser) {
		return apiError('Email tersebut belum terdaftar di sistem. Periksa kembali alamat email Anda.', {
			status: 404,
			errors: { email: ['Email belum terdaftar.'] }
		});
	}

	const cooldown = await checkEmailOtpCooldown(locals.db, 'password-reset', email);
	if (!cooldown.allowed) {
		return apiError(
			`Mohon tunggu ${cooldown.retryAfterSec} detik sebelum mengirim ulang kode OTP.`,
			{ status: 429 }
		);
	}

	const secret = BETTER_AUTH_SECRET?.trim();
	if (!secret) {
		return apiError('Konfigurasi autentikasi server belum lengkap.', { status: 500 });
	}

	const otp = generateSixDigitOtp();
	const settings = await getCompanySettings(locals.db);
	const isLocalDev = url.hostname === 'localhost' || url.hostname === '127.0.0.1';

	await saveEmailOtp(locals.db, { purpose: 'password-reset', email, otp, secret });

	const emailResult = await sendPasswordResetOtpEmail({
		to: email,
		recipientName: targetUser.name,
		otp,
		companyName: settings.companyName || 'ADASEWA',
		expiresMinutes: REGISTER_OTP_EXPIRES_MINUTES,
		resendApiKey: RESEND_API_KEY,
		emailFrom: EMAIL_FROM,
		isLocalDev
	});

	if (!emailResult.ok) {
		await clearEmailOtp(locals.db, 'password-reset', email);
		return apiError(
			emailResult.errorMessage || 'Gagal mengirim email OTP reset kata sandi. Coba lagi.',
			{ status: 503 }
		);
	}

	return apiSuccess(
		{
			email,
			expiresMinutes: REGISTER_OTP_EXPIRES_MINUTES,
			cooldownSeconds: REGISTER_OTP_RESEND_COOLDOWN_SEC
		},
		{
			status: 200,
			message: `Kode OTP 6 digit untuk reset kata sandi telah dikirim ke ${email}. Periksa kotak masuk atau folder Spam Anda.`,
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
