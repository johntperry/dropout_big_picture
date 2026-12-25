import * as electron from 'electron';
import { app, BrowserWindow, ipcMain, session, shell } from 'electron';
import { join } from 'node:path';
import type { PlayerBridgeCommand } from '../src/adapters/bridge-types';
import { DropoutAuthManager } from './dropoutAuth';
import { DropoutCatalogService, FileProgressStore } from './dropoutCatalog';
import {
  DropoutPlayerController,
  isAllowedPlayerEmbedUrl,
} from './dropoutPlayer';
import {
  DROPOUT_PARTITION,
  DropoutSessionManager,
  configureDropoutSession,
} from './dropoutSession';

// Linux / SteamOS / Gamescope hardware acceleration and controller ergonomics
app.commandLine.appendSwitch('enable-gamepad-extensions');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform-hint', 'auto');
  app.commandLine.appendSwitch(
    'enable-features',
    'VaapiVideoDecoder,VaapiVideoDecodeLinuxGL,CanvasOopRasterization'
  );
}

const isGameMode =
  Boolean(process.env.GAMESCOPE_WAYLAND_DISPLAY) ||
  Boolean(process.env.SteamDeck) ||
  process.argv.includes('--fullscreen') ||
  process.argv.includes('--kiosk');

function detectPlatform(): 'steamos' | 'linux' | 'windows' | 'macos' {
  if (process.platform === 'darwin') return 'macos';
  if (process.platform === 'win32') return 'windows';
  if (process.env.GAMESCOPE_WAYLAND_DISPLAY || process.env.SteamDeck) {
    return 'steamos';
  }
  return 'linux';
}

let mainWindow: BrowserWindow | null = null;
let sessionManager: DropoutSessionManager | null = null;
let catalogService: DropoutCatalogService | null = null;
let authManager: DropoutAuthManager | null = null;
let playerController: DropoutPlayerController | null = null;
let widevineReadyPromise: Promise<void> | null = null;

function ensureServices(): {
  sessionManager: DropoutSessionManager;
  catalogService: DropoutCatalogService;
  authManager: DropoutAuthManager;
  playerController: DropoutPlayerController;
} {
  if (sessionManager && catalogService && authManager && playerController) {
    return { sessionManager, catalogService, authManager, playerController };
  }

  const dropoutSes = session.fromPartition(DROPOUT_PARTITION);
  configureDropoutSession(dropoutSes);

  sessionManager = new DropoutSessionManager((url, init) =>
    dropoutSes.fetch(url, init)
  );
  const progressStore = new FileProgressStore(
    join(app.getPath('userData'), 'watch-progress.json')
  );
  catalogService = new DropoutCatalogService(sessionManager, progressStore);
  authManager = new DropoutAuthManager({
    sessionManager,
    getParentWindow: () => mainWindow,
    onSessionChanged: () => {
      catalogService?.clearCaches();
    },
  });
  playerController = new DropoutPlayerController(() => mainWindow);

  return { sessionManager, catalogService, authManager, playerController };
}

function createMainWindow(): BrowserWindow {
  const { playerController: player } = ensureServices();
  const appPath = app.getAppPath();

  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    fullscreen: isGameMode,
    backgroundColor: '#0b0b0f',
    title: 'Dropout Big Picture',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: join(appPath, 'dist-electron', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
      backgroundThrottling: false,
    },
  });

  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
  });

  // Strictly lock down embedded <webview> to official Dropout.tv / Vimeo OTT player URLs
  win.webContents.on('will-attach-webview', (event, webPreferences, params) => {
    if (!params.src || !isAllowedPlayerEmbedUrl(params.src)) {
      event.preventDefault();
      return;
    }
    delete webPreferences.preload;
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.partition = DROPOUT_PARTITION;
  });

  // Allow F11 / Alt+Enter to toggle fullscreen cleanly on desktop
  win.webContents.on('before-input-event', (event, input) => {
    if (
      input.type === 'keyDown' &&
      (input.key === 'F11' || (input.key === 'Enter' && input.alt))
    ) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    }
  });

  // Open external links in host browser instead of navigating inside the TV shell
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || url.startsWith('http://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(appPath, 'dist', 'index.html'));
  }

  win.on('closed', () => {
    player.detach();
    mainWindow = null;
  });

  return win;
}

function registerIpcHandlers(): void {
  // Shell metadata & lifecycle
  ipcMain.on('shell:platform-sync', (event) => {
    event.returnValue = {
      platform: detectPlatform(),
      version: app.getVersion(),
    };
  });

  const handleQuit = () => {
    app.quit();
  };
  const handleReload = (event: Electron.IpcMainEvent) => {
    const { sessionManager: sm, catalogService: cs } = ensureServices();
    sm.invalidate();
    cs.clearCaches();
    event.sender.reloadIgnoringCache();
  };
  const handleToggleFullscreen = () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  };

  ipcMain.on('shell:quit', handleQuit);
  ipcMain.on('shell:reload', handleReload);
  ipcMain.handle('shell:toggle-fullscreen', handleToggleFullscreen);

  ipcMain.on('dropout:app:quit', handleQuit);
  ipcMain.on('dropout:app:reload', handleReload);
  ipcMain.handle('dropout:app:toggleFullscreen', handleToggleFullscreen);

  // Official Dropout.tv Auth
  ipcMain.handle('dropout:auth:getSession', () =>
    ensureServices().authManager.getSession(false)
  );
  ipcMain.handle('dropout:auth:openSignInFlow', (_event, email?: string) =>
    ensureServices().authManager.openSignInFlow(email)
  );
  ipcMain.handle('dropout:auth:signOut', () =>
    ensureServices().authManager.signOut()
  );

  // Official Dropout.tv Live Catalog
  ipcMain.handle('dropout:catalog:featured', () =>
    ensureServices().catalogService.getFeaturedSeries()
  );
  ipcMain.handle('dropout:catalog:shelves', () =>
    ensureServices().catalogService.getHomeShelves()
  );
  ipcMain.handle('dropout:catalog:allSeries', () =>
    ensureServices().catalogService.getAllSeries()
  );
  ipcMain.handle('dropout:catalog:seriesBySlug', (_event, slug: string) =>
    ensureServices().catalogService.getSeriesBySlug(slug)
  );
  ipcMain.handle('dropout:catalog:continueWatching', () =>
    ensureServices().catalogService.getContinueWatching()
  );
  ipcMain.handle('dropout:catalog:myList', () =>
    ensureServices().catalogService.getMyListSlugs()
  );
  ipcMain.handle('dropout:catalog:toggleMyList', (_event, slug: string) =>
    ensureServices().catalogService.toggleMyList(slug)
  );
  ipcMain.handle('dropout:catalog:search', (_event, query: string) =>
    ensureServices().catalogService.search(query)
  );

  // Official Vimeo OTT Player & Watch Progress
  ipcMain.handle('dropout:player:getSource', async (_event, episodeId: string) => {
    if (widevineReadyPromise) {
      await Promise.race([
        widevineReadyPromise,
        new Promise<void>((resolve) => setTimeout(resolve, 15_000)),
      ]);
    }
    return ensureServices().catalogService.getPlaybackSource(episodeId);
  });
  ipcMain.handle(
    'dropout:player:saveProgress',
    (_event, episodeId: string, watchedSeconds: number) =>
      ensureServices().catalogService.saveWatchProgress(
        episodeId,
        watchedSeconds
      )
  );
  ipcMain.handle(
    'dropout:player:command',
    (_event, command: PlayerBridgeCommand) =>
      ensureServices().playerController.sendCommand(command)
  );
  ipcMain.handle('dropout:player:closed', () => {
    ensureServices().playerController.detach();
  });
}

async function initializeWidevineCdm(): Promise<void> {
  const ecsComponents = (
    electron as unknown as {
      components?: {
        whenReady(): Promise<unknown>;
        status?(): Record<string, { status?: string; version?: string | null }>;
      };
    }
  ).components;

  if (ecsComponents && typeof ecsComponents.whenReady === 'function') {
    const startMs = Date.now();
    widevineReadyPromise = ecsComponents.whenReady().then(
      () => {
        const status = ecsComponents.status?.();
        console.log(
          `[dropout-big-picture] Widevine CDM ready in ${Date.now() - startMs}ms:`,
          JSON.stringify(status ?? {})
        );
      },
      (error) => {
        console.warn('[dropout-big-picture] Widevine CDM init warning:', error);
      }
    );

    // Wait for Widevine CDM installation/registration before creating BrowserWindow
    // (instant on subsequent launches; ~15s one-time download on first launch).
    // Cap at 60s so completely offline launches can still open the window.
    await Promise.race([
      widevineReadyPromise,
      new Promise<void>((resolve) => setTimeout(resolve, 60_000)),
    ]);
  }
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.on('web-contents-created', (_event, contents) => {
    if (contents.getType() === 'webview') {
      contents.setWindowOpenHandler(() => ({ action: 'deny' }));
      ensureServices().playerController.attachWebContents(contents);
    }
  });

  app.whenReady().then(async () => {
    await initializeWidevineCdm();
    ensureServices();
    registerIpcHandlers();
    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
