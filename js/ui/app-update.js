/* Phase 13C.2: getting the newest copy of the app on purpose.

   The app is stored on the device by the service worker (sw.js), which keeps serving the copy it has
   until a new one is installed. So a plain reload can open the same old copy again. "Update now"
   asks the browser to check for a new version first, lets it take over, then reloads.
   If no newer version can be found (no connection, or it hasn't been published yet), it reloads
   anyway, and the update screen then says so instead of pretending it worked. */
const TRIED = "mb-update-tried";

/** True when "Update now" was tapped in this tab in the last 10 minutes (so the screen can say it found nothing new). */
export function updateTriedRecently(now = Date.now()) {
  try { const t = Number(sessionStorage.getItem(TRIED)); return t > 0 && now - t < 10 * 60 * 1000; } catch (_) { return false; }
}

const within = (promise, ms) => Promise.race([promise, new Promise(resolve => setTimeout(resolve, ms))]);

export async function updateApp({ reload = () => location.reload() } = {}) {
  try { sessionStorage.setItem(TRIED, String(Date.now())); } catch (_) {}
  const sw = "serviceWorker" in navigator ? navigator.serviceWorker : null;
  try {
    const reg = sw && await within(sw.getRegistration(), 5000);
    if (reg) {
      await within(reg.update().catch(() => {}), 10000);
      const worker = reg.waiting || reg.installing;
      if (worker && sw.controller) {
        await within(new Promise(resolve => {
          sw.addEventListener("controllerchange", resolve, { once: true });
          const take = () => worker.postMessage({ type: "SKIP_WAITING" });
          if (worker.state === "installed") take();
          worker.addEventListener("statechange", () => {
            if (worker.state === "installed") take();
            if (worker.state === "redundant") resolve();
          });
        }), 15000);
      }
    }
  } catch (_) { /* reload anyway */ }
  reload();
}
