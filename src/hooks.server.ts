import { building } from '$app/env';
import {
	BETTER_AUTH_SECRET,
	BETTER_AUTH_URL,
	DATABASE_URL,
	NEON_FETCH_ENDPOINT
} from '$app/env/private';
import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { createAuth } from '#lib/server/auth';
import { createDb } from '#lib/server/db';

function applySecurityHeaders(response: Response, protocol: string): void {
	if (!response.headers.has('X-Content-Type-Options')) {
		response.headers.set('X-Content-Type-Options', 'nosniff');
	}
	if (!response.headers.has('X-Frame-Options')) {
		response.headers.set('X-Frame-Options', 'DENY');
	}
	if (!response.headers.has('Referrer-Policy')) {
		response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	}
	if (!response.headers.has('Permissions-Policy')) {
		response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	}
	if (protocol === 'https:' && !response.headers.has('Strict-Transport-Security')) {
		response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
	}
}

function isProtectedAdminPath(pathname: string): boolean {
	return pathname === '/admin' || pathname.startsWith('/admin/');
}

function isProtectedCustomerPath(pathname: string): boolean {
	return pathname === '/akun' || pathname.startsWith('/akun/');
}

function isBetterAuthPath(pathname: string): boolean {
	return pathname === '/api/auth' || pathname.startsWith('/api/auth/');
}

export const handle: Handle = async ({ event, resolve }) => {
	if (building) {
		return resolve(event);
	}

	const databaseUrl = DATABASE_URL;
	const betterAuthSecret = BETTER_AUTH_SECRET;
	const requestOrigin = event.url.origin;

	if (!databaseUrl) {
		throw new Error('Environment variable DATABASE_URL tidak ditemukan.');
	}

	if (!betterAuthSecret) {
		throw new Error('Environment variable BETTER_AUTH_SECRET tidak ditemukan.');
	}

	const db = createDb(databaseUrl, NEON_FETCH_ENDPOINT);
	const configuredAuthUrl = BETTER_AUTH_URL?.trim();
	const isLocalRequest =
		event.url.hostname === 'localhost' || event.url.hostname === '127.0.0.1';
	const authBaseUrl = configuredAuthUrl || requestOrigin;
	const auth = createAuth(db, {
		BETTER_AUTH_SECRET: betterAuthSecret,
		BETTER_AUTH_URL: authBaseUrl,
		REQUEST_ORIGIN: isLocalRequest ? requestOrigin : undefined
	});

	event.locals.db = db;
	event.locals.auth = auth;
	event.locals.user = null;
	event.locals.session = null;

	const pathname = event.url.pathname;

	if (isBetterAuthPath(pathname)) {
		const authResponse = await svelteKitHandler({ event, resolve, auth, building });
		authResponse.headers.set('Cache-Control', 'private, no-store');
		applySecurityHeaders(authResponse, event.url.protocol);
		return authResponse;
	}

	const sessionResult = await auth.api.getSession({
		headers: event.request.headers
	});

	if (sessionResult) {
		event.locals.session = sessionResult.session;
		event.locals.user = sessionResult.user;
	}

	if (isProtectedAdminPath(pathname)) {
		if (!event.locals.session || !event.locals.user) {
			const redirectTo = encodeURIComponent(`${pathname}${event.url.search}`);
			redirect(303, `/login?redirectTo=${redirectTo}`);
		}
		const role = event.locals.user.role;
		if (role !== 'admin' && role !== 'branch_admin') {
			redirect(303, '/akun');
		}
	}

	if (isProtectedCustomerPath(pathname)) {
		if (!event.locals.session || !event.locals.user) {
			const redirectTo = encodeURIComponent(`${pathname}${event.url.search}`);
			redirect(303, `/login?redirectTo=${redirectTo}`);
		}
	}

	if (pathname === '/login' && event.locals.session && event.locals.user) {
		const role = event.locals.user.role;
		const target = role === 'admin' || role === 'branch_admin' ? '/admin' : '/akun';
		redirect(303, target);
	}

	const response = await svelteKitHandler({ event, resolve, auth, building });

	if (
		isProtectedAdminPath(pathname) ||
		isProtectedCustomerPath(pathname) ||
		pathname === '/login' ||
		pathname === '/checkout'
	) {
		response.headers.set('Cache-Control', 'private, no-store');
	}

	applySecurityHeaders(response, event.url.protocol);
	return response;
};
