// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Application Entry Point (Frame-Sliced Async Boot + Instant Brand Splash)
// ============================================================================

import './styles/main.css';
import { GameEngine } from './game/GameEngine';
import { UIController } from './ui/UIController';

async function bootstrap(): Promise<void> {
  const splash = window.__BOOT_SPLASH__;
  splash?.setProgress(34, '核心模块加载完成，正在启动引擎...');

  const canvasContainer = document.getElementById('canvas-container');
  const uiRoot = document.getElementById('ui-root');

  if (!canvasContainer || !uiRoot) {
    throw new Error('Missing #canvas-container or #ui-root mount nodes.');
  }

  const engine = await GameEngine.createAsync(canvasContainer, (pct, label) => {
    splash?.setProgress(pct, label);
  });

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
