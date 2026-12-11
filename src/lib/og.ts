import sharp from 'sharp';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

function escapeXml(value: string): string {
	return value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');
}

function wrapTitle(title: string, maxCharsPerLine: number, maxLines: number): string[] {
	const words = title.trim().split(/\s+/).filter(Boolean);
	if (words.length === 0) return ['CE Cloud Docs'];

	const lines: string[] = [];
	let current = '';

	for (const word of words) {
		const candidate = current ? `${current} ${word}` : word;
		if (candidate.length <= maxCharsPerLine) {
			current = candidate;
			continue;
		}
		if (current) {
			lines.push(current);
			current = word;
		} else {
			lines.push(word.slice(0, maxCharsPerLine - 1) + '…');
			current = '';
		}
		if (lines.length === maxLines) break;
	}

	if (current && lines.length < maxLines) {
		lines.push(current);
	} else if (current && lines.length === maxLines) {
		const last = lines[maxLines - 1];
		lines[maxLines - 1] =
			last.length >= maxCharsPerLine ? last.slice(0, maxCharsPerLine - 1) + '…' : `${last}…`;
	}

	return lines;
}

/**
 * Renders a left-aligned Open Graph card SVG for a documentation page title.
 */
export function renderOgSvg(title: string): string {
	const singleLineMax = 24;
	const multiLineMax = 28;
	const lines =
		title.trim().length <= singleLineMax
			? [title.trim()]
			: wrapTitle(title, multiLineMax, 3);

	const fontSize = lines.length === 1 ? 68 : lines.length === 2 ? 58 : 50;
	const lineHeight = Math.round(fontSize * 1.18);
	// Vertically center the title block between header (y~150) and divider (y~382)
	const titleStartY = lines.length === 1 ? 302 : lines.length === 2 ? 260 : 235;
	const dividerY = lines.length === 3 ? 416 : 382;
	const pillY = lines.length === 3 ? 460 : 434;

	const tspans = lines
		.map(
			(line, index) =>
				`<tspan x="0" dy="${index === 0 ? 0 : lineHeight}">${escapeXml(line)}</tspan>`
		)
		.join('');

	return `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" />
      <stop offset="100%" stop-color="#f8fafc" />
    </linearGradient>

    <linearGradient id="topLeftArcGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#f6871f" stop-opacity="0.32" />
      <stop offset="100%" stop-color="#f6871f" stop-opacity="0.03" />
    </linearGradient>
    <linearGradient id="bottomRightArcGrad" x1="1" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="#f6871f" stop-opacity="0.50" />
      <stop offset="100%" stop-color="#f6871f" stop-opacity="0.06" />
    </linearGradient>
  </defs>

  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#bgGrad)" />

  <circle cx="-15" cy="-25" r="170" fill="none" stroke="url(#topLeftArcGrad)" stroke-width="58" />
  <circle cx="1180" cy="645" r="235" fill="none" stroke="url(#bottomRightArcGrad)" stroke-width="76" />

  <g transform="translate(88, 72)">
    <g transform="translate(36, 38) scale(0.34) translate(-332.11, -252.99)">
      <path fill="#949494" d="M391.19,251.86c0,31.22-25.31,56.54-56.54,56.54-17.25,0-32.7-7.73-43.07-19.91l59.3-27.69-13.04-27.91-59.08,27.59c-.43-2.81-.65-5.68-.65-8.61,0-31.22,25.31-56.54,56.54-56.54s56.54,25.31,56.54,56.54Z"/>
      <path fill="#f6871f" d="M430.81,291.85c-15.39,39.56-53.84,67.59-98.84,67.59-58.56,0-106.03-47.47-106.03-106.03s47.47-106.03,106.03-106.03c15.68,0,30.56,3.4,43.95,9.51l-10.08,22.67c-9.83-4.38-20.72-6.81-32.18-6.81-43.76,0-79.24,35.48-79.24,79.24s35.48,79.24,79.24,79.24c32.47,0,60.37-19.52,72.61-47.47l24.54,8.08Z"/>
    </g>

    <line x1="94" y1="6" x2="94" y2="70" stroke="#cbd5e1" stroke-width="2" />

    <text x="116" y="36" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="30" font-weight="700" fill="#0f172a" letter-spacing="0.5">CE CLOUD</text>
    <text x="116" y="64" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="16" font-weight="400" fill="#334155" letter-spacing="4.2">DOCUMENTATION</text>
  </g>

  <g transform="translate(88, ${titleStartY})">
    <text x="0" y="0" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="${fontSize}" font-weight="700" fill="#0f172a" letter-spacing="-1.0">${tspans}</text>
  </g>

  <line x1="88" y1="${dividerY}" x2="420" y2="${dividerY}" stroke="#e2e8f0" stroke-width="2" />

  <g transform="translate(88, ${pillY})">
    <rect x="0" y="0" width="382" height="60" rx="30" fill="#ffffff" stroke="#f6871f" stroke-width="2.2" />
    <g transform="translate(36, 30)" fill="none" stroke="#f6871f" stroke-width="2">
      <circle cx="0" cy="0" r="14" />
      <ellipse cx="0" cy="0" rx="6.5" ry="14" />
      <line x1="-14" y1="0" x2="14" y2="0" />
      <path d="M-11.5 -7 Q0 -4 11.5 -7" />
      <path d="M-11.5 7 Q0 4 11.5 7" />
    </g>
    <text x="66" y="38" font-family="Liberation Sans, DejaVu Sans, sans-serif" font-size="23" font-weight="700" fill="#0f172a">docs.cloud.ce.kmitl.ac.th</text>
  </g>
</svg>`;
}

/**
 * Generates a PNG buffer for a documentation page's Open Graph card.
 */
export async function renderOgPng(title: string): Promise<Buffer> {
	const svg = renderOgSvg(title);
	return sharp(Buffer.from(svg)).png().toBuffer();
}
