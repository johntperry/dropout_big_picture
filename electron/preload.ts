import { contextBridge, ipcRenderer } from 'electron';

const meta = ipcRenderer.sendSync('shell:platform-sync') as {
  platform: 'steamos' | 'linux' | 'windows' | 'macos';
  version: string;
};

contextBridge.exposeInMainWorld('dropoutShell', {
  platform: meta?.platform ?? 'linux',
  version: meta?.version ?? '0.1.0',
  reload(): void {
    ipcRenderer.send('shell:reload');
  },
  quit(): void {
    ipcRenderer.send('shell:quit');
  },
  toggleFullscreen(): Promise<boolean> {
    return ipcRenderer.invoke('shell:toggle-fullscreen') as Promise<boolean>;
  },
});
