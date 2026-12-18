import { getCompanySettings } from '#lib/server/cms/defaults';
import type { PageServerLoad } from './$types';

function sanitizeRedirectTo(raw: string | null): string | null {
	if (!raw) return null;
	if (!/^\/(?![/\\])/.test(raw)) return null;
	if (/[\r\n\0]/.test(raw)) return null;
	return raw;
}

export const load: PageServerLoad = async ({ url, locals, setHeaders }) => {
	setHeaders({ 'Cache-Control': 'private, no-store' });

	const settings = await getCompanySettings(locals.db);
	const rawMode = url.searchParams.get('mode');

	const initialMode: 'signin' | 'signup' | 'forgot' =
		rawMode === 'daftar' ? 'signup' : rawMode === 'forgot' ? 'forgot' : 'signin';

	return {
		companyName: settings.companyName,
		logoUrl: settings.logoUrl || '/logo-adasewa.jpg',
		initialMode,
		redirectTo: sanitizeRedirectTo(url.searchParams.get('redirectTo'))
	};
};
