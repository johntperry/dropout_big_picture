import { app, BrowserWindow, ipcMain, shell } from 'electron';
import { join } from 'node:path';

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

function createMainWindow(): BrowserWindow {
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
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  win.setMenuBarVisibility(false);

  win.once('ready-to-show', () => {
    win.show();
    win.focus();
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
    void win.loadFile(join(__dirname, '..', 'dist', 'index.html'));
  }

  win.on('closed', () => {
    mainWindow = null;
  });

  return win;
}

ipcMain.on('shell:quit', () => {
  app.quit();
});

ipcMain.on('shell:reload', (event) => {
  event.sender.reloadIgnoringCache();
});

ipcMain.handle('shell:toggle-fullscreen', () => {
  if (!mainWindow) return false;
  const next = !mainWindow.isFullScreen();
  mainWindow.setFullScreen(next);
  return next;
});

ipcMain.on('shell:platform-sync', (event) => {
  event.returnValue = {
    platform: detectPlatform(),
    version: app.getVersion(),
  };
});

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

  app.whenReady().then(() => {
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
