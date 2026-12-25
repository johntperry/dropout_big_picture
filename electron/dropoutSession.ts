import type { Session } from 'electron';
import type { AuthSession } from '../src/types/catalog';

export const DROPOUT_PARTITION = 'persist:dropout-official';
export const DROPOUT_ORIGIN = 'https://watch.dropout.tv';
export const DROPOUT_BROWSE_URL = `${DROPOUT_ORIGIN}/browse`;
export const DROPOUT_LOGIN_URL = `${DROPOUT_ORIGIN}/login`;
export const DROPOUT_LOGOUT_URL = `${DROPOUT_ORIGIN}/logout`;

const CHROME_VERSION =
  typeof process !== 'undefined' && process.versions?.chrome
    ? process.versions.chrome
    : '131.0.0.0';

export const DROPOUT_CHROME_UA = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_VERSION} Safari/537.36`;

export const DEFAULT_API_V1_URL = 'https://api.vhx.tv';
export const DEFAULT_API_V2_URL = 'https://api.vhx.com';
export const DEFAULT_SITE_ID = 36348;
export const DEFAULT_PRODUCT_ID = 28599;
export const DEFAULT_HUB_ID = 1221449;
export const DEFAULT_ALL_SERIES_COLLECTION_ID = 243176;

export interface VhxHubRowLink {
  name: string;
  slug: string;
  itemsCount: number;
  isFeatured: boolean;
  isAutomatic: boolean;
  thumbnailType: string | null;
  itemsHref: string | null;
  collectionPageHref: string | null;
}

export interface DropoutBootstrapState {
  fetchedAt: number;
  session: AuthSession;
  userId: number | null;
  siteId: number;
  hubId: number;
  productId: number;
  apiV1Url: string;
  apiV2Url: string;
  token: string | null;
  tokenExpiresAt: number;
  userHasSubscription: boolean;
  csrfToken: string | null;
  hubRows: VhxHubRowLink[];
  hubNextHref: string | null;
}

export interface EpisodeEmbedInfo {
  embedUrl: string | null;
  videoId: number | null;
  collectionId: number | null;
  userHasSubscription: boolean;
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/\\u0026/g, '&');
}

export function deriveDisplayName(email: string | null): string | null {
  if (!email) return null;
  const local = email.split('@')[0] ?? '';
  const cleaned = local
    .replace(/[._-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return cleaned || 'Dropout Member';
}

function tryParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

interface RawCurrentUser {
  id?: number | string | null;
  email?: string | null;
  name?: string | null;
}

interface RawBrowseProps {
  authenticated?: boolean;
  user_subscribed?: boolean;
  user_id?: number | string | null;
  site_id?: number;
  hub_id?: number;
  product?: { id?: number } | number | null;
  purchased_product_ids?: number[];
  api_v1_url?: string;
  api_v2_url?: string;
  rows?: {
    _links?: {
      next?: { href?: string | null };
    };
    _embedded?: {
      items?: Array<{
        name?: string;
        slug?: string;
        items_count?: number;
        is_featured?: boolean;
        is_automatic?: boolean;
        thumbnail_type?: string | null;
        _links?: {
          items?: { href?: string | null };
          collection_page?: { href?: string | null };
        };
      }>;
    };
  };
}

function parseBrowseDataProps(html: string): RawBrowseProps | null {
  const matches = html.matchAll(/data-props="(\{&quot;[^"]+)"/gi);
  for (const match of matches) {
    const decoded = decodeHtmlEntities(match[1]);
    const parsed = tryParseJson<RawBrowseProps>(decoded);
    if (parsed && (parsed.rows || typeof parsed.authenticated === 'boolean')) {
      return parsed;
    }
  }
  return null;
}

function extractBalancedJsonObject(source: string, startIndex: number): string | null {
  const openIdx = source.indexOf('{', startIndex);
  if (openIdx < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = openIdx; i < source.length; i += 1) {
    const ch = source[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return source.slice(openIdx, i + 1);
      }
    }
  }
  return null;
}

export function parseDropoutBrowseBootstrap(
  html: string,
  now = Date.now()
): DropoutBootstrapState {
  // 1. Parse window._current_user
  let currentUser: RawCurrentUser | null = null;
  const userAssignIdx = html.search(/window\._current_user\s*=/);
  if (userAssignIdx >= 0) {
    const jsonText = extractBalancedJsonObject(html, userAssignIdx);
    if (jsonText) {
      currentUser = tryParseJson<RawCurrentUser>(jsonText);
    }
  }

  // 2. Parse window.VHX.config fields
  const tokenMatch = html.match(/token:\s*"([^"]+)"/);
  const expiresMatch = html.match(/token_expires_in:\s*"(\d+)"/);
  const apiV1Match = html.match(/api_url:\s*"([^"]+)"/);
  const apiV2Match = html.match(/api_v2_url:\s*"([^"]+)"/);
  const subMatch = html.match(/user_has_subscription:\s*"(true|false)"/i);

  const token = tokenMatch?.[1] ?? null;
  const tokenTtlMs = expiresMatch ? Number(expiresMatch[1]) : 3_600_000;

  // 3. Parse #browse-component data-props
  const browseProps = parseBrowseDataProps(html);

  // 4. Parse CSRF token
  const csrfMatch = html.match(
    /<meta[^>]*name="csrf-token"[^>]*content="([^"]+)"/i
  );
  const csrfToken = csrfMatch?.[1] ?? null;

  const rawUserId = currentUser?.id ?? browseProps?.user_id ?? null;
  const parsedUserId =
    rawUserId !== null && rawUserId !== undefined && Number(rawUserId) > 0
      ? Number(rawUserId)
      : null;

  const email =
    typeof currentUser?.email === 'string' && currentUser.email.trim().length > 0
      ? currentUser.email.trim()
      : null;
  const displayName =
    typeof currentUser?.name === 'string' && currentUser.name.trim().length > 0
      ? currentUser.name.trim()
      : deriveDisplayName(email);

  const authenticated = Boolean(
    parsedUserId || browseProps?.authenticated || email
  );
  const userHasSubscription = Boolean(
    subMatch?.[1]?.toLowerCase() === 'true' ||
      browseProps?.user_subscribed ||
      (browseProps?.purchased_product_ids &&
        browseProps.purchased_product_ids.length > 0)
  );

  const productId =
    typeof browseProps?.product === 'number'
      ? browseProps.product
      : browseProps?.product?.id ?? DEFAULT_PRODUCT_ID;

  const rawRows = browseProps?.rows?._embedded?.items ?? [];
  const hubRows: VhxHubRowLink[] = rawRows
    .filter((row) => Boolean(row?.name))
    .map((row) => ({
      name: String(row.name),
      slug: String(row.slug ?? ''),
      itemsCount: Number(row.items_count ?? 0),
      isFeatured: Boolean(row.is_featured),
      isAutomatic: Boolean(row.is_automatic),
      thumbnailType: row.thumbnail_type ?? null,
      itemsHref: row._links?.items?.href ?? null,
      collectionPageHref: row._links?.collection_page?.href ?? null,
    }));

  const session: AuthSession = {
    authenticated,
    mode: 'live',
    email,
    displayName,
    subscriptionStatus: !authenticated
      ? 'signed-out'
      : userHasSubscription
        ? 'active'
        : 'expired',
  };

  return {
    fetchedAt: now,
    session,
    userId: parsedUserId,
    siteId: browseProps?.site_id ?? DEFAULT_SITE_ID,
    hubId: browseProps?.hub_id ?? DEFAULT_HUB_ID,
    productId,
    apiV1Url: browseProps?.api_v1_url ?? apiV1Match?.[1] ?? DEFAULT_API_V1_URL,
    apiV2Url: browseProps?.api_v2_url ?? apiV2Match?.[1] ?? DEFAULT_API_V2_URL,
    token,
    tokenExpiresAt: now + Math.max(60_000, tokenTtlMs - 120_000),
    userHasSubscription,
    csrfToken,
    hubRows,
    hubNextHref: browseProps?.rows?._links?.next?.href ?? null,
  };
}

export function parseEpisodeEmbedConfig(html: string): EpisodeEmbedInfo {
  const embedMatch = html.match(/embed_url:\s*"([^"]+)"/);
  const subMatch = html.match(/user_has_subscription:\s*"(true|false)"/i);
  const embedUrl = embedMatch ? decodeHtmlEntities(embedMatch[1]) : null;

  let videoId: number | null = null;
  let collectionId: number | null = null;

  if (embedUrl) {
    const vidMatch = embedUrl.match(/\/videos\/(\d+)/);
    if (vidMatch) videoId = Number(vidMatch[1]);
    try {
      const parsed = new URL(embedUrl);
      const colParam = parsed.searchParams.get('collection_id');
      if (colParam && /^\d+$/.test(colParam)) {
        collectionId = Number(colParam);
      }
    } catch {
      // Ignore malformed embed URL
    }
  }

  if (!videoId) {
    const commentableMatch = html.match(/COMMENTABLE_ID\s*=\s*(\d+)/);
    if (commentableMatch) videoId = Number(commentableMatch[1]);
  }

  return {
    embedUrl,
    videoId,
    collectionId,
    userHasSubscription: subMatch?.[1]?.toLowerCase() === 'true',
  };
}

export function parseCollectionIdFromHtml(html: string): number | null {
  const match = html.match(/"COLLECTION_ID"\s*:\s*(\d+)/);
  if (match) return Number(match[1]);
  const fallback = html.match(/collection_id["']?\s*[:=]\s*["']?(\d+)/i);
  return fallback ? Number(fallback[1]) : null;
}

const configuredSessions = new WeakSet<Session>();

const TRUSTED_MEDIA_ORIGINS = new Set([
  'https://watch.dropout.tv',
  'https://www.dropout.tv',
  'https://dropout.tv',
  'https://embed.vhx.tv',
  'https://player.vimeo.com',
]);

function isTrustedMediaUrl(rawUrl?: string | null): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    if (TRUSTED_MEDIA_ORIGINS.has(parsed.origin)) return true;
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.dropout.tv') ||
        parsed.hostname.endsWith('.vhx.tv') ||
        parsed.hostname.endsWith('.vimeo.com'))
    );
  } catch {
    return false;
  }
}

const GRANTED_DRM_PERMISSIONS = new Set([
  'mediaKeySystem',
  'media',
  'fullscreen',
  'window-management',
]);

/**
 * Configures the dedicated `persist:dropout-official` Electron session partition
 * with a clean Linux Chrome User-Agent, EME/Widevine permissions for official
 * Dropout/Vimeo origins, and proper official Dropout Referer headers.
 */
export function configureDropoutSession(ses: Session): void {
  if (configuredSessions.has(ses)) return;
  configuredSessions.add(ses);

  ses.setUserAgent(DROPOUT_CHROME_UA);

  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const originUrl = details?.requestingUrl || webContents?.getURL() || '';
    if (GRANTED_DRM_PERMISSIONS.has(permission) && isTrustedMediaUrl(originUrl)) {
      callback(true);
      return;
    }
    callback(false);
  });

  ses.setPermissionCheckHandler((_webContents, permission, requestingOrigin) => {
    if (
      GRANTED_DRM_PERMISSIONS.has(permission) &&
      isTrustedMediaUrl(requestingOrigin)
    ) {
      return true;
    }
    return false;
  });

  ses.webRequest.onBeforeSendHeaders(
    {
      urls: [
        'https://embed.vhx.tv/*',
        'https://player.vimeo.com/*',
        'https://api.vhx.tv/*',
        'https://api.vhx.com/*',
        'https://watch.dropout.tv/*',
      ],
    },
    (details, callback) => {
      const headers = { ...details.requestHeaders };
      headers['User-Agent'] = DROPOUT_CHROME_UA;

      const isEmbedOrApi =
        details.url.startsWith('https://embed.vhx.tv/') ||
        details.url.startsWith('https://api.vhx.tv/') ||
        details.url.startsWith('https://api.vhx.com/');

      if (isEmbedOrApi && !headers['Referer']) {
        headers['Referer'] = `${DROPOUT_ORIGIN}/`;
      }
      if (
        details.url.startsWith('https://player.vimeo.com/') &&
        !headers['Referer']
      ) {
        headers['Referer'] = 'https://embed.vhx.tv/';
      }

      callback({ requestHeaders: headers });
    }
  );
}

export type FetchLike = (
  input: string,
  init?: RequestInit
) => Promise<Response>;

export class DropoutSessionManager {
  private readonly fetchFn: FetchLike;
  private cachedBootstrap: DropoutBootstrapState | null = null;
  private inflightBootstrap: Promise<DropoutBootstrapState> | null = null;

  constructor(fetchFn: FetchLike) {
    this.fetchFn = fetchFn;
  }

  invalidate(): void {
    this.cachedBootstrap = null;
  }

  async getBootstrap(forceRefresh = false): Promise<DropoutBootstrapState> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.cachedBootstrap &&
      this.cachedBootstrap.token &&
      now < this.cachedBootstrap.tokenExpiresAt &&
      now - this.cachedBootstrap.fetchedAt < 5 * 60_000
    ) {
      return this.cachedBootstrap;
    }

    if (!forceRefresh && this.inflightBootstrap) {
      return this.inflightBootstrap;
    }

    const promise = (async () => {
      const response = await this.fetchFn(DROPOUT_BROWSE_URL, {
        method: 'GET',
        headers: {
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'User-Agent': DROPOUT_CHROME_UA,
        },
        redirect: 'follow',
      });

      if (!response.ok) {
        throw new Error(
          `Failed to load Dropout.tv session (${response.status} ${response.statusText})`
        );
      }

      const html = await response.text();
      const parsed = parseDropoutBrowseBootstrap(html);
      this.cachedBootstrap = parsed;
      return parsed;
    })();

    this.inflightBootstrap = promise;
    try {
      return await promise;
    } finally {
      if (this.inflightBootstrap === promise) {
        this.inflightBootstrap = null;
      }
    }
  }

  async fetchJson<T>(
    url: string,
    options: {
      method?: string;
      body?: string;
      retryOn401?: boolean;
    } = {}
  ): Promise<T> {
    const { method = 'GET', body, retryOn401 = true } = options;
    const bootstrap = await this.getBootstrap(false);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': DROPOUT_CHROME_UA,
      Referer: `${DROPOUT_ORIGIN}/`,
    };
    if (bootstrap.token) {
      headers['Authorization'] = `Bearer ${bootstrap.token}`;
    }
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await this.fetchFn(url, {
      method,
      headers,
      body,
    });

    if (res.status === 401 && retryOn401) {
      this.invalidate();
      return this.fetchJson<T>(url, { method, body, retryOn401: false });
    }

    if (!res.ok) {
      throw new Error(`Dropout API request failed (${res.status}): ${url}`);
    }

    if (res.status === 204) {
      return undefined as T;
    }

    return (await res.json()) as T;
  }

  async fetchHtml(url: string): Promise<string> {
    const res = await this.fetchFn(url, {
      method: 'GET',
      headers: {
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'User-Agent': DROPOUT_CHROME_UA,
        Referer: `${DROPOUT_ORIGIN}/`,
      },
      redirect: 'follow',
    });

    if (!res.ok) {
      throw new Error(`Dropout page request failed (${res.status}): ${url}`);
    }

    return res.text();
  }
}
