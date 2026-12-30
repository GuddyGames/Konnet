import { useEffect } from 'react';

/* Simple generated ring tones, so no audio files are needed. */
export default function useRingTone(kind) {
  useEffect(() => {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!kind || !AudioContext) return;
    const context = new AudioContext();

    const beep = (frequency, delay, length) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.value = 0.08;
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(context.currentTime + delay);
      oscillator.stop(context.currentTime + delay + length);
    };
    const ring = () => {
      context.resume().catch(() => {});
      if (kind === 'incoming') {
        beep(660, 0, 0.25);
        beep(880, 0.3, 0.4);
        navigator.vibrate?.([400, 200, 400]);
      } else {
        beep(425, 0, 1);
      }
    };

    ring();
    const timer = setInterval(ring, kind === 'incoming' ? 2000 : 3500);
    return () => {
      clearInterval(timer);
      navigator.vibrate?.(0);
      context.close().catch(() => {});
    };
  }, [kind]);
}
