import { useCallback, useEffect, useRef, useState } from "react";

const CHECK_EVERY = 20 * 60 * 1000;

/** Registers the service worker. Returns a reload function while a newer build is waiting, otherwise null. */
export function useAppUpdate() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const reloading = useRef(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {return;}
    const stop = new AbortController();
    const { signal } = stop;
    let timer = 0;

    function offer(worker: ServiceWorker) {
      const reply = new MessageChannel();
      reply.port1.onmessage = (event: MessageEvent<string[]>) => {
        reply.port1.close();
        if (signal.aborted) {return;}
        // Pages load network-first, so a fresh open can already run the new build. Then there is nothing to reload.
        const running = event.data.every((path) => document.querySelector(`[src="${path}"], [href="${path}"]`));
        if (running) {worker.postMessage({ type: "SKIP_WAITING" });}
        else {setWaiting(worker);}
      };
      worker.postMessage({ type: "GET_SHELL" }, [reply.port2]);
    }

    async function start() {
      const reg = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" });
      if (signal.aborted) {return;}

      function follow(worker: ServiceWorker | null) {
        worker?.addEventListener("statechange", () => {
          // With no active worker this is the first install, not an update.
          if (worker.state === "installed" && reg.active) {offer(worker);}
        }, { signal });
      }
      // Offline checks fail. The next one tries again.
      const check = () => void reg.update().catch(() => {});

      if (reg.waiting && reg.active) {offer(reg.waiting);}
      follow(reg.installing);
      reg.addEventListener("updatefound", () => follow(reg.installing), { signal });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {check();}
      }, { signal });
      timer = window.setInterval(check, CHECK_EVERY);
      check();
    }

    start().catch((error) => console.warn("Service worker did not start", error));
    return () => {
      stop.abort();
      window.clearInterval(timer);
    };
  }, []);

  const reload = useCallback(() => {
    if (!waiting || reloading.current) {return;}
    reloading.current = true;
    // Another tab may have activated or replaced this worker already.
    if (waiting.state !== "installed") {
      window.location.reload();
      return;
    }
    // Listened for only after the tap, so a first install or another tab never reloads a half-typed entry.
    navigator.serviceWorker.addEventListener("controllerchange", () => window.location.reload(), { once: true });
    waiting.postMessage({ type: "SKIP_WAITING" });
  }, [waiting]);

  return waiting ? reload : null;
}
