import { BETTER_AUTH_SECRET, EMAIL_FROM, RESEND_API_KEY } from '$app/env/private';
import { eq } from 'drizzle-orm';
import { sendRegisterOtpSchema } from '#lib/schemas/auth-otp';
import { apiError, apiSuccess, formatZodErrors, parseJsonBody } from '#lib/server/api/response';
import { getCompanySettings } from '#lib/server/cms/defaults';
import { user } from '#lib/server/db/schema';
import { sendRegistrationOtpEmail } from '#lib/server/email';
import { checkRateLimit, getClientIp } from '#lib/server/rate-limit';
import {
	checkRegisterOtpCooldown,
	clearRegisterOtp,
	generateSixDigitOtp,
	REGISTER_OTP_EXPIRES_MINUTES,
	REGISTER_OTP_RESEND_COOLDOWN_SEC,
	saveRegisterOtp
} from '#lib/server/register-otp';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const ip = getClientIp(request);
	const ipLimit = checkRateLimit(`register-otp-send:${ip}`, 10, 10 * 60 * 1000);
	if (!ipLimit.allowed) {
		return apiError(
			`Terlalu banyak permintaan kode OTP. Coba lagi dalam ${ipLimit.retryAfterSec} detik.`,
			{ status: 429 }
		);
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = sendRegisterOtpSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data pendaftaran belum lengkap atau tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const { name, email } = validation.data;

	const [existingUser] = await locals.db
		.select({ id: user.id })
		.from(user)
		.where(eq(user.email, email))
		.limit(1);

	if (existingUser) {
		return apiError('Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.', {
			status: 409,
			errors: { email: ['Email sudah terdaftar di sistem.'] }
		});
	}

	const cooldown = await checkRegisterOtpCooldown(locals.db, email);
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

	await saveRegisterOtp(locals.db, { email, otp, secret });

	const emailResult = await sendRegistrationOtpEmail({
		to: email,
		recipientName: name,
		otp,
		companyName: settings.companyName || 'ADASEWA',
		expiresMinutes: REGISTER_OTP_EXPIRES_MINUTES,
		resendApiKey: RESEND_API_KEY,
		emailFrom: EMAIL_FROM,
		isLocalDev
	});

	if (!emailResult.ok) {
		await clearRegisterOtp(locals.db, email);
		return apiError(
			emailResult.errorMessage || 'Gagal mengirim kode OTP ke email Anda. Coba lagi.',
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
			message: `Kode OTP 6 digit telah dikirim ke ${email}. Periksa kotak masuk atau folder Spam Anda.`,
			headers: { 'Cache-Control': 'private, no-store' }
		}
	);
};
