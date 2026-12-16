interface BucketEntry {
	count: number;
	resetAt: number;
}

const buckets = new Map<string, BucketEntry>();
const MAX_BUCKETS = 2000;

export function getClientIp(request: Request): string {
	return (
		request.headers.get('cf-connecting-ip') ||
		request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
		request.headers.get('x-real-ip') ||
		'unknown'
	);
}

/**
 * Rate limiter ringan berbasis sliding/fixed window per-isolate.
 * Membantu memitigasi brute-force kode promo dan spam pembuatan pesanan.
 */
export function checkRateLimit(
	key: string,
	limit: number,
	windowMs: number
): { allowed: boolean; retryAfterSec: number } {
	const now = Date.now();

	if (buckets.size > MAX_BUCKETS) {
		for (const [k, v] of buckets.entries()) {
			if (v.resetAt <= now) {
				buckets.delete(k);
			}
		}
	}

	const existing = buckets.get(key);
	if (!existing || existing.resetAt <= now) {
		buckets.set(key, { count: 1, resetAt: now + windowMs });
		return { allowed: true, retryAfterSec: 0 };
	}

	if (existing.count >= limit) {
		return {
			allowed: false,
			retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000))
		};
	}

	existing.count += 1;
	return { allowed: true, retryAfterSec: 0 };
}
