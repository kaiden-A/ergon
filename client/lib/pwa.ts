"use client";

import { useSyncExternalStore } from "react";

export interface PwaState {
  /** The browser fired `beforeinstallprompt` and is waiting for our install button. */
  canInstall: boolean;
  /** The app was installed during this session. */
  installed: boolean;
  /** Running from the home screen / installed window. */
  standalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  serviceWorkerReady: boolean;
  /** The app shell is cached and the app can open without a connection. */
  offlineReady: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const INITIAL_STATE: PwaState = {
  canInstall: false,
  installed: false,
  standalone: false,
  isIOS: false,
  isAndroid: false,
  serviceWorkerReady: false,
  offlineReady: false,
};

let state: PwaState = INITIAL_STATE;
let started = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function setState(patch: Partial<PwaState>) {
  const next = { ...state, ...patch };
  const changed = (Object.keys(patch) as (keyof PwaState)[]).some(
    (key) => state[key] !== next[key],
  );
  if (!changed) return;
  state = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return INITIAL_STATE;
}

function detectStandalone() {
  if (typeof window === "undefined") return false;
  const modes = ["(display-mode: standalone)", "(display-mode: minimal-ui)", "(display-mode: fullscreen)"];
  const viaMedia = modes.some((query) => window.matchMedia(query).matches);
  const viaIOS = Boolean(
    (window.navigator as Navigator & { standalone?: boolean }).standalone,
  );
  return viaMedia || viaIOS;
}

function pingServiceWorker(worker: ServiceWorker): Promise<boolean | null> {
  return new Promise((resolve) => {
    try {
      const channel = new MessageChannel();
      const timer = window.setTimeout(() => resolve(null), 2500);
      channel.port1.onmessage = (event) => {
        window.clearTimeout(timer);
        const data = event.data as { type?: string; offlineReady?: boolean } | null;
        if (data?.type === "ERGON_PWA_PONG") resolve(Boolean(data.offlineReady));
        else resolve(null);
      };
      worker.postMessage({ type: "ERGON_PWA_PING" }, [channel.port2]);
    } catch {
      resolve(null);
    }
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });

    navigator.serviceWorker.addEventListener("message", (event) => {
      const data = event.data as { type?: string; offlineReady?: boolean } | null;
      if (data?.type === "ERGON_OFFLINE_READY") {
        setState({ offlineReady: Boolean(data.offlineReady) });
      }
    });

    const ready = await navigator.serviceWorker.ready;
    setState({ serviceWorkerReady: true });

    const active = ready.active ?? navigator.serviceWorker.controller;
    if (active) {
      const offlineReady = await pingServiceWorker(active);
      if (offlineReady !== null) setState({ offlineReady });
    }
  } catch (error) {
    console.warn("ERGON could not register its offline service worker.", error);
  }
}

/** Starts install-prompt tracking and service-worker registration. Safe to call repeatedly. */
export function initPwa() {
  if (started || typeof window === "undefined") return;
  started = true;

  const ua = window.navigator.userAgent;
  const isIOS =
    /iphone|ipad|ipod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(ua);

  setState({ standalone: detectStandalone(), isIOS, isAndroid });

  const standaloneQueries = [
    "(display-mode: standalone)",
    "(display-mode: minimal-ui)",
    "(display-mode: fullscreen)",
  ];
  for (const query of standaloneQueries) {
    try {
      window.matchMedia(query).addEventListener("change", () => {
        setState({ standalone: detectStandalone() });
      });
    } catch {
      // Older Safari uses addListener; the initial check still covers it.
    }
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    setState({ canInstall: true });
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    setState({ canInstall: false, installed: true, standalone: true });
  });

  void registerServiceWorker();
}

export async function promptInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const event = deferredPrompt;
  if (!event) return "unavailable";
  deferredPrompt = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    setState({ canInstall: false });
    if (choice.outcome === "accepted") {
      setState({ installed: true });
      return "accepted";
    }
    return "dismissed";
  } catch {
    setState({ canInstall: false });
    return "unavailable";
  }
}

export function usePwa() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
