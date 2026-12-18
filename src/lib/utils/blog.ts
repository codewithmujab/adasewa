import { slugify } from '#lib/schemas/common';

export type InlineToken =
	| { type: 'text'; text: string }
	| { type: 'bold'; text: string }
	| { type: 'italic'; text: string }
	| { type: 'link'; text: string; href: string; external: boolean };

export type BlogContentBlock =
	| { type: 'h2'; id: string; text: string }
	| { type: 'h3'; id: string; text: string }
	| { type: 'p'; tokens: InlineToken[] }
	| { type: 'ul'; items: InlineToken[][] }
	| { type: 'ol'; items: InlineToken[][] }
	| { type: 'quote'; tokens: InlineToken[] }
	| { type: 'hr' };

export function estimateReadingTimeMinutes(content: string): number {
	const words = content
		.replace(/[#>*_`[\]()-]/g, ' ')
		.trim()
		.split(/\s+/)
		.filter(Boolean).length;
	return Math.max(1, Math.ceil(words / 200));
}

export function formatBlogDate(value: Date | string | null | undefined): string {
	if (!value) return '—';
	const d = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(d.getTime())) return '—';
	return new Intl.DateTimeFormat('id-ID', {
		day: 'numeric',
		month: 'long',
		year: 'numeric'
	}).format(d);
}

function isSafeLinkHref(rawHref: string): { ok: boolean; href: string; external: boolean } {
	const href = rawHref.trim();
	if (href.startsWith('/') && !href.startsWith('//')) {
		return { ok: true, href, external: false };
	}
	try {
		const url = new URL(href);
		if (url.protocol === 'https:' || url.protocol === 'http:') {
			return { ok: true, href: url.toString(), external: true };
		}
	} catch {
		// Invalid URL
	}
	return { ok: false, href: '', external: false };
}

export function parseInlineTokens(input: string): InlineToken[] {
	const tokens: InlineToken[] = [];
	const regex = /(\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)]+)\))/g;
	let lastIndex = 0;

	for (const match of input.matchAll(regex)) {
		const matchIndex = match.index ?? 0;
		if (matchIndex > lastIndex) {
			tokens.push({ type: 'text', text: input.slice(lastIndex, matchIndex) });
		}

		if (match[2] !== undefined) {
			tokens.push({ type: 'bold', text: match[2] });
		} else if (match[3] !== undefined) {
			tokens.push({ type: 'italic', text: match[3] });
		} else if (match[4] !== undefined && match[5] !== undefined) {
			const safe = isSafeLinkHref(match[5]);
			if (safe.ok) {
				tokens.push({
					type: 'link',
					text: match[4],
					href: safe.href,
					external: safe.external
				});
			} else {
				tokens.push({ type: 'text', text: match[4] });
			}
		}

		lastIndex = matchIndex + match[0].length;
	}

	if (lastIndex < input.length) {
		tokens.push({ type: 'text', text: input.slice(lastIndex) });
	}

	return tokens.length > 0 ? tokens : [{ type: 'text', text: input }];
}

export function parseBlogContent(content: string): BlogContentBlock[] {
	const lines = content.replace(/\r\n/g, '\n').split('\n');
	const blocks: BlogContentBlock[] = [];
	let paragraphLines: string[] = [];
	let ulItems: InlineToken[][] = [];
	let olItems: InlineToken[][] = [];
	let quoteLines: string[] = [];
	const usedHeadingIds = new Map<string, number>();

	function makeHeadingId(text: string): string {
		const base = slugify(text, 80) || 'bagian';
		const count = usedHeadingIds.get(base) ?? 0;
		usedHeadingIds.set(base, count + 1);
		return count === 0 ? base : `${base}-${count + 1}`;
	}

	function flushParagraph() {
		if (paragraphLines.length > 0) {
			blocks.push({ type: 'p', tokens: parseInlineTokens(paragraphLines.join(' ')) });
			paragraphLines = [];
		}
	}

	function flushUl() {
		if (ulItems.length > 0) {
			blocks.push({ type: 'ul', items: ulItems });
			ulItems = [];
		}
	}

	function flushOl() {
		if (olItems.length > 0) {
			blocks.push({ type: 'ol', items: olItems });
			olItems = [];
		}
	}

	function flushQuote() {
		if (quoteLines.length > 0) {
			blocks.push({ type: 'quote', tokens: parseInlineTokens(quoteLines.join(' ')) });
			quoteLines = [];
		}
	}

	function flushAll() {
		flushParagraph();
		flushUl();
		flushOl();
		flushQuote();
	}

	for (const rawLine of lines) {
		const line = rawLine.trim();

		if (line.length === 0) {
			flushAll();
			continue;
		}

		if (/^-{3,}$/.test(line)) {
			flushAll();
			blocks.push({ type: 'hr' });
			continue;
		}

		const h3Match = line.match(/^###\s+(.+)$/);
		if (h3Match?.[1]) {
			flushAll();
			const text = h3Match[1].trim();
			blocks.push({ type: 'h3', id: makeHeadingId(text), text });
			continue;
		}

		const h2Match = line.match(/^##\s+(.+)$/) ?? line.match(/^#\s+(.+)$/);
		if (h2Match?.[1]) {
			flushAll();
			const text = h2Match[1].trim();
			blocks.push({ type: 'h2', id: makeHeadingId(text), text });
			continue;
		}

		const ulMatch = line.match(/^[-*•]\s+(.+)$/);
		if (ulMatch?.[1]) {
			flushParagraph();
			flushOl();
			flushQuote();
			ulItems.push(parseInlineTokens(ulMatch[1].trim()));
			continue;
		}

		const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
		if (olMatch?.[1]) {
			flushParagraph();
			flushUl();
			flushQuote();
			olItems.push(parseInlineTokens(olMatch[1].trim()));
			continue;
		}

		const quoteMatch = line.match(/^>\s*(.+)$/);
		if (quoteMatch?.[1]) {
			flushParagraph();
			flushUl();
			flushOl();
			quoteLines.push(quoteMatch[1].trim());
			continue;
		}

		flushUl();
		flushOl();
		flushQuote();
		paragraphLines.push(line);
	}

	flushAll();
	return blocks;
}

export function serializeJsonLd(data: unknown): string {
	return JSON.stringify(data).replace(/</g, '\\u003c');
}
