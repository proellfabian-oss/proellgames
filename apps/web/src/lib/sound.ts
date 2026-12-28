import type { SoundName } from '@spiele/game-sdk';
import { soundOn, soundVolume } from './prefs.ts';

/** Töne: [Frequenz, Beginn, Dauer] in Hz und Sekunden. Hier anpassen. */
/** Bei voller Lautstärke */
const LOUDEST = 0.32;
const sounds: Record<SoundName, { wave: OscillatorType; notes: [number, number, number][] }> = {
  place: { wave: 'triangle', notes: [[190, 0.28, 0.09], [120, 0.33, 0.08]] },
  step: { wave: 'triangle', notes: [[260, 0, 0.035]] },
  coin: { wave: 'sine', notes: [[880, 0, 0.07], [1175, 0.08, 0.14]] },
  dice: { wave: 'triangle', notes: [[420, 0, 0.04], [310, 0.1, 0.04], [460, 0.22, 0.04], [280, 0.36, 0.05], [350, 0.55, 0.05], [220, 0.78, 0.07]] },
  turn: { wave: 'sine', notes: [[660, 0, 0.12]] },
  win: { wave: 'triangle', notes: [[523, 0.3, 0.16], [659, 0.42, 0.16], [784, 0.54, 0.34]] },
  lose: { wave: 'triangle', notes: [[392, 0.3, 0.2], [311, 0.48, 0.34]] },
  draw: { wave: 'sine', notes: [[440, 0.3, 0.16], [440, 0.5, 0.2]] },
  error: { wave: 'sine', notes: [[200, 0, 0.12]] },
};

let audio: AudioContext | null = null;

/** Browser erlauben Ton erst nach einer Berührung. */
export function unlockSound() {
  const wake = () => {
    audio ??= new AudioContext();
    if (audio.state !== 'running') void audio.resume();
  };
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, wake, { passive: true });
}

export function playSound(name: SoundName) {
  if (!soundOn() || audio?.state !== 'running') return;
  for (const [freq, delay, length] of sounds[name].notes) {
    const start = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = sounds[name].wave;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime((LOUDEST * soundVolume()) / 100, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    osc.connect(gain).connect(audio.destination);
    osc.start(start);
    osc.stop(start + length);
  }
}
