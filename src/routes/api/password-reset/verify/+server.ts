import { BETTER_AUTH_SECRET } from '$app/env/private';
import { hashPassword } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import { verifyPasswordResetOtpSchema } from '#lib/schemas/auth-otp';
import { apiError, apiSuccess, formatZodErrors, parseJsonBody } from '#lib/server/api/response';
import { account, session, user } from '#lib/server/db/schema';
import { checkRateLimit, getClientIp } from '#lib/server/rate-limit';
import { clearEmailOtp, verifyEmailOtp } from '#lib/server/register-otp';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	const ip = getClientIp(request);
	const ipLimit = checkRateLimit(`pw-reset-verify:${ip}`, 15, 10 * 60 * 1000);
	if (!ipLimit.allowed) {
		return apiError(
			`Terlalu banyak percobaan reset kata sandi. Coba lagi dalam ${ipLimit.retryAfterSec} detik.`,
			{ status: 429 }
		);
	}

	const parsedBody = await parseJsonBody(request);
	if (!parsedBody.ok) return parsedBody.response;

	const validation = verifyPasswordResetOtpSchema.safeParse(parsedBody.data);
	if (!validation.success) {
		return apiError('Data reset kata sandi tidak valid.', {
			status: 422,
			errors: formatZodErrors(validation.error)
		});
	}

	const { email, otp, newPassword } = validation.data;

	const secret = BETTER_AUTH_SECRET?.trim();
	if (!secret) {
		return apiError('Konfigurasi autentikasi server belum lengkap.', { status: 500 });
	}

	const [targetUser] = await locals.db
		.select({ id: user.id, email: user.email })
		.from(user)
		.where(eq(user.email, email))
		.limit(1);

	if (!targetUser) {
		return apiError('Akun dengan email tersebut tidak ditemukan.', { status: 404 });
	}

	const otpCheck = await verifyEmailOtp(locals.db, {
		purpose: 'password-reset',
		email,
		otp,
		secret
	});

	if (!otpCheck.ok) {
		if (otpCheck.reason === 'expired') {
			return apiError('Kode OTP sudah kedaluwarsa. Silakan kirim ulang kode OTP baru.', {
				status: 400
			});
		}
		if (otpCheck.reason === 'too_many_attempts') {
			return apiError(
				'Terlalu banyak percobaan OTP salah. Kode dibatalkan — silakan minta kode OTP baru.',
				{ status: 429 }
			);
		}
		if (otpCheck.reason === 'invalid') {
			return apiError(
				`Kode OTP tidak sesuai. Sisa percobaan: ${otpCheck.remainingAttempts ?? 0} kali.`,
				{ status: 400 }
			);
		}
		return apiError('Kode OTP tidak ditemukan. Silakan kirim kode OTP reset sandi terlebih dahulu.', {
			status: 400
		});
	}

	try {
		const hashedPassword = await hashPassword(newPassword);
		const now = new Date();

		const [existingCredential] = await locals.db
			.select({ id: account.id })
			.from(account)
			.where(and(eq(account.userId, targetUser.id), eq(account.providerId, 'credential')))
			.limit(1);

		if (existingCredential) {
			await locals.db
				.update(account)
				.set({
					password: hashedPassword,
					updatedAt: now
				})
				.where(eq(account.id, existingCredential.id));
		} else {
			await locals.db.insert(account).values({
				id: crypto.randomUUID(),
				accountId: targetUser.id,
				providerId: 'credential',
				userId: targetUser.id,
				password: hashedPassword,
				createdAt: now,
				updatedAt: now
			});
		}

		// Tandai email terverifikasi & cabut seluruh sesi lama demi keamanan
		await Promise.all([
			locals.db
				.update(user)
				.set({ emailVerified: true, updatedAt: now })
				.where(eq(user.id, targetUser.id)),
			locals.db.delete(session).where(eq(session.userId, targetUser.id)),
			clearEmailOtp(locals.db, 'password-reset', email)
		]);

		return apiSuccess(
			{ email },
			{
				status: 200,
				message: 'Kata sandi berhasil diperbarui! Silakan masuk menggunakan kata sandi baru Anda.',
				headers: { 'Cache-Control': 'private, no-store' }
			}
		);
	} catch (error: unknown) {
		console.error('[POST /api/password-reset/verify] Error:', error);
		return apiError('Gagal menyimpan kata sandi baru. Coba lagi beberapa saat.', {
			status: 500
		});
	}
};
