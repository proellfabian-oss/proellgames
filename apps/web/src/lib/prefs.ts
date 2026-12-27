import { type Lang, LANGUAGES, setLang, t } from '@spiele/game-sdk/i18n';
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

export type ThemeChoice = 'auto' | 'light' | 'dark';
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const isLang = (s: string | null | undefined): s is Lang => !!s && s in LANGUAGES;

const savedTheme = read('theme');
let theme: ThemeChoice = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'auto';
let sound = read('sound') !== 'off';
let volume = Math.min(100, Math.max(10, Number(read('volume')) || 50));
const savedLang = read('lang');
/** Ohne eigene Wahl gilt die Sprache des Geräts, bei unbekannten Sprachen Englisch. */
let lang: Lang = isLang(savedLang) ? savedLang : (navigator.languages.map((l) => l.slice(0, 2).toLowerCase()).find(isLang) ?? 'en');

export function applyLang() {
  setLang(lang);
  document.documentElement.lang = lang;
  document.title = t('Spielabend');
}
export function chooseLang(next: Lang) {
  lang = next;
  applyLang();
  write('lang', lang);
}

export function applyTheme() {
  document.documentElement.dataset.theme = theme === 'auto' ? (systemDark.matches ? 'dark' : 'light') : theme;
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
}
systemDark.addEventListener('change', applyTheme);
export function chooseTheme(next: ThemeChoice) {
  theme = next;
  applyTheme();
  write('theme', theme);
}
export function setSound(on: boolean) {
  sound = on;
  write('sound', on ? 'on' : 'off');
}
/** Lautstärke von 10 bis 100 */
export function setVolume(next: number) {
  volume = next;
  write('volume', String(next));
}
export const soundOn = () => sound;
export const soundVolume = () => volume;
export const useLang = () => useSyncExternalStore(subscribe, () => lang);
export const useThemeChoice = () => useSyncExternalStore(subscribe, () => theme);
export const useVolume = () => useSyncExternalStore(subscribe, () => volume);
export const useSoundOn = () => useSyncExternalStore(subscribe, () => sound);
