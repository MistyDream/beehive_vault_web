import type { Window } from 'happy-dom';
import { onTestFinished } from 'vitest';

export const screens = [
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 720, height: 450 },
  { width: 1440, height: 900 },
];

export function resizeViewport(width: number, height: number) {
  const { happyDOM } = window as unknown as Window;
  const initial = { width: window.innerWidth, height: window.innerHeight };
  onTestFinished(() => happyDOM.setViewport(initial));
  happyDOM.setViewport({ width, height });
  return (width: number, height: number) =>
    happyDOM.setViewport({ width, height });
}
