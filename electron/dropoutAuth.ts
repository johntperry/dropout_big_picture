import { BrowserWindow, session, shell } from 'electron';
import type { AuthSession } from '../src/types/catalog';
import {
  DROPOUT_CHROME_UA,
  DROPOUT_LOGIN_URL,
  DROPOUT_LOGOUT_URL,
  DROPOUT_ORIGIN,
  DROPOUT_PARTITION,
  DropoutSessionManager,
  configureDropoutSession,
} from './dropoutSession';

const ALLOWED_AUTH_HOSTS = new Set([
  'watch.dropout.tv',
  'www.dropout.tv',
  'dropout.tv',
  'dropout.vhx.tv',
  'vhx.tv',
  'auth.vhx.com',
  'api.vhx.tv',
  'api.vhx.com',
  'vimeo.com',
  'accounts.google.com',
  'www.google.com',
  'www.recaptcha.net',
  'appleid.apple.com',
]);

function isAllowedAuthUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (ALLOWED_AUTH_HOSTS.has(parsed.hostname)) return true;
    return (
      parsed.hostname.endsWith('.dropout.tv') ||
      parsed.hostname.endsWith('.vhx.tv') ||
      parsed.hostname.endsWith('.vhx.com') ||
      parsed.hostname.endsWith('.vimeo.com')
    );
  } catch {
    return false;
  }
}

export class DropoutAuthManager {
  private readonly sessionManager: DropoutSessionManager;
  private readonly getParentWindow: () => BrowserWindow | null;
  private readonly onSessionChanged?: (next: AuthSession) => void;
  private activeLoginWindow: BrowserWindow | null = null;

  constructor(options: {
    sessionManager: DropoutSessionManager;
    getParentWindow: () => BrowserWindow | null;
    onSessionChanged?: (next: AuthSession) => void;
  }) {
    this.sessionManager = options.sessionManager;
    this.getParentWindow = options.getParentWindow;
    this.onSessionChanged = options.onSessionChanged;
  }

  async getSession(forceRefresh = false): Promise<AuthSession> {
    try {
      const bootstrap = await this.sessionManager.getBootstrap(forceRefresh);
      return bootstrap.session;
    } catch {
      return {
        authenticated: false,
        mode: 'live',
        email: null,
        displayName: null,
        subscriptionStatus: 'signed-out',
      };
    }
  }

  async openSignInFlow(email?: string): Promise<AuthSession> {
    if (this.activeLoginWindow && !this.activeLoginWindow.isDestroyed()) {
      this.activeLoginWindow.focus();
      return this.getSession(true);
    }

    const ses = session.fromPartition(DROPOUT_PARTITION);
    configureDropoutSession(ses);

    const parent = this.getParentWindow();

    return new Promise<AuthSession>((resolve) => {
      let settled = false;
      let checkingAuth = false;

      const loginWin = new BrowserWindow({
        width: 560,
        height: 760,
        minWidth: 460,
        minHeight: 620,
        parent: parent ?? undefined,
        modal: false,
        center: true,
        autoHideMenuBar: true,
        backgroundColor: '#0b0b0f',
        title: 'Sign In to Dropout.tv',
        webPreferences: {
          partition: DROPOUT_PARTITION,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
        },
      });

      this.activeLoginWindow = loginWin;
      loginWin.setMenuBarVisibility(false);

      const finish = async (forceRefresh: boolean) => {
        if (settled) return;
        settled = true;
        this.activeLoginWindow = null;
        if (!loginWin.isDestroyed()) {
          loginWin.close();
        }
        this.sessionManager.invalidate();
        const latest = await this.getSession(forceRefresh);
        this.onSessionChanged?.(latest);
        resolve(latest);
      };

      const checkAuthenticated = async () => {
        if (settled || checkingAuth || loginWin.isDestroyed()) return;
        checkingAuth = true;
        try {
          const currentUrl = loginWin.webContents.getURL();
          if (!currentUrl.startsWith(DROPOUT_ORIGIN)) return;

          // Check window._current_user directly in the loaded official page
          const pageUser = (await loginWin.webContents
            .executeJavaScript(
              '(() => { const u = window._current_user; return u && (u.id || u.email) ? { id: u.id, email: u.email, name: u.name } : null; })()',
              true
            )
            .catch(() => null)) as {
            id?: number | string | null;
            email?: string | null;
            name?: string | null;
          } | null;

          if (pageUser && (pageUser.id || pageUser.email)) {
            await finish(true);
            return;
          }

          // If redirected away from /login onto watch.dropout.tv, verify via session fetch
          const pathname = new URL(currentUrl).pathname;
          if (!pathname.startsWith('/login')) {
            this.sessionManager.invalidate();
            const probe = await this.getSession(true);
            if (probe.authenticated) {
              await finish(false);
            }
          }
        } finally {
          checkingAuth = false;
        }
      };

      // Allow official Dropout/VHX auth & reCAPTCHA domains inside window; open others externally
      loginWin.webContents.setWindowOpenHandler(({ url }) => {
        if (isAllowedAuthUrl(url)) {
          void loginWin.loadURL(url, { userAgent: DROPOUT_CHROME_UA });
          return { action: 'deny' };
        }
        if (url.startsWith('https://') || url.startsWith('http://')) {
          void shell.openExternal(url);
        }
        return { action: 'deny' };
      });

      const trimmedEmail = email?.trim() ?? '';

      loginWin.webContents.on('did-finish-load', () => {
        const currentUrl = loginWin.webContents.getURL();

        // Pre-fill email field on official /login page if provided (never handles passwords)
        if (trimmedEmail && currentUrl.includes('/login')) {
          const safeEmail = JSON.stringify(trimmedEmail);
          void loginWin.webContents
            .executeJavaScript(
              `(() => {
                const input = document.querySelector('#signin-email-input, input[type="email"]');
                if (input && !input.value) {
                  input.value = ${safeEmail};
                  input.dispatchEvent(new Event('input', { bubbles: true }));
                  input.dispatchEvent(new Event('change', { bubbles: true }));
                }
              })()`,
              true
            )
            .catch(() => {});
        }

        void checkAuthenticated();
      });

      loginWin.webContents.on('did-navigate', () => {
        void checkAuthenticated();
      });

      loginWin.webContents.on('did-navigate-in-page', () => {
        void checkAuthenticated();
      });

      // Allow Esc to close the login window cleanly
      loginWin.webContents.on('before-input-event', (event, input) => {
        if (input.type === 'keyDown' && input.key === 'Escape') {
          event.preventDefault();
          loginWin.close();
        }
      });

      loginWin.on('closed', () => {
        void finish(true);
      });

      void loginWin.loadURL(DROPOUT_LOGIN_URL, {
        userAgent: DROPOUT_CHROME_UA,
      });
    });
  }

  async signOut(): Promise<AuthSession> {
    const ses = session.fromPartition(DROPOUT_PARTITION);
    configureDropoutSession(ses);

    // Best-effort server logout before clearing local official cookies
    try {
      await ses.fetch(DROPOUT_LOGOUT_URL, {
        method: 'GET',
        headers: { 'User-Agent': DROPOUT_CHROME_UA },
        redirect: 'manual',
      });
    } catch {
      // Ignore network failures during sign-out; always clear local partition
    }

    await ses.clearStorageData({
      storages: ['cookies', 'localstorage', 'shadercache', 'cachestorage'],
    });
    this.sessionManager.invalidate();

    const signedOut: AuthSession = {
      authenticated: false,
      mode: 'live',
      email: null,
      displayName: null,
      subscriptionStatus: 'signed-out',
    };
    this.onSessionChanged?.(signedOut);
    return signedOut;
  }
}
