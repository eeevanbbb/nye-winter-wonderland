// Keep this device's screen from dimming or locking while the page is open (the projector display, or a phone
// or iPad used as the scan station). Browsers drop the lock when the tab is hidden, so take it again on return;
// some (Safari) only grant it after a tap, so try again on the first touch or click too.
let lock = null;
async function take() {
  if (!('wakeLock' in navigator) || document.visibilityState !== 'visible' || lock) return;
  try {
    lock = await navigator.wakeLock.request('screen');
    lock.addEventListener('release', () => { lock = null; });
  } catch { /* not allowed yet (no tap, or low battery); we'll retry */ }
}
export function keepAwake() {
  take();
  document.addEventListener('visibilitychange', take);
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, take);
}
