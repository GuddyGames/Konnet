// Play with sound. Browsers may refuse before the first tap: then play muted
// and turn the sound on at the next touch.
export default function playWithSound(video) {
  if (!video) return;
  video.muted = false;
  video.play().catch(() => {
    video.muted = true;
    video.play().catch(() => {});
    document.addEventListener('pointerup', () => { video.muted = false; }, { once: true });
  });
}
