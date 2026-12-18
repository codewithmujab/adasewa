import { eq } from 'drizzle-orm';
import type { Database } from '#lib/server/db';
import { verification } from '#lib/server/db/schema';

export const REGISTER_OTP_EXPIRES_MINUTES = 10;
export const REGISTER_OTP_RESEND_COOLDOWN_SEC = 60;
export const REGISTER_OTP_MAX_ATTEMPTS = 5;

export type EmailOtpPurpose = 'register' | 'password-reset';

interface StoredOtpPayload {
	otpHash: string;
	attempts: number;
	sentAt: number;
}

function buildIdentifier(purpose: EmailOtpPurpose, email: string): string {
	const prefix = purpose === 'password-reset' ? 'reset-otp:' : 'register-otp:';
	return `${prefix}${email.trim().toLowerCase()}`;
}

export function generateSixDigitOtp(): string {
	const bytes = new Uint32Array(1);
	crypto.getRandomValues(bytes);
	const code = (bytes[0]! % 900_000) + 100_000;
	return String(code);
}

async function hashOtpCode(
	purpose: EmailOtpPurpose,
	email: string,
	otp: string,
	secret: string
): Promise<string> {
	const data = new TextEncoder().encode(
		`${secret}:${purpose}:${email.trim().toLowerCase()}:${otp}`
	);
	const digest = await crypto.subtle.digest('SHA-256', data);
	return Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
}

function constantTimeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) {
		diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}
	return diff === 0;
}

function parseStoredPayload(raw: string): StoredOtpPayload | null {
	try {
		const parsed = JSON.parse(raw) as Partial<StoredOtpPayload>;
		if (
			typeof parsed.otpHash === 'string' &&
			typeof parsed.attempts === 'number' &&
			typeof parsed.sentAt === 'number'
		) {
			return {
				otpHash: parsed.otpHash,
				attempts: parsed.attempts,
				sentAt: parsed.sentAt
			};
		}
		return null;
	} catch {
		return null;
	}
}

/**
 * Mengecek cooldown pengiriman ulang OTP dari database (aman lintas isolate Cloudflare Workers).
 */
export async function checkEmailOtpCooldown(
	db: Database,
	purpose: EmailOtpPurpose,
	email: string
): Promise<{ allowed: boolean; retryAfterSec: number }> {
	const identifier = buildIdentifier(purpose, email);
	const [existing] = await db
		.select()
		.from(verification)
		.where(eq(verification.identifier, identifier))
		.limit(1);

	if (!existing) {
		return { allowed: true, retryAfterSec: 0 };
	}

	const payload = parseStoredPayload(existing.value);
	if (!payload) {
		return { allowed: true, retryAfterSec: 0 };
	}

	const elapsedMs = Date.now() - payload.sentAt;
	const cooldownMs = REGISTER_OTP_RESEND_COOLDOWN_SEC * 1000;
	if (elapsedMs < cooldownMs) {
		return {
			allowed: false,
			retryAfterSec: Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000))
		};
	}

	return { allowed: true, retryAfterSec: 0 };
}

export async function checkRegisterOtpCooldown(
	db: Database,
	email: string
): Promise<{ allowed: boolean; retryAfterSec: number }> {
	return checkEmailOtpCooldown(db, 'register', email);
}

/**
 * Menyimpan hash OTP baru di tabel `verification` (menggantikan OTP lama untuk email & tujuan tersebut).
 */
export async function saveEmailOtp(
	db: Database,
	params: { purpose: EmailOtpPurpose; email: string; otp: string; secret: string }
): Promise<void> {
	const identifier = buildIdentifier(params.purpose, params.email);
	const otpHash = await hashOtpCode(params.purpose, params.email, params.otp, params.secret);
	const now = Date.now();
	const expiresAt = new Date(now + REGISTER_OTP_EXPIRES_MINUTES * 60 * 1000);
	const payload: StoredOtpPayload = {
		otpHash,
		attempts: 0,
		sentAt: now
	};

	await db.delete(verification).where(eq(verification.identifier, identifier));
	await db.insert(verification).values({
		id: crypto.randomUUID(),
		identifier,
		value: JSON.stringify(payload),
		expiresAt,
		createdAt: new Date(now),
		updatedAt: new Date(now)
	});
}

export async function saveRegisterOtp(
	db: Database,
	params: { email: string; otp: string; secret: string }
): Promise<void> {
	return saveEmailOtp(db, { ...params, purpose: 'register' });
}

export async function clearEmailOtp(
	db: Database,
	purpose: EmailOtpPurpose,
	email: string
): Promise<void> {
	await db.delete(verification).where(eq(verification.identifier, buildIdentifier(purpose, email)));
}

export async function clearRegisterOtp(db: Database, email: string): Promise<void> {
	return clearEmailOtp(db, 'register', email);
}

export type VerifyRegisterOtpResult =
	| { ok: true }
	| {
			ok: false;
			reason: 'not_found' | 'expired' | 'too_many_attempts' | 'invalid';
			remainingAttempts?: number;
	  };

/**
 * Memverifikasi OTP email. Mencatat jumlah percobaan salah dan menghapus OTP bila melebihi batas.
 */
export async function verifyEmailOtp(
	db: Database,
	params: { purpose: EmailOtpPurpose; email: string; otp: string; secret: string }
): Promise<VerifyRegisterOtpResult> {
	const identifier = buildIdentifier(params.purpose, params.email);
	const [record] = await db
		.select()
		.from(verification)
		.where(eq(verification.identifier, identifier))
		.limit(1);

	if (!record) {
		return { ok: false, reason: 'not_found' };
	}

	if (record.expiresAt.getTime() <= Date.now()) {
		await db.delete(verification).where(eq(verification.id, record.id));
		return { ok: false, reason: 'expired' };
	}

	const payload = parseStoredPayload(record.value);
	if (!payload) {
		await db.delete(verification).where(eq(verification.id, record.id));
		return { ok: false, reason: 'not_found' };
	}

	if (payload.attempts >= REGISTER_OTP_MAX_ATTEMPTS) {
		await db.delete(verification).where(eq(verification.id, record.id));
		return { ok: false, reason: 'too_many_attempts' };
	}

	const candidateHash = await hashOtpCode(params.purpose, params.email, params.otp, params.secret);
	if (!constantTimeEqual(candidateHash, payload.otpHash)) {
		const nextAttempts = payload.attempts + 1;
		if (nextAttempts >= REGISTER_OTP_MAX_ATTEMPTS) {
			await db.delete(verification).where(eq(verification.id, record.id));
			return { ok: false, reason: 'too_many_attempts' };
		}

		await db
			.update(verification)
			.set({
				value: JSON.stringify({ ...payload, attempts: nextAttempts }),
				updatedAt: new Date()
			})
			.where(eq(verification.id, record.id));

		return {
			ok: false,
			reason: 'invalid',
			remainingAttempts: REGISTER_OTP_MAX_ATTEMPTS - nextAttempts
		};
	}

	return { ok: true };
}

export async function verifyRegisterOtp(
	db: Database,
	params: { email: string; otp: string; secret: string }
): Promise<VerifyRegisterOtpResult> {
	return verifyEmailOtp(db, { ...params, purpose: 'register' });
}
