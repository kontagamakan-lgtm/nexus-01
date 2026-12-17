type NexusBridge = NonNullable<Window['nexus']>;

export function installFakeNexus(bridge: Partial<NexusBridge>): void {
  Object.defineProperty(window, 'nexus', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: bridge as NexusBridge,
  });
}

export function removeFakeNexus(): void {
  delete window.nexus;
}
