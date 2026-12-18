import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { sveltekitCookies } from 'better-auth/svelte-kit';
import { getRequestEvent } from '$app/server';
import type { Database } from '#lib/server/db';
import * as schema from '#lib/server/db/schema';

export interface AuthEnv {
	BETTER_AUTH_SECRET: string;
	BETTER_AUTH_URL: string;
	REQUEST_ORIGIN?: string;
	TRUSTED_ORIGINS?: string[];
	/**
	 * Pendaftaran publik langsung via `/api/auth/sign-up/email` dinonaktifkan secara default
	 * agar seluruh pendaftaran akun baru wajib melewati verifikasi OTP email (`/api/register-otp/*`).
	 */
	ALLOW_SIGNUP?: boolean;
}

/**
 * Factory function untuk membuat instance Better Auth per-request.
 * Menghindari state global / koneksi stale pada Cloudflare Workers V8 Isolates.
 */
export function createAuth(db: Database, env: AuthEnv) {
	if (!env.BETTER_AUTH_SECRET) {
		throw new Error('BETTER_AUTH_SECRET diperlukan untuk menginisialisasi Better Auth.');
	}

	if (!env.BETTER_AUTH_URL) {
		throw new Error('BETTER_AUTH_URL diperlukan untuk menginisialisasi Better Auth.');
	}

	const normalizedBaseUrl = env.BETTER_AUTH_URL.trim().replace(/\/+$/, '');
	const trustedOrigins = Array.from(
		new Set(
			[normalizedBaseUrl, env.REQUEST_ORIGIN, ...(env.TRUSTED_ORIGINS ?? [])]
				.filter((origin): origin is string => typeof origin === 'string' && origin.trim().length > 0)
				.map((origin) => origin.trim().replace(/\/+$/, ''))
		)
	);

	return betterAuth({
		baseURL: normalizedBaseUrl,
		secret: env.BETTER_AUTH_SECRET,
		trustedOrigins,
		database: drizzleAdapter(db, {
			provider: 'pg',
			schema: {
				user: schema.user,
				session: schema.session,
				account: schema.account,
				verification: schema.verification
			}
		}),
		emailAndPassword: {
			enabled: true,
			minPasswordLength: 8,
			maxPasswordLength: 128,
			autoSignIn: true,
			disableSignUp: !env.ALLOW_SIGNUP
		},
		user: {
			additionalFields: {
				role: {
					type: 'string',
					required: false,
					defaultValue: 'customer',
					input: false
				},
				branchId: {
					type: 'string',
					required: false,
					defaultValue: null,
					input: false
				}
			}
		},
		session: {
			expiresIn: 60 * 60 * 24 * 7,
			updateAge: 60 * 60 * 24,
			cookieCache: {
				enabled: true,
				maxAge: 60 * 5
			}
		},
		plugins: [sveltekitCookies(getRequestEvent)]
	});
}

export function createAuthWithoutCookies(db: Database, env: AuthEnv) {
	return betterAuth({
		baseURL: env.BETTER_AUTH_URL,
		secret: env.BETTER_AUTH_SECRET,
		database: drizzleAdapter(db, {
			provider: 'pg',
			schema: {
				user: schema.user,
				session: schema.session,
				account: schema.account,
				verification: schema.verification
			}
		}),
		emailAndPassword: {
			enabled: true,
			minPasswordLength: 8,
			maxPasswordLength: 128,
			autoSignIn: false,
			disableSignUp: false
		},
		user: {
			additionalFields: {
				role: {
					type: 'string',
					required: false,
					defaultValue: 'customer',
					input: false
				},
				branchId: {
					type: 'string',
					required: false,
					defaultValue: null,
					input: false
				}
			}
		}
	});
}

export type Auth = ReturnType<typeof createAuth>;
export type AuthSession = Auth['$Infer']['Session']['session'];
export type AuthUser = Auth['$Infer']['Session']['user'];
