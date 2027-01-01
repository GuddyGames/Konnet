// Only one video plays at a time. Live call streams (srcObject) are left alone.
document.addEventListener('play', event => {
  if (event.target.tagName !== 'VIDEO' || event.target.srcObject) return;
  document.querySelectorAll('video').forEach(other => {
    if (other !== event.target && !other.srcObject) other.pause();
  });
}, true);

// Play with sound. If the browser blocks that, play muted until the next touch.
export default function playWithSound(video) {
  if (!video?.isConnected) return;
  video.muted = false;
  video.play().catch(error => {
    // Only a blocked autoplay gets a retry. A play() cut short by pause()
    // must stay paused, or the video restarts after you have left it.
    if (error.name !== 'NotAllowedError' || !video.isConnected) return;
    video.muted = true;
    video.play().catch(() => {});
    document.addEventListener('pointerup', () => { video.muted = false; }, { once: true });
  });
}
