import { contextBridge, ipcRenderer } from 'electron';
import type {
  DropoutElectronBridge,
  DropoutShellBridge,
  LivePlayerState,
  PlayerBridgeCommand,
} from '../src/adapters/bridge-types';
import type {
  AuthSession,
  Episode,
  PlaybackSource,
  SearchResults,
  Series,
  Shelf,
} from '../src/types/catalog';

const meta = ipcRenderer.sendSync('shell:platform-sync') as {
  platform: 'steamos' | 'linux' | 'windows' | 'macos';
  version: string;
};

const platform = meta?.platform ?? 'linux';
const version = meta?.version ?? '0.1.0';

const shellBridge: DropoutShellBridge = {
  platform,
  version,
  reload(): void {
    ipcRenderer.send('dropout:app:reload');
  },
  quit(): void {
    ipcRenderer.send('dropout:app:quit');
  },
  toggleFullscreen(): Promise<boolean> {
    return ipcRenderer.invoke('dropout:app:toggleFullscreen') as Promise<boolean>;
  },
};

const dropoutBridge: DropoutElectronBridge = {
  platform,
  version,

  auth: {
    getSession: () =>
      ipcRenderer.invoke('dropout:auth:getSession') as Promise<AuthSession>,
    openSignInFlow: (email?: string) =>
      ipcRenderer.invoke(
        'dropout:auth:openSignInFlow',
        email
      ) as Promise<AuthSession>,
    signOut: () =>
      ipcRenderer.invoke('dropout:auth:signOut') as Promise<AuthSession>,
  },

  catalog: {
    getFeaturedSeries: () =>
      ipcRenderer.invoke('dropout:catalog:featured') as Promise<Series>,
    getHomeShelves: () =>
      ipcRenderer.invoke('dropout:catalog:shelves') as Promise<Shelf[]>,
    getAllSeries: () =>
      ipcRenderer.invoke('dropout:catalog:allSeries') as Promise<Series[]>,
    getSeriesBySlug: (slug: string) =>
      ipcRenderer.invoke(
        'dropout:catalog:seriesBySlug',
        slug
      ) as Promise<Series | null>,
    getContinueWatching: () =>
      ipcRenderer.invoke(
        'dropout:catalog:continueWatching'
      ) as Promise<Episode[]>,
    getMyListSlugs: () =>
      ipcRenderer.invoke('dropout:catalog:myList') as Promise<string[]>,
    toggleMyList: (seriesSlug: string) =>
      ipcRenderer.invoke(
        'dropout:catalog:toggleMyList',
        seriesSlug
      ) as Promise<string[]>,
    search: (query: string) =>
      ipcRenderer.invoke('dropout:catalog:search', query) as Promise<SearchResults>,
  },

  player: {
    getPlaybackSource: (episodeId: string) =>
      ipcRenderer.invoke(
        'dropout:player:getSource',
        episodeId
      ) as Promise<PlaybackSource | null>,
    saveWatchProgress: (episodeId: string, watchedSeconds: number) =>
      ipcRenderer.invoke(
        'dropout:player:saveProgress',
        episodeId,
        watchedSeconds
      ) as Promise<void>,
    sendCommand: (command: PlayerBridgeCommand) =>
      ipcRenderer.invoke('dropout:player:command', command) as Promise<void>,
    onStateChange: (listener: (state: LivePlayerState) => void) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        state: LivePlayerState
      ) => {
        listener(state);
      };
      ipcRenderer.on('dropout:player:state', handler);
      return () => {
        ipcRenderer.removeListener('dropout:player:state', handler);
      };
    },
    notifyClosed: () =>
      ipcRenderer.invoke('dropout:player:closed') as Promise<void>,
  },

  app: {
    reload: () => ipcRenderer.send('dropout:app:reload'),
    quit: () => ipcRenderer.send('dropout:app:quit'),
    toggleFullscreen: () =>
      ipcRenderer.invoke('dropout:app:toggleFullscreen') as Promise<boolean>,
  },
};

contextBridge.exposeInMainWorld('dropoutShell', shellBridge);
contextBridge.exposeInMainWorld('dropoutBridge', dropoutBridge);
