import { existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const bunBin = process.execPath;
const electronBin = join(root, 'node_modules', 'electron', 'dist', 'electron');
const devUrl = 'http://127.0.0.1:5173';

if (!existsSync(electronBin)) {
  console.error(
    `[dev:electron] Electron binary not found at ${electronBin}.\nRun: bun node_modules/electron/install.js`
  );
  process.exit(1);
}

// 1. Build Electron main & preload bundles
const buildProc = Bun.spawnSync([bunBin, 'run', 'build:electron'], {
  cwd: root,
  stdio: ['inherit', 'inherit', 'inherit'],
});
if (buildProc.exitCode !== 0) {
  process.exit(buildProc.exitCode ?? 1);
}

// 2. Start Vite dev server
const viteProc = Bun.spawn([bunBin, '--bun', 'run', 'dev'], {
  cwd: root,
  stdio: ['inherit', 'inherit', 'inherit'],
});

const cleanup = () => {
  try {
    viteProc.kill();
  } catch {
    // Ignore
  }
};

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});
process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

// 3. Wait for Vite to respond
async function waitForDevServer(url: string, timeoutMs = 20_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry until listening
    }
    await Bun.sleep(250);
  }
  throw new Error(`Timed out waiting for Vite dev server at ${url}`);
}

try {
  await waitForDevServer(devUrl);
} catch (err) {
  console.error('[dev:electron]', err);
  cleanup();
  process.exit(1);
}

// 4. Launch local castLabs ECS Electron pointed at Vite dev server
const electronProc = Bun.spawn([electronBin, '.'], {
  cwd: root,
  env: {
    ...process.env,
    ELECTRON_START_URL: devUrl,
  },
  stdio: ['inherit', 'inherit', 'inherit'],
});

const exitCode = await electronProc.exited;
cleanup();
process.exit(exitCode);
