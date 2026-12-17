// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Application Entry Point (Frame-Sliced Async Boot + Non-Blocking CSS Sync)
// ============================================================================

import './styles/main.css';
import { GameEngine } from './game/GameEngine';
import { UIController } from './ui/UIController';

/** Ensure non-blocking main stylesheet has switched to media="all" before revealing UI */
function waitForStylesheetsReady(timeoutMs = 2500): Promise<void> {
  const pending = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')).filter(
    (link) => link.media === 'print' && link.dataset.ready !== '1'
  );
  if (pending.length === 0) return Promise.resolve();

  return new Promise((resolve) => {
    let remaining = pending.length;
    const done = () => {
      for (const l of pending) {
        if (l.media === 'print') l.media = 'all';
      }
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    for (const link of pending) {
      const onDone = () => {
        link.media = 'all';
        link.dataset.ready = '1';
        if (--remaining <= 0) {
          window.clearTimeout(timer);
          done();
        }
      };
      link.addEventListener('load', onDone, { once: true });
      link.addEventListener('error', onDone, { once: true });
    }
  });
}

async function bootstrap(): Promise<void> {
  const splash = window.__BOOT_SPLASH__;
  splash?.setProgress(34, '核心模块加载完成，正在启动引擎...');

  const canvasContainer = document.getElementById('canvas-container');
  const uiRoot = document.getElementById('ui-root');

  if (!canvasContainer || !uiRoot) {
    throw new Error('Missing #canvas-container or #ui-root mount nodes.');
  }

  const [engine] = await Promise.all([
    GameEngine.createAsync(canvasContainer, (pct, label) => {
      splash?.setProgress(pct, label);
    }),
    waitForStylesheetsReady(),
  ]);

  const ui = new UIController(uiRoot, engine);

  // Wait one paint frame so both the Title UI and first 3D frame are composited behind the splash
  window.requestAnimationFrame(() => {
    splash?.dismiss();
  });

  window.addEventListener('beforeunload', () => {
    ui.dispose();
    engine.dispose();
  });
}

bootstrap().catch((err) => {
  console.error('Bootstrap failed:', err);
  window.__BOOT_SPLASH__?.setProgress(100, '启动遇到异常，请刷新重试');
});
