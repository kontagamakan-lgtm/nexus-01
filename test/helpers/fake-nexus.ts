type NexusBridge = NonNullable<Window['nexus']>;
type DeepPartial<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly unknown[]
    ? T
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;

export function installFakeNexus(bridge: DeepPartial<NexusBridge>): void {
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
