import { BETTER_AUTH_SECRET, BETTER_AUTH_URL } from '$app/env/private';
import { eq } from 'drizzle-orm';
import { verifyRegisterOtpSchema } from '#lib/schemas/auth-otp';
import { apiError, apiSuccess, formatZodErrors, getPgErrorCode, parseJsonBody } from '#lib/server/api/response';
import { createAuth } from '#lib/server/auth';
import { user } from '#lib/server/db/schema';
import { checkRateLimit, getClientIp } from '#lib/server/rate-limit';
import { clearRegisterOtp, verifyRegisterOtp } from '#lib/server/register-otp';
import type { RequestHandler } from './$types';

function normalizeOrigin(raw?: string | null): string | undefined {
	if (!raw) return undefined;
	try {
		return new URL(raw.trim()).origin;
	} catch {
		return undefined;
	}
}

function getWwwSiblingOrigin(origin?: string): string | undefined {
	if (!origin) return undefined;
	try {
		const parsed = new URL(origin);
		if (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
			return undefined;
		}
		parsed.hostname = parsed.hostname.startsWith('www.')
			? parsed.hostname.slice(4)
			: `www.${parsed.hostname}`;
		return parsed.origin;
	} catch {
		return undefined;
	}
}

export const POST: RequestHandler = async ({ request, locals, url }) => {
	const ip = getClientIp(request);
	const ipLimit = checkRateLimit(`register-otp-verify:${ip}`, 15, 10 * 60 * 1000);
	if (!ipLimit.allowed) {
		return apiError(
			`Terlalu banyak percobaan verifikasi OTP. Coba lagi dalam ${ipLimit.retryAfterSec} detik.`,
			{ status: 429 }
		);
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = verifyRegisterOtpSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data verifikasi OTP tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const { name, email, password, otp } = validation.data;

	const secret = BETTER_AUTH_SECRET?.trim();
	if (!secret) {
		return apiError('Konfigurasi autentikasi server belum lengkap.', { status: 500 });
	}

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

	const otpCheck = await verifyRegisterOtp(locals.db, { email, otp, secret });
	if (!otpCheck.ok) {
		if (otpCheck.reason === 'expired') {
			return apiError('Kode OTP sudah kedaluwarsa. Silakan kirim ulang kode OTP baru.', {
				status: 400
			});
		}
		if (otpCheck.reason === 'too_many_attempts') {
			return apiError(
				'Terlalu banyak percobaan OTP salah. Kode dibatalkan — silakan kirim ulang kode OTP baru.',
				{ status: 429 }
			);
		}
		if (otpCheck.reason === 'invalid') {
			return apiError(
				`Kode OTP tidak sesuai. Sisa percobaan: ${otpCheck.remainingAttempts ?? 0} kali.`,
				{ status: 400 }
			);
		}
		return apiError('Kode OTP tidak ditemukan. Silakan kirim kode OTP ke email Anda terlebih dahulu.', {
			status: 400
		});
	}

	const requestOrigin = url.origin;
	const configuredOrigin = normalizeOrigin(BETTER_AUTH_URL);
	const authBaseUrl = requestOrigin || configuredOrigin || '';
	const trustedOrigins = [
		requestOrigin,
		getWwwSiblingOrigin(requestOrigin),
		configuredOrigin,
		getWwwSiblingOrigin(configuredOrigin)
	].filter((o): o is string => Boolean(o));

	try {
		const signUpAuth = createAuth(locals.db, {
			BETTER_AUTH_SECRET: secret,
			BETTER_AUTH_URL: authBaseUrl,
			TRUSTED_ORIGINS: trustedOrigins,
			ALLOW_SIGNUP: true
		});

		const signUpResult = await signUpAuth.api.signUpEmail({
			body: {
				name,
				email,
				password
			},
			headers: request.headers
		});

		await locals.db
			.update(user)
			.set({
				emailVerified: true,
				updatedAt: new Date()
			})
			.where(eq(user.email, email));

		await clearRegisterOtp(locals.db, email);

		return apiSuccess(
			{
				user: {
					id: signUpResult.user.id,
					name: signUpResult.user.name,
					email: signUpResult.user.email,
					emailVerified: true,
					role: (signUpResult.user as { role?: string }).role ?? 'customer'
				}
			},
			{
				status: 201,
				message: 'Email terverifikasi! Akun Anda berhasil dibuat dan langsung masuk.',
				headers: { 'Cache-Control': 'private, no-store' }
			}
		);
	} catch (error: unknown) {
		if (getPgErrorCode(error) === '23505') {
			return apiError('Email ini sudah terdaftar. Silakan masuk menggunakan akun Anda.', {
				status: 409
			});
		}
		console.error('[POST /api/register-otp/verify] Sign-up error:', error);
		return apiError('Gagal menyelesaikan pendaftaran akun. Coba lagi beberapa saat.', {
			status: 500
		});
	}
};
