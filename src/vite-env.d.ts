/// <reference types="vite/client" />

interface BootSplashBridge {
  setProgress(pct: number, label?: string): void;
  dismiss(): void;
}

declare global {
  interface Window {
    __BOOT_SPLASH__?: BootSplashBridge;
  }
}

export {};
