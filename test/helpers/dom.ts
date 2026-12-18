import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Mounted {
  root: Root;
  container: HTMLDivElement;
}

const mounted: Mounted[] = [];

export function mount(element: ReactElement): Mounted {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  const entry = { root, container };
  mounted.push(entry);
  return entry;
}

export function unmount(entry: Mounted): void {
  const index = mounted.indexOf(entry);
  if (index >= 0) mounted.splice(index, 1);
  act(() => {
    entry.root.unmount();
  });
  entry.container.remove();
}

export function cleanupMounted(): void {
  for (const entry of mounted.splice(0)) {
    act(() => {
      entry.root.unmount();
    });
    entry.container.remove();
  }
}

export async function flush(): Promise<void> {
  await act(async () => {
    for (let index = 0; index < 5; index += 1) {
      await Promise.resolve();
    }
  });
}

export async function mountAsync(element: ReactElement): Promise<Mounted> {
  const entry = mount(element);
  await flush();
  return entry;
}

export async function advanceTimers(ms = 0): Promise<void> {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    for (let index = 0; index < 5; index += 1) {
      await Promise.resolve();
    }
  });
}

export async function actAndFlush(callback: () => void): Promise<void> {
  await act(async () => {
    callback();
    for (let index = 0; index < 5; index += 1) {
      await Promise.resolve();
    }
  });
}

export function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (reason?: unknown) => void = () => {};
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

export function required<T extends Element>(selector: string, root: ParentNode = document): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`Élément introuvable : ${selector}`);
  return found;
}

export function byText<T extends Element = HTMLElement>(
  selector: string,
  text: string,
  root: ParentNode = document,
): T {
  const found = Array.from(root.querySelectorAll<T>(selector)).find(
    (item) => item.textContent?.trim() === text,
  );
  if (!found) throw new Error(`Élément introuvable (${selector}) : ${text}`);
  return found;
}

export function buttonByText(label: string, root: ParentNode = document): HTMLButtonElement {
  return byText<HTMLButtonElement>('button', label, root);
}

export function checkboxByLabel(text: string, root: ParentNode = document): HTMLInputElement {
  const label = Array.from(root.querySelectorAll('label')).find((item) =>
    item.textContent?.includes(text),
  );
  const input = label?.querySelector<HTMLInputElement>('input[type="checkbox"]');
  if (!input) throw new Error(`Case à cocher introuvable : ${text}`);
  return input;
}

export function click(element: Element): void {
  act(() => {
    (element as HTMLElement).click();
  });
}

export function setInputValue(element: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const prototype =
    element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

export function selectValue(element: HTMLSelectElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set;
  act(() => {
    setter?.call(element, value);
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

export function pressKey(
  element: Element,
  key: string,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  act(() => {
    element.dispatchEvent(event);
  });
  return event;
}
