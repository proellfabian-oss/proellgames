import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // z. B. privater Modus
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Einstellung gilt dann nur für diesen Besuch */
  }
  listeners.forEach((fn) => fn());
}

let theme = read('theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
let sound = read('sound') !== 'off';

export function applyTheme() {
  document.documentElement.dataset.theme = theme;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
}
export function toggleTheme() {
  theme = theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  write('theme', theme);
}
export function toggleSound() {
  sound = !sound;
  write('sound', sound ? 'on' : 'off');
}
export const soundOn = () => sound;
export const useTheme = () => useSyncExternalStore(subscribe, () => theme);
export const useSoundOn = () => useSyncExternalStore(subscribe, () => sound);
