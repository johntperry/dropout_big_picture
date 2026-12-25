import type { DropoutProvider } from './types';
import { ElectronBridgeProvider } from './electronProvider';
import {
  MockDropoutProvider,
  formatDuration,
  formatRemaining,
  type MockProviderOptions,
  type StorageLike,
} from './mockProvider';

export {
  ElectronBridgeProvider,
  MockDropoutProvider,
  formatDuration,
  formatRemaining,
  type MockProviderOptions,
  type StorageLike,
};

export type { DropoutProvider } from './types';
export type { DropoutElectronBridge } from './bridge-types';

export function createDropoutProvider(): DropoutProvider {
  if (typeof window !== 'undefined' && window.dropoutBridge) {
    return new ElectronBridgeProvider(window.dropoutBridge);
  }
  return new MockDropoutProvider();
}
