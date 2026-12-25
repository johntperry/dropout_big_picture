export type ArtMotif =
  | 'stage-lights'
  | 'd20-cosmos'
  | 'sound-waves'
  | 'neon-lounge'
  | 'trivia-buzzer'
  | 'lecture-podium'
  | 'kitchen-flame'
  | 'news-ticker'
  | 'musical-board';

export interface PosterArtOptions {
  title: string;
  subtitle?: string;
  categoryLabel: string;
  accentColor: string;
  secondaryColor: string;
  motif: ArtMotif;
  badge?: string;
}

export interface ThumbnailArtOptions {
  seriesTitle: string;
  episodeTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  accentColor: string;
  secondaryColor: string;
  motif: ArtMotif;
  seed?: number;
}

export interface BackdropArtOptions {
  title: string;
  tagline: string;
  accentColor: string;
  secondaryColor: string;
  motif: ArtMotif;
}

const DISPLAY_FONT = "'Raleway', 'Montserrat', 'Arial Black', system-ui, sans-serif";
const BODY_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toSvgDataUri(svg: string): string {
  const compacted = svg.replace(/\s*\n\s*/g, ' ').replace(/>\s+</g, '><').trim();
  return `data:image/svg+xml;utf8,${encodeURIComponent(compacted)}`;
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (`${current} ${word}`.length <= maxCharsPerLine) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        break;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  const usedWords = lines.join(' ').split(/\s+/).length;
  if (usedWords < words.length && lines.length > 0) {
    const lastIdx = lines.length - 1;
    const base = lines[lastIdx].replace(/[.,!?;:]+$/, '');
    lines[lastIdx] = base.length > maxCharsPerLine - 1 ? `${base.slice(0, maxCharsPerLine - 1)}…` : `${base}…`;
  }

  return lines;
}

function renderMotifLayer(
  motif: ArtMotif,
  accent: string,
  secondary: string,
  cx: number,
  cy: number,
  scale: number,
  variant = 0,
  allowText = true
): string {
  const shiftX = ((variant % 3) - 1) * 18;
  const shiftY = (((variant + 1) % 3) - 1) * 12;
  const transform = `translate(${cx + shiftX} ${cy + shiftY}) scale(${scale})`;

  switch (motif) {
    case 'stage-lights':
      return `
        <g transform="${transform}">
          <polygon points="-220,-180 -60,210 -200,210" fill="${accent}" opacity="0.14"/>
          <polygon points="220,-180 200,210 60,210" fill="${secondary}" opacity="0.15"/>
          <circle cx="0" cy="0" r="148" fill="none" stroke="${accent}" stroke-width="14" opacity="0.88"/>
          <circle cx="0" cy="0" r="112" fill="none" stroke="${secondary}" stroke-width="12" opacity="0.82"/>
          <circle cx="0" cy="0" r="76" fill="none" stroke="${accent}" stroke-width="10" opacity="0.72"/>
          <circle cx="0" cy="0" r="40" fill="${secondary}" opacity="0.26"/>
          <path d="M -165 62 A 165 165 0 0 1 165 62" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-dasharray="10 10" opacity="0.35"/>
          <circle cx="-112" cy="-102" r="11" fill="${accent}"/>
          <circle cx="112" cy="-102" r="11" fill="${secondary}"/>
          <circle cx="0" cy="-148" r="13" fill="#ffffff" opacity="0.9"/>
        </g>`;

    case 'd20-cosmos':
      return `
        <g transform="${transform}">
          <ellipse cx="0" cy="0" rx="185" ry="64" transform="rotate(-22)" fill="none" stroke="${secondary}" stroke-width="2" stroke-dasharray="6 8" opacity="0.5"/>
          <ellipse cx="0" cy="0" rx="158" ry="52" transform="rotate(28)" fill="none" stroke="${accent}" stroke-width="2" opacity="0.4"/>
          <polygon points="0,-138 118,-68 118,68 0,138 -118,68 -118,-68" fill="${accent}" fill-opacity="0.16" stroke="${secondary}" stroke-width="4"/>
          <polygon points="0,-78 72,44 -72,44" fill="${secondary}" fill-opacity="0.14" stroke="${accent}" stroke-width="3.5"/>
          <line x1="0" y1="-138" x2="0" y2="-78" stroke="${secondary}" stroke-width="2.5"/>
          <line x1="118" y1="-68" x2="0" y2="-78" stroke="${accent}" stroke-width="2.5"/>
          <line x1="-118" y1="-68" x2="0" y2="-78" stroke="${accent}" stroke-width="2.5"/>
          <line x1="118" y1="-68" x2="72" y2="44" stroke="${secondary}" stroke-width="2.5"/>
          <line x1="-118" y1="-68" x2="-72" y2="44" stroke="${secondary}" stroke-width="2.5"/>
          <line x1="118" y1="68" x2="72" y2="44" stroke="${accent}" stroke-width="2.5"/>
          <line x1="-118" y1="68" x2="-72" y2="44" stroke="${accent}" stroke-width="2.5"/>
          <line x1="0" y1="138" x2="72" y2="44" stroke="${secondary}" stroke-width="2.5"/>
          <line x1="0" y1="138" x2="-72" y2="44" stroke="${secondary}" stroke-width="2.5"/>
          ${
            allowText
              ? `<text x="0" y="16" text-anchor="middle" font-family="${DISPLAY_FONT}" font-size="52" font-weight="900" fill="${secondary}" opacity="0.92">20</text>`
              : `<polygon points="0,-32 24,14 -24,14" fill="${secondary}" opacity="0.82"/>`
          }
          <circle cx="-142" cy="-94" r="4" fill="#ffffff" opacity="0.85"/>
          <circle cx="152" cy="-58" r="3" fill="${secondary}" opacity="0.9"/>
          <circle cx="134" cy="106" r="4.5" fill="#ffffff" opacity="0.75"/>
          <circle cx="-158" cy="78" r="3.5" fill="${accent}" opacity="0.9"/>
        </g>`;

    case 'sound-waves':
      return `
        <g transform="${transform}">
          <circle cx="0" cy="0" r="145" fill="none" stroke="${accent}" stroke-width="3" opacity="0.28"/>
          <circle cx="0" cy="0" r="106" fill="none" stroke="${secondary}" stroke-width="3" stroke-dasharray="14 8" opacity="0.45"/>
          <rect x="-132" y="-34" width="16" height="68" rx="8" fill="${accent}" opacity="0.75"/>
          <rect x="-102" y="-76" width="16" height="152" rx="8" fill="${secondary}" opacity="0.92"/>
          <rect x="-72" y="-52" width="16" height="104" rx="8" fill="${accent}" opacity="0.85"/>
          <rect x="-42" y="-114" width="18" height="228" rx="9" fill="${accent}"/>
          <rect x="-10" y="-88" width="20" height="176" rx="10" fill="${secondary}"/>
          <rect x="24" y="-122" width="18" height="244" rx="9" fill="${accent}"/>
          <rect x="56" y="-66" width="16" height="132" rx="8" fill="${secondary}" opacity="0.92"/>
          <rect x="86" y="-92" width="16" height="184" rx="8" fill="${accent}" opacity="0.85"/>
          <rect x="116" y="-40" width="16" height="80" rx="8" fill="${secondary}" opacity="0.75"/>
        </g>`;

    case 'neon-lounge':
      return `
        <g transform="${transform}">
          <path d="M -132 132 L -132 -18 A 132 132 0 0 1 132 -18 L 132 132" fill="${accent}" fill-opacity="0.08" stroke="${accent}" stroke-width="8"/>
          <path d="M -100 132 L -100 -18 A 100 100 0 0 1 100 -18 L 100 132" fill="none" stroke="${secondary}" stroke-width="6" opacity="0.9"/>
          <path d="M -68 132 L -68 -18 A 68 68 0 0 1 68 -18 L 68 132" fill="none" stroke="#ffffff" stroke-width="2.5" opacity="0.45"/>
          <circle cx="0" cy="-22" r="34" fill="${secondary}" fill-opacity="0.24" stroke="${accent}" stroke-width="4"/>
          <line x1="-156" y1="132" x2="156" y2="132" stroke="${accent}" stroke-width="4" opacity="0.75"/>
          <polygon points="-148,-108 -136,-92 -148,-76 -160,-92" fill="${secondary}"/>
          <polygon points="148,-96 160,-80 148,-64 136,-80" fill="${accent}"/>
        </g>`;

    case 'trivia-buzzer':
      return `
        <g transform="${transform}">
          <circle cx="0" cy="0" r="142" fill="none" stroke="${accent}" stroke-width="4" stroke-dasharray="18 10" opacity="0.45"/>
          <ellipse cx="0" cy="54" rx="134" ry="44" fill="#181c2b" stroke="${secondary}" stroke-width="5"/>
          <path d="M -98 44 A 98 92 0 0 1 98 44 Z" fill="${accent}" opacity="0.9"/>
          <path d="M -72 24 A 72 64 0 0 1 72 24" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity="0.5"/>
          <rect x="-112" y="42" width="224" height="24" rx="10" fill="${secondary}"/>
          <path d="M -126 -72 L -94 -46 M 126 -72 L 94 -46 M 0 -132 L 0 -92" stroke="${secondary}" stroke-width="9" stroke-linecap="round"/>
          <circle cx="0" cy="-148" r="9" fill="${accent}"/>
        </g>`;

    case 'lecture-podium':
      return `
        <g transform="${transform}">
          <rect x="-148" y="-118" width="296" height="168" rx="14" fill="#121c22" stroke="${accent}" stroke-width="5"/>
          <rect x="-126" y="-94" width="112" height="18" rx="6" fill="${secondary}"/>
          <rect x="-126" y="-62" width="154" height="10" rx="5" fill="#ffffff" opacity="0.55"/>
          <rect x="-126" y="-42" width="128" height="10" rx="5" fill="#ffffff" opacity="0.35"/>
          <circle cx="84" cy="-34" r="44" fill="none" stroke="${accent}" stroke-width="14"/>
          <path d="M 84 -34 L 84 -78 A 44 44 0 0 1 124 -16 Z" fill="${secondary}"/>
          <polygon points="-58,72 58,72 40,148 -40,148" fill="${accent}" opacity="0.88"/>
          <rect x="-74" y="60" width="148" height="16" rx="6" fill="${secondary}"/>
        </g>`;

    case 'kitchen-flame':
      return `
        <g transform="${transform}">
          <circle cx="0" cy="6" r="144" fill="${accent}" opacity="0.14"/>
          <path d="M 0 -134 C 66 -62 112 -4 96 64 C 82 118 42 144 0 144 C -42 144 -82 118 -96 64 C -112 -4 -66 -62 0 -134 Z" fill="${accent}" opacity="0.88"/>
          <path d="M 0 -64 C 38 -18 62 18 52 66 C 44 102 22 122 0 122 C -22 122 -44 102 -52 66 C -62 18 -38 -18 0 -64 Z" fill="${secondary}" opacity="0.95"/>
          <path d="M -126 126 A 126 68 0 0 1 126 126" fill="none" stroke="#ffffff" stroke-width="4" opacity="0.4"/>
          <circle cx="0" cy="-148" r="10" fill="${secondary}"/>
        </g>`;

    case 'news-ticker':
      return `
        <g transform="${transform}">
          <circle cx="0" cy="-16" r="118" fill="none" stroke="${accent}" stroke-width="4" opacity="0.72"/>
          <ellipse cx="0" cy="-16" rx="62" ry="118" fill="none" stroke="${accent}" stroke-width="3" opacity="0.5"/>
          <line x1="-118" y1="-16" x2="118" y2="-16" stroke="${accent}" stroke-width="3" opacity="0.55"/>
          <line x1="-102" y1="-72" x2="102" y2="-72" stroke="${accent}" stroke-width="2.5" opacity="0.4"/>
          <line x1="-102" y1="40" x2="102" y2="40" stroke="${accent}" stroke-width="2.5" opacity="0.4"/>
          <rect x="-166" y="64" width="332" height="44" rx="6" fill="${accent}"/>
          <rect x="-152" y="76" width="84" height="20" rx="4" fill="${secondary}"/>
          <rect x="-54" y="80" width="196" height="12" rx="4" fill="#ffffff" opacity="0.9"/>
          <circle cx="-132" cy="-108" r="12" fill="${accent}"/>
          <rect x="-110" y="-116" width="66" height="16" rx="4" fill="${secondary}"/>
        </g>`;

    case 'musical-board':
      return `
        <g transform="${transform}">
          <path d="M -164 -26 Q -82 -128 0 -26 T 164 -26" fill="none" stroke="${secondary}" stroke-width="9" stroke-linecap="round"/>
          <path d="M -164 14 Q -82 -88 0 14 T 164 14" fill="none" stroke="${accent}" stroke-width="7" stroke-linecap="round" opacity="0.82"/>
          <rect x="-138" y="48" width="276" height="92" rx="12" fill="#13172b" stroke="${accent}" stroke-width="4"/>
          <rect x="-120" y="62" width="30" height="64" rx="4" fill="#f7f9ff" opacity="0.9"/>
          <rect x="-82" y="62" width="30" height="64" rx="4" fill="#f7f9ff" opacity="0.9"/>
          <rect x="-44" y="62" width="30" height="64" rx="4" fill="#f7f9ff" opacity="0.9"/>
          <rect x="-6" y="62" width="30" height="64" rx="4" fill="#f7f9ff" opacity="0.9"/>
          <rect x="32" y="62" width="30" height="64" rx="4" fill="#f7f9ff" opacity="0.9"/>
          <rect x="70" y="62" width="30" height="64" rx="4" fill="#f7f9ff" opacity="0.9"/>
          <rect x="-98" y="62" width="20" height="38" rx="3" fill="${accent}"/>
          <rect x="-60" y="62" width="20" height="38" rx="3" fill="${accent}"/>
          <rect x="16" y="62" width="20" height="38" rx="3" fill="${secondary}"/>
          <rect x="54" y="62" width="20" height="38" rx="3" fill="${accent}"/>
        </g>`;
  }
}

export function createPosterArt(options: PosterArtOptions): string {
  const {
    title,
    categoryLabel,
    accentColor,
    secondaryColor,
    motif,
  } = options;

  const titleLines = wrapLines(title.toUpperCase(), 11, 3);
  const longestLineLength = titleLines.reduce((max, line) => Math.max(max, line.length), 1);
  const maxByLineCount = titleLines.length >= 3 ? 34 : titleLines.length === 2 ? 38 : 40;
  const maxByWidth = Math.floor(316 / (longestLineLength * 0.86));
  const titleFontSize = Math.max(24, Math.min(maxByLineCount, maxByWidth));
  const lineStep = Math.round(titleFontSize * 1.18);
  const titleStartY = 514 - (titleLines.length - 1) * lineStep;

  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="36" y="${titleStartY + idx * lineStep}" font-family="${DISPLAY_FONT}" font-size="${titleFontSize}" font-weight="900" letter-spacing="-0.4" fill="#f5f7fa">${escapeXml(line)}</text>`
    )
    .join('');

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" width="400" height="600">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#15161e"/>
          <stop offset="55%" stop-color="#0e1016"/>
          <stop offset="100%" stop-color="#090a0e"/>
        </linearGradient>
        <radialGradient id="glowA" cx="50%" cy="36%" r="58%">
          <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.16"/>
          <stop offset="62%" stop-color="${secondaryColor}" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="#090a0e" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="bottomFade" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#090a0e" stop-opacity="0"/>
          <stop offset="48%" stop-color="#090a0e" stop-opacity="0.76"/>
          <stop offset="100%" stop-color="#090a0e" stop-opacity="0.98"/>
        </linearGradient>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.1" fill="#ffffff" opacity="0.05"/>
        </pattern>
      </defs>
      <rect width="400" height="600" fill="url(#bg)"/>
      <rect width="400" height="600" fill="url(#glowA)"/>
      <rect width="400" height="600" fill="url(#dots)"/>
      <g opacity="0.78">
        ${renderMotifLayer(motif, accentColor, secondaryColor, 200, 224, 0.84, 0, true)}
      </g>
      <rect x="0" y="290" width="400" height="310" fill="url(#bottomFade)"/>
      <text x="36" y="${titleStartY - 34}" font-family="${BODY_FONT}" font-size="12" font-weight="700" letter-spacing="2.2" fill="#9aa3b2">${escapeXml(categoryLabel.toUpperCase())}</text>
      ${titleSvg}
      <text x="364" y="566" text-anchor="end" font-family="${DISPLAY_FONT}" font-size="12" font-weight="800" letter-spacing="1.8" fill="#ffffff" opacity="0.46">DROPOUT</text>
    </svg>`;

  return toSvgDataUri(svg);
}

export function createThumbnailArt(options: ThumbnailArtOptions): string {
  const {
    seasonNumber,
    episodeNumber,
    accentColor,
    secondaryColor,
    motif,
    seed = seasonNumber * 7 + episodeNumber,
  } = options;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="640" height="360">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#161822"/>
          <stop offset="55%" stop-color="#0f1118"/>
          <stop offset="100%" stop-color="#090a0f"/>
        </linearGradient>
        <radialGradient id="spot" cx="50%" cy="48%" r="58%">
          <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.16"/>
          <stop offset="58%" stop-color="${secondaryColor}" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="#090a0f" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="scrim" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#08090e" stop-opacity="0.1"/>
          <stop offset="70%" stop-color="#08090e" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#08090e" stop-opacity="0.62"/>
        </linearGradient>
        <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#ffffff" stroke-width="0.7" opacity="0.045"/>
        </pattern>
      </defs>
      <rect width="640" height="360" fill="url(#bg)"/>
      <rect width="640" height="360" fill="url(#spot)"/>
      <rect width="640" height="360" fill="url(#grid)"/>
      <g opacity="0.8">
        ${renderMotifLayer(motif, accentColor, secondaryColor, 320, 180, 0.88, seed, false)}
      </g>
      <rect width="640" height="360" fill="url(#scrim)"/>
    </svg>`;

  return toSvgDataUri(svg);
}

export function createBackdropArt(options: BackdropArtOptions): string {
  const { accentColor, secondaryColor, motif } = options;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
      <defs>
        <linearGradient id="stageBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0b0c12"/>
          <stop offset="52%" stop-color="#12141e"/>
          <stop offset="100%" stop-color="#090a0f"/>
        </linearGradient>
        <radialGradient id="heroGlow" cx="74%" cy="44%" r="54%">
          <stop offset="0%" stop-color="${accentColor}" stop-opacity="0.18"/>
          <stop offset="48%" stop-color="${secondaryColor}" stop-opacity="0.07"/>
          <stop offset="100%" stop-color="#090a0f" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="rimGlow" cx="88%" cy="18%" r="36%">
          <stop offset="0%" stop-color="${secondaryColor}" stop-opacity="0.1"/>
          <stop offset="100%" stop-color="#090a0f" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="leftTheaterVignette" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#08090e" stop-opacity="0.96"/>
          <stop offset="40%" stop-color="#08090e" stop-opacity="0.82"/>
          <stop offset="72%" stop-color="#08090e" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="#08090e" stop-opacity="0.14"/>
        </linearGradient>
        <linearGradient id="bottomTheaterVignette" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#08090e" stop-opacity="0.15"/>
          <stop offset="68%" stop-color="#08090e" stop-opacity="0.38"/>
          <stop offset="100%" stop-color="#08090e" stop-opacity="0.95"/>
        </linearGradient>
        <pattern id="halftone" width="18" height="18" patternUnits="userSpaceOnUse">
          <circle cx="3" cy="3" r="1.2" fill="#ffffff" opacity="0.045"/>
        </pattern>
      </defs>
      <rect width="1280" height="720" fill="url(#stageBg)"/>
      <rect width="1280" height="720" fill="url(#heroGlow)"/>
      <rect width="1280" height="720" fill="url(#rimGlow)"/>
      <rect width="1280" height="720" fill="url(#halftone)"/>
      <g opacity="0.72">
        ${renderMotifLayer(motif, accentColor, secondaryColor, 935, 340, 1.55, 1, false)}
      </g>
      <rect width="1280" height="720" fill="url(#leftTheaterVignette)"/>
      <rect width="1280" height="720" fill="url(#bottomTheaterVignette)"/>
    </svg>`;

  return toSvgDataUri(svg);
}
