// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Application Entry Point
// ============================================================================

import './styles/main.css';
import { GameEngine } from './game/GameEngine';
import { UIController } from './ui/UIController';

function bootstrap(): void {
  const canvasContainer = document.getElementById('canvas-container');
  const uiRoot = document.getElementById('ui-root');

  if (!canvasContainer || !uiRoot) {
    throw new Error('Missing #canvas-container or #ui-root mount nodes.');
  }

  const engine = new GameEngine(canvasContainer);
  const ui = new UIController(uiRoot, engine);

  window.addEventListener('beforeunload', () => {
    ui.dispose();
    engine.dispose();
  });
}

bootstrap();
