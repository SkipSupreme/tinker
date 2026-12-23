/**
 * The sounds in DESIGN.md's table. Each one answers something the learner did,
 * so nothing plays on load, and one that can't be loaded is silent. The files
 * are CC0 recordings from freesound.
 */
import { readStored, store } from './storage';
import { LS_KEY } from './storage-keys';

const SOUNDS = {
  tick: { src: '/humordome-soft-ui-pop-light-minimal-click-451232.mp3', volume: 0.45 },
  ding: { src: '/freesound_community-ui_correct_button2-103167.mp3', volume: 0.55 },
  chime: { src: '/freesound_community-melancholy-ui-chime-47804.mp3', volume: 0.6 },
  anthem: { src: '/freesound_community-success-1-6297.mp3', volume: 0.6 },
  jump: { src: '/freesound_community-cartoon-jump-6462.mp3', volume: 0.5 },
};
export type SoundName = keyof typeof SOUNDS;

let muted: boolean | null = null;
/** Off by default for people who ask for reduced motion, until they turn it on. */
export function isMuted(): boolean {
  const chosen = readStored(LS_KEY.soundMuted);
  return (muted ??= chosen === null ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : chosen === '1');
}

export function toggleMuted(): boolean {
  muted = !isMuted();
  store(LS_KEY.soundMuted, muted ? '1' : '0');
  return muted;
}

const loaded = new Map<SoundName, HTMLAudioElement>();

export function play(name: SoundName): void {
  if (isMuted()) return;
  let audio = loaded.get(name);
  if (!audio) {
    audio = Object.assign(new Audio(SOUNDS[name].src), { volume: SOUNDS[name].volume });
    loaded.set(name, audio);
  }
  // From the start, so quick taps each get a sound.
  audio.currentTime = 0;
  // Browsers refuse until the first tap or key on the page.
  audio.play().catch(() => {});
}
