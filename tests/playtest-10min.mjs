// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Genuine 10-Minute Autonomous Real-Player Headless Playtest & Telemetry Audit
// - ZERO cheats / ZERO debug resource grants / ZERO debug kills
// - Plays via real WASD/Space/Q/E/G/1-6/Escape + real mouse clicks on HUD & 3D canvas
// - Strictly headless Chromium (ZERO visible desktop windows)
// ============================================================================

import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ROOT_DIR = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT_DIR = path.join(ROOT_DIR, 'playtest-artifacts');
const PORT = 4178;
const BASE_URL = `http://127.0.0.1:${PORT}/`;
const TARGET_DURATION_SEC = Number(process.env.PLAYTEST_SECONDS || 600); // Default 10 real minutes

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

function findCachedHeadlessChrome() {
  const cacheDir = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return null;
  const entries = fs.readdirSync(cacheDir).sort().reverse();
  for (const name of entries) {
    if (!name.startsWith('chromium_headless_shell')) continue;
    const base = path.join(cacheDir, name);
    for (const sub of [
      'chrome-headless-shell-mac-arm64/chrome-headless-shell',
      'chrome-headless-shell-mac-x64/chrome-headless-shell',
      'chrome-linux/headless_shell',
    ]) {
      const candidate = path.join(base, sub);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start within ${timeoutMs}ms`);
}

function dist(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

async function runPlaytest() {
  console.log('======================================================================');
  console.log('LAST BEACON: ASHES OF TERRA — 10-MINUTE REAL-PLAYER PLAYTEST');
  console.log('======================================================================');
  console.log(`Target duration: ${TARGET_DURATION_SEC}s (10m 00s) | Mode: 100% Organic (No Cheats)`);

  const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const anomalies = [];
  const screenshots = [];
  const telemetryLog = [];
  const capturedTags = new Set();

  let browser;
  try {
    await waitForServer(BASE_URL);
    console.log(`Vite preview ready at ${BASE_URL}`);

    const launchOpts = {
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist',
        '--no-sandbox',
      ],
    };

    try {
      browser = await chromium.launch(launchOpts);
    } catch {
      const exe = findCachedHeadlessChrome();
      if (!exe) throw new Error('No headless Chromium binary found.');
      console.log(`Using cached headless Chromium: ${exe}`);
      browser = await chromium.launch({ ...launchOpts, executablePath: exe });
    }

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });
    page.on('requestfailed', (req) => {
      failedRequests.push(`${req.url()} (${req.failure()?.errorText ?? 'failed'})`);
    });

    const snap = async () => page.evaluate(() => window.__GAME_DEBUG__.getSnapshot());
    const camInfo = async () => page.evaluate(() => window.__GAME_DEBUG__.getCameraInfo());
    const counts = async () => page.evaluate(() => window.__GAME_DEBUG__.getEntityCounts());
    const heapMb = async () =>
      page.evaluate(() => {
        const perf = performance;
        return perf.memory ? +(perf.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
      });

    const saveShot = async (tag, filename, caption) => {
      if (capturedTags.has(tag)) return false;
      capturedTags.add(tag);
      const outPath = path.join(OUT_DIR, filename);
      await page.screenshot({ path: outPath });
      screenshots.push({ tag, filename, caption, tSec: +((Date.now() - startMs) / 1000).toFixed(1) });
      console.log(`  [SHOT @ ${((Date.now() - startMs) / 1000).toFixed(0)}s] ${filename} — ${caption}`);
      return true;
    };

    // Helper: release all movement keys
    const heldKeys = new Set();
    const setMoveKeys = async (dx, dz) => {
      const desired = new Set();
      if (dx > 0.25) desired.add('KeyD');
      if (dx < -0.25) desired.add('KeyA');
      if (dz > 0.25) desired.add('KeyS');
      if (dz < -0.25) desired.add('KeyW');
      for (const k of [...heldKeys]) {
        if (!desired.has(k)) {
          await page.keyboard.up(k);
          heldKeys.delete(k);
        }
      }
      for (const k of desired) {
        if (!heldKeys.has(k)) {
          await page.keyboard.down(k);
          heldKeys.add(k);
        }
      }
    };
    const releaseAllKeys = async () => {
      for (const k of [...heldKeys]) {
        await page.keyboard.up(k);
        heldKeys.delete(k);
      }
    };

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__GAME_DEBUG__));
    await page.waitForTimeout(1200);

    const startMs = Date.now();
    const endMs = startMs + TARGET_DURATION_SEC * 1000;

    // 1. Capture Title Screen & Settings / Codex / Hangar previews first
    await saveShot('title', '01-title-diorama.png', '标题主界面与实时旋转3D曙光前哨');

    // Open Settings briefly to inspect & capture
    await page.click('[data-testid="btn-settings"]');
    await page.waitForTimeout(450);
    await saveShot('settings', '02-settings-modal.png', '系统设置面板（音量通道与画质预设）');
    // Close settings modal
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    // Ensure drawer closed
    const closeBtn = page.locator('.drawer-close, .modal-close-btn').first();
    if (await closeBtn.isVisible().catch(() => false)) {
      await closeBtn.click().catch(() => {});
      await page.waitForTimeout(250);
    }

    // Start Run #1 on Normal protocol (genuine player click)
    await page.click('[data-testid="difficulty-normal"]');
    await page.waitForTimeout(200);
    await page.click('[data-testid="btn-deploy"]');
    await page.waitForTimeout(1000);

    await saveShot('deploy_day1', '03-day1-outpost-start.png', '第1波白昼开局：曙光前哨安全防区与A.R.I.A.通讯');

    // Organic Player AI State
    let runIndex = 1;
    let maxWaveReached = 1;
    let totalDraftsPicked = 0;
    let totalRerollsUsed = 0;
    let totalTowersBuilt = 0;
    let totalUpgradesDone = 0;
    let totalRelicsSeen = 0;
    let totalLogsSeen = 0;
    let totalBossesFought = 0;
    let totalRunsFinished = 0;
    let totalMetaPurchases = 0;
    let victories = 0;

    let lastTelemetryMs = 0;
    let lastWaveEnemiesRemaining = -1;
    let lastWaveProgressMs = Date.now();
    let lastPlayerPos = { x: 0, z: 9 };
    let stuckMoveCounter = 0;
    let buildCooldownUntil = 0;
    let upgradeCooldownUntil = 0;
    let visitedBiomes = new Set();
    let currentExploreTarget = null;
    let builtRingIdx = 0;

    // Planned organic build locations around Outpost Dawn (relative world coords)
    const towerPlan = [
      { id: 'pulse_turret', x: 0, z: -14 },
      { id: 'pulse_turret', x: -10, z: -10 },
      { id: 'cryo_pylon', x: 8, z: -10 },
      { id: 'alloy_wall', x: 0, z: -18 },
      { id: 'solar_collector', x: -12, z: 6 },
      { id: 'plasma_mortar', x: 10, z: 4 },
      { id: 'arc_tesla', x: 12, z: -8 },
      { id: 'pulse_turret', x: 14, z: 0 },
      { id: 'cryo_pylon', x: -14, z: -2 },
      { id: 'arc_tesla', x: -8, z: 12 },
      { id: 'plasma_mortar', x: 8, z: 12 },
      { id: 'solar_collector', x: 14, z: 10 },
      { id: 'alloy_wall', x: 16, z: 0 },
      { id: 'alloy_wall', x: -16, z: 0 },
      { id: 'pulse_turret', x: 0, z: 14 },
      { id: 'arc_tesla', x: 0, z: -10 },
    ];

    // Exact read-only camera projection (no cheat — same coordinates a human sees on screen)
    const projectWorldToScreen = async (wx, wz) => {
      return page.evaluate(({ x, z }) => {
        if (window.__GAME_DEBUG__?.projectToScreen) {
          return window.__GAME_DEBUG__.projectToScreen(x, 0.5, z);
        }
        return { sx: 720, sy: 450, visible: true };
      }, { x: wx, z: wz });
    };

    const tryBuildTowerOrganically = async (s) => {
      if (Date.now() < buildCooldownUntil) return false;
      const costs = {
        pulse_turret: [50, 0],
        plasma_mortar: [85, 15],
        cryo_pylon: [65, 10],
        arc_tesla: [90, 20],
        alloy_wall: [25, 0],
        solar_collector: [70, 0],
      };

      // Pick next affordable plan slot that doesn't already have a tower nearby
      const towers = s.blips.filter((b) => b.kind === 'tower');
      let chosen = null;
      for (let i = 0; i < towerPlan.length; i++) {
        const slot = towerPlan[(builtRingIdx + i) % towerPlan.length];
        const occupied = towers.some((t) => dist(t.x, t.z, slot.x, slot.z) < 2.8);
        if (occupied) continue;
        const [sc, cr] = costs[slot.id];
        if (s.scrap >= sc && s.crystal >= cr) {
          chosen = slot;
          builtRingIdx = (builtRingIdx + i + 1) % towerPlan.length;
          break;
        }
      }
      if (!chosen) return false;

      // Walk Echo-7 near the chosen build spot so the spot is dead-center in viewport!
      const me = (await camInfo()).playerPos;
      if (dist(me.x, me.z, chosen.x, chosen.z) > 6.5) {
        return false; // caller will walk us back to outpost first
      }

      await releaseAllKeys();
      // Click the real build hotbar slot!
      const slotSel = `[data-testid="tower-slot-${chosen.id}"]`;
      await page.click(slotSel);
      await page.waitForTimeout(200);

      // Move mouse onto canvas near the target offset so the green holographic build preview shows up!
      const { sx, sy } = await projectWorldToScreen(chosen.x, chosen.z);
      const clampedX = Math.max(360, Math.min(1080, sx));
      const clampedY = Math.max(220, Math.min(680, sy));
      await page.mouse.move(clampedX, clampedY);
      await page.waitForTimeout(250);

      // Capture live holographic build preview screenshot once!
      await saveShot('build_preview', '05-build-hologram-preview.png', '建造模式：绿色全息防御塔预览与射程圈');

      const beforeCount = (await snap()).towerCount;
      await page.mouse.click(clampedX, clampedY);
      await page.waitForTimeout(250);

      let after = await snap();
      // If slight projection offset hit beacon/edge, try a small spiral of real canvas clicks
      if (after.towerCount === beforeCount) {
        const offsets = [
          [70, 0],
          [-70, 0],
          [0, -65],
          [0, 65],
          [90, -55],
          [-90, -55],
        ];
        for (const [ox, oy] of offsets) {
          const tx = Math.max(360, Math.min(1080, clampedX + ox));
          const ty = Math.max(220, Math.min(680, clampedY + oy));
          await page.mouse.move(tx, ty);
          await page.waitForTimeout(90);
          await page.mouse.click(tx, ty);
          await page.waitForTimeout(140);
          after = await snap();
          if (after.towerCount > beforeCount) break;
        }
      }

      // Exit build mode with Right-Click
      await page.mouse.click(720, 450, { button: 'right' });
      await page.waitForTimeout(120);

      buildCooldownUntil = Date.now() + 2500;
      if (after.towerCount > beforeCount) {
        totalTowersBuilt++;
        return true;
      }
      return false;
    };

    const tryUpgradeTowerOrganically = async (s) => {
      if (Date.now() < upgradeCooldownUntil || s.towerCount === 0 || s.scrap < 95) return false;
      const me = (await camInfo()).playerPos;
      const towers = s.blips.filter((b) => b.kind === 'tower');
      if (towers.length === 0) return false;
      // Find closest tower within 7m
      towers.sort((a, b) => dist(me.x, me.z, a.x, a.z) - dist(me.x, me.z, b.x, b.z));
      const nearest = towers[0];
      if (dist(me.x, me.z, nearest.x, nearest.z) > 7.5) return false;

      await releaseAllKeys();
      const { sx, sy } = await projectWorldToScreen(nearest.x, nearest.z);
      const cx = Math.max(360, Math.min(1080, sx));
      const cy = Math.max(220, Math.min(680, sy));
      await page.mouse.click(cx, cy);
      await page.waitForTimeout(250);

      const s2 = await snap();
      if (s2.selectedTower) {
        // Capture Tower Inspector screenshot
        await saveShot('tower_inspector', '07-tower-inspector-upgrade.png', '防御塔实机选中面板与战地升级界面');
        const upgBtn = page.locator('[data-testid="btn-upgrade-tower"]');
        if (s2.selectedTower.canUpgrade && s2.scrap >= s2.selectedTower.upgradeScrapCost && s2.crystal >= s2.selectedTower.upgradeCrystalCost) {
          if (await upgBtn.isEnabled().catch(() => false)) {
            await upgBtn.click();
            await page.waitForTimeout(220);
            totalUpgradesDone++;
          }
        }
        // Repair if damaged
        const repBtn = page.locator('[data-testid="btn-repair-tower"]');
        if (s2.selectedTower.hp < s2.selectedTower.maxHp * 0.75 && (await repBtn.isEnabled().catch(() => false))) {
          await repBtn.click();
          await page.waitForTimeout(150);
        }
        // Close inspector
        await page.mouse.click(720, 450, { button: 'right' });
      }
      upgradeCooldownUntil = Date.now() + 9000;
      return true;
    };

    // ========================================================================
    // MAIN 10-MINUTE AUTONOMOUS PLAY LOOP
    // ========================================================================
    let pausedTested = false;
    let codexInRunTested = false;

    while (Date.now() < endMs) {
      const now = Date.now();
      const elapsedSec = (now - startMs) / 1000;
      const s = await snap();

      // Periodic 20s telemetry log
      if (now - lastTelemetryMs >= 20000) {
        lastTelemetryMs = now;
        const c = await counts();
        const mem = await heapMb();
        const entry = {
          tSec: Math.round(elapsedSec),
          run: runIndex,
          screen: s.screen,
          wave: s.waveNumber,
          phase: s.phase,
          hp: `${s.playerHp}/${s.playerMaxHp}`,
          beacon: `${s.beaconHp}/${s.beaconMaxHp}`,
          scrap: s.scrap,
          crystal: s.crystal,
          towers: s.towerCount,
          enemies: s.enemiesRemaining,
          kills: s.stats.enemiesKilled,
          upgrades: s.ownedUpgrades.length,
          synergies: s.synergies.filter((x) => x.activeTier > 0).map((x) => `${x.id}:${x.activeTier}`).join(',') || '-',
          logs: s.stats.logsDiscovered,
          relics: s.stats.relicsOpened,
          fps: s.fps,
          heapMb: mem,
          entities: c,
        };
        telemetryLog.push(entry);
        console.log(
          `[T+${String(entry.tSec).padStart(3, ' ')}s | Run#${entry.run}] W${entry.wave} ${entry.phase.toUpperCase().padEnd(5)} | ` +
            `HP ${entry.hp} | Beacon ${entry.beacon} | Scrap ${entry.scrap} Cry ${entry.crystal} | ` +
            `Towers ${entry.towers} | Kills ${entry.kills} (Rem ${entry.enemies}) | ` +
            `Upg ${entry.upgrades} Syn[${entry.synergies}] | Logs ${entry.logs} Relics ${entry.relics} | FPS ${entry.fps}` +
            (mem ? ` | Heap ${mem}MB` : '')
        );
      }

      maxWaveReached = Math.max(maxWaveReached, s.waveNumber);
      totalRelicsSeen = Math.max(totalRelicsSeen, s.stats.relicsOpened);
      totalLogsSeen = Math.max(totalLogsSeen, s.stats.logsDiscovered);

      // ----------------------------------------------------------------------
      // CASE A: Roguelike 3-Card Draft Modal
      // ----------------------------------------------------------------------
      if (s.screen === 'draft' && s.draft) {
        await releaseAllKeys();
        await page.waitForTimeout(350);

        if (s.draft.source === 'relic') {
          await saveShot('draft_relic', '08-relic-draft-modal.png', '遗迹空投触发三选一肉鸽强化界面');
        } else {
          await saveShot('draft_levelup', '10-levelup-draft-modal.png', '升级三选一肉鸽构筑（含羁绊进度提示）');
        }

        // Test reroll organically at least once
        if (totalRerollsUsed === 0 && s.draft.rerollsRemaining > 0) {
          await page.click('[data-testid="btn-reroll"]');
          totalRerollsUsed++;
          await page.waitForTimeout(350);
        }

        // Smart synergy-aware pick: prefer cards whose synergySet we already own or higher rarity!
        const sNow = await snap();
        const choices = sNow.draft?.choices ?? [];
        const synCounts = new Map(sNow.synergies.map((sy) => [sy.id, sy.count]));
        const rarityScore = { common: 1, rare: 2, epic: 3, legendary: 4 };
        let bestIdx = 0;
        let bestScore = -1;
        choices.forEach((ch, idx) => {
          const curSyn = synCounts.get(ch.synergySet) ?? 0;
          const score = rarityScore[ch.rarity] * 2 + (curSyn === 1 || curSyn === 3 ? 6 : curSyn > 0 ? 3 : 0);
          if (score > bestScore) {
            bestScore = score;
            bestIdx = idx;
          }
        });

        await page.click(`[data-testid="draft-card-${bestIdx}"]`);
        totalDraftsPicked++;
        await page.waitForTimeout(350);
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE B: Victory or Defeat Summary -> Meta Hangar -> Next Run (Roguelite Loop!)
      // ----------------------------------------------------------------------
      if (s.screen === 'victory' || s.screen === 'defeat') {
        await releaseAllKeys();
        await page.waitForTimeout(600);
        totalRunsFinished++;
        if (s.screen === 'victory') {
          victories++;
          await saveShot('victory_summary', '17-victory-summary.png', '10波战役胜利结算面板（含无尽模式入口）');
          // Continue into Endless mode if we still have >= 90s remaining!
          if (endMs - Date.now() > 90000) {
            await page.click('[data-testid="btn-continue-endless"]');
            await page.waitForTimeout(600);
            await saveShot('endless_wave11', '18-endless-wave11.png', '无尽模式 Wave 11 实机界面');
            continue;
          }
        } else {
          await saveShot('defeat_summary', '16-defeat-summary.png', '战败黑匣子结算面板（时空碎片与伤害占比统计）');
        }

        // Navigate to Meta Hangar and spend legitimately earned Chrono Shards!
        const hangarBtn = page.locator('[data-testid="btn-goto-hangar"]');
        if (await hangarBtn.isVisible().catch(() => false)) {
          await hangarBtn.click();
          await page.waitForTimeout(600);

          // Buy affordable real Meta Upgrades!
          const metaIds = [
            'meta_hull_plating',
            'meta_starting_cache',
            'meta_carbine_tuning',
            'meta_tower_schematics',
            'meta_exo_thrusters',
            'meta_salvage_protocol',
          ];
          for (const mid of metaIds) {
            const btn = page.locator(`[data-testid="meta-upgrade-${mid}"]`);
            if (await btn.isEnabled().catch(() => false)) {
              await btn.click();
              totalMetaPurchases++;
              await page.waitForTimeout(250);
            }
          }
          await saveShot('hangar_upgraded', '19-meta-hangar-upgraded.png', '时空机库永久科技树（消耗实战时空碎片升级后）');

          // Close Hangar & inspect Codex with newly unlocked Field Logs!
          const closeHangar = page.locator('.drawer-close, .modal-close-btn').first();
          if (await closeHangar.isVisible().catch(() => false)) {
            await closeHangar.click();
            await page.waitForTimeout(300);
          }

          if (!codexInRunTested) {
            codexInRunTested = true;
            await page.click('[data-testid="btn-codex"]');
            await page.waitForTimeout(500);
            await saveShot('codex_unlocked', '20-codex-unlocked-logs.png', '废土档案馆（已解码真实探索发现的外勤日志）');
            const closeCodex = page.locator('.drawer-close, .modal-close-btn').first();
            if (await closeCodex.isVisible().catch(() => false)) {
              await closeCodex.click();
              await page.waitForTimeout(300);
            }
          }

          // Start Run #2 on Veteran or Endless Rush to verify meta progression carries over!
          runIndex++;
          const diffId = runIndex === 2 ? 'endless_rush' : 'normal';
          await page.click(`[data-testid="difficulty-${diffId}"]`);
          await page.waitForTimeout(200);
          await page.click('[data-testid="btn-deploy"]');
          await page.waitForTimeout(900);
          builtRingIdx = 0;
          lastWaveEnemiesRemaining = -1;
          lastWaveProgressMs = Date.now();
          continue;
        }
      }

      // ----------------------------------------------------------------------
      // CASE C: Paused unexpectedly -> resume
      // ----------------------------------------------------------------------
      if (s.screen === 'paused') {
        await page.click('[data-testid="btn-resume"]');
        await page.waitForTimeout(300);
        continue;
      }

      // ----------------------------------------------------------------------
      // CASE D: Active Gameplay (`screen === 'playing'`)
      // ----------------------------------------------------------------------
      if (s.screen !== 'playing') {
        await page.waitForTimeout(300);
        continue;
      }

      // Test Pause & Build Summary once around T+120s
      if (!pausedTested && elapsedSec > 120 && s.ownedUpgrades.length >= 2) {
        pausedTested = true;
        await releaseAllKeys();
        await page.keyboard.press('Escape');
        await page.waitForTimeout(450);
        await saveShot('pause_build', '12-pause-build-summary.png', '战术暂停菜单与当前构筑/羁绊总览');
        await page.click('[data-testid="btn-resume"]');
        await page.waitForTimeout(300);
      }

      const cam = await camInfo();
      const px = cam.playerPos.x;
      const pz = cam.playerPos.z;

      // Capture Field Log discovered toast when it pops organically!
      if (s.discoveredLogToast) {
        await saveShot('field_log_toast', '06-field-log-discovered.png', '废土探索解码外勤日志实机提示与奖励');
      }

      // Capture Biome Exploration shots as Echo-7 visits outer wastelands
      if (!s.inOutpostSafeZone) {
        visitedBiomes.add(s.currentBiome);
        if (s.currentBiome === 'crystal_crater') {
          await saveShot('biome_crystal', '04-explore-crystal-crater.png', '白昼探索「晶簇陨坑」采集以太晶核与废料');
        } else if (s.currentBiome === 'sunken_relay') {
          await saveShot('biome_relay', '09-explore-sunken-relay.png', '探索「沉没中继站」雷达废墟与遗迹点');
        } else if (s.currentBiome === 'obsidian_rift') {
          await saveShot('biome_rift', '13-explore-obsidian-rift.png', '深入高危区「黑曜裂隙」搜刮稀有晶核');
        }
      }

      // Capture Activated Synergy HUD once Echo-7 activates a 2pc or 4pc Synergy!
      if (s.synergies.some((sy) => sy.activeTier >= 2)) {
        await saveShot('synergy_active', '14-synergy-activated-hud.png', '实战激活 2 件羁绊进化后的强化防线与 HUD');
      }

      // Capture Boss Fight organically on Wave 5 (Rift Behemoth) or Wave 10 (Overlord Leviathan)!
      if (s.activeBoss) {
        totalBossesFought++;
        if (s.activeBoss.enemyId === 'rift_behemoth') {
          await saveShot('boss_wave5', '15-wave5-boss-behemoth.png', '第5波领主战：「裂隙巨兽·泰坦级」实机交火');
        } else {
          await saveShot('boss_wave10', '15b-wave10-boss-leviathan.png', '第10波终极领主战：「虚空主宰·利维坦」实机交火');
        }
      }

      // Repair Beacon organically if Beacon HP drops below 70% and we have scrap
      if (s.beaconHp < s.beaconMaxHp * 0.7 && s.scrap >= s.beaconRepairCost) {
        const repBeacon = page.locator('[data-testid="btn-repair-beacon"]');
        if (await repBeacon.isEnabled().catch(() => false)) {
          await repBeacon.click().catch(() => {});
        }
      }

      // Softlock Watchdog during Night Waves
      if (s.phase === 'night') {
        if (s.enemiesRemaining !== lastWaveEnemiesRemaining) {
          lastWaveEnemiesRemaining = s.enemiesRemaining;
          lastWaveProgressMs = now;
        } else if (now - lastWaveProgressMs > 55000 && s.enemiesRemaining > 0) {
          anomalies.push(`SOFTLOCK_WARNING @ T+${Math.round(elapsedSec)}s W${s.waveNumber}: enemiesRemaining stuck at ${s.enemiesRemaining} for >55s`);
          lastWaveProgressMs = now;
        }
      } else {
        lastWaveEnemiesRemaining = -1;
        lastWaveProgressMs = now;
      }

      // Player movement softlock detector
      if (heldKeys.size > 0) {
        if (dist(px, pz, lastPlayerPos.x, lastPlayerPos.z) < 0.15) {
          stuckMoveCounter++;
          if (stuckMoveCounter > 16) {
            // Try dashing / sidestepping around landmark obstacle
            await setMoveKeys(-pz > 0 ? 1 : -1, px > 0 ? 1 : -1);
            await page.keyboard.press('Space');
            stuckMoveCounter = 0;
          }
        } else {
          stuckMoveCounter = 0;
        }
      }
      lastPlayerPos = { x: px, z: pz };

      // ----------------------------------------------------------------------
      // DAY PHASE AI: Explore Biomes -> Collect Relics/Logs/Scrap/Crystals -> Build/Upgrade Base
      // ----------------------------------------------------------------------
      if (s.phase === 'day') {
        const targetTowers = Math.min(12, 3 + s.waveNumber * 2);
        const wantToBuild =
          (s.scrap >= 50 && s.towerCount < targetTowers) ||
          (s.prepTimeRemaining < 16 && s.scrap >= 50);

        // Try upgrading an existing tower organically whenever flush with scrap!
        if (s.towerCount >= 2 && s.scrap >= 95 && Date.now() >= upgradeCooldownUntil && dist(px, pz, 0, 0) <= 18) {
          await tryUpgradeTowerOrganically(s);
        }

        if (wantToBuild && dist(px, pz, 0, 0) > 15) {
          // Return to Outpost Dawn to build defenses!
          await setMoveKeys(-px, -pz);
          if (s.dashCooldownRemaining <= 0 && dist(px, pz, 0, 0) > 22) {
            await page.keyboard.press('Space');
          }
        } else if (wantToBuild) {
          // Walk toward next planned tower spot and place it organically
          const built = await tryBuildTowerOrganically(s);
          if (!built) {
            const towers = s.blips.filter((b) => b.kind === 'tower');
            const freeSlot = towerPlan.find((slot) => !towers.some((t) => dist(t.x, t.z, slot.x, slot.z) < 2.8));
            if (freeSlot && dist(px, pz, freeSlot.x, freeSlot.z) > 4.5) {
              await setMoveKeys(freeSlot.x - px, freeSlot.z - pz);
            } else {
              await tryUpgradeTowerOrganically(s);
            }
          }
        } else if (s.towerCount >= Math.min(10, 2 + s.waveNumber) && s.prepTimeRemaining > 6 && (s.waveNumber >= 2 || totalRelicsSeen >= 1)) {
          // Once defenses & exploration for this wave are ready, launch wave early like an experienced player!
          await releaseAllKeys();
          await page.click('[data-testid="btn-launch-wave"]');
          await page.waitForTimeout(300);
        } else {
          // EXPLORATION & SCAVENGING! Prioritize: Field Logs -> Relic Pods -> Crystal -> Scrap
          const logs = s.blips.filter((b) => b.kind === 'field_log');
          const relics = s.blips.filter((b) => b.kind === 'relic');
          const crystals = s.blips.filter((b) => b.kind === 'crystal');
          const scraps = s.blips.filter((b) => b.kind === 'scrap');

          let target = null;
          const pickClosest = (arr, maxRange = 95) => {
            if (arr.length === 0) return null;
            const sorted = [...arr].sort((a, b) => dist(px, pz, a.x, a.z) - dist(px, pz, b.x, b.z));
            return dist(px, pz, sorted[0].x, sorted[0].z) <= maxRange ? sorted[0] : null;
          };

          target =
            pickClosest(relics, 58) ||
            pickClosest(logs, 55) ||
            pickClosest(crystals, 62) ||
            pickClosest(scraps, 65) ||
            pickClosest(relics, 95) ||
            pickClosest(logs, 95);

          if (target) {
            currentExploreTarget = target;
            const d = dist(px, pz, target.x, target.z);
            if (d > 4.5) {
              await setMoveKeys(target.x - px, target.z - pz);
              if (s.dashCooldownRemaining <= 0 && d > 18) {
                await page.keyboard.press('Space');
              }
            } else {
              // Stand close to let auto-mining laser break Scrap/Crystal or collect Relic/Log!
              await releaseAllKeys();
            }
          } else if (currentExploreTarget) {
            await setMoveKeys(-px, -pz);
          }
        }
      }

      // ----------------------------------------------------------------------
      // NIGHT PHASE AI: Defend Base, Kite Threats, Fire Orbital Strike (Q) & Overclock (E)!
      // ----------------------------------------------------------------------
      if (s.phase === 'night') {
        const enemies = s.blips.filter((b) => b.kind === 'enemy' || b.kind === 'boss');
        const bosses = s.blips.filter((b) => b.kind === 'boss');

        // Capture Night Wave Combat shot once enemies are actively fighting towers!
        if (enemies.length >= 2 && s.stats.enemiesKilled >= 1) {
          await saveShot('night_combat', '11-night-wave-combat.png', '黑夜入侵波次实机战斗（炮塔火力网、状态特效与伤害跳字）');
        }

        // Fire Overclock Pulse (E) when enemies approach towers
        if (s.overclockCooldownRemaining <= 0 && enemies.length >= 2 && dist(px, pz, 0, 0) < 22) {
          await page.keyboard.press('KeyE');
          await page.waitForTimeout(100);
        }

        // Fire Orbital Strike (Q) on enemy cluster / Boss!
        if (s.orbitalCooldownRemaining <= 0 && (bosses.length > 0 || enemies.length >= 3)) {
          const strikeTarget = bosses[0] || enemies[0];
          if (dist(px, pz, strikeTarget.x, strikeTarget.z) < 26) {
            await releaseAllKeys();
            await page.keyboard.press('KeyQ');
            await page.waitForTimeout(160);
            const { sx, sy } = await projectWorldToScreen(strikeTarget.x, strikeTarget.z);
            await page.mouse.click(Math.max(260, Math.min(1180, sx)), Math.max(180, Math.min(720, sy)));
            await page.waitForTimeout(180);
          }
        }

        // Mid-wave emergency upgrade if flush with scrap & safe
        if (s.scrap >= 130 && s.playerHp > s.playerMaxHp * 0.7 && enemies.length <= 4) {
          await tryUpgradeTowerOrganically(s);
        }

        // Tactical positioning & kiting
        if (enemies.length > 0) {
          enemies.sort((a, b) => dist(px, pz, a.x, a.z) - dist(px, pz, b.x, b.z));
          const closest = enemies[0];
          const dClosest = dist(px, pz, closest.x, closest.z);

          if (dClosest < 8.5) {
            // Kite away toward Beacon perimeter!
            const awayX = px - closest.x;
            const awayZ = pz - closest.z;
            await setMoveKeys(awayX - px * 0.15, awayZ - pz * 0.15);
            if (s.dashCooldownRemaining <= 0 && dClosest < 6.0) {
              await page.keyboard.press('Space');
            }
          } else if (dClosest > 20) {
            // Intercept approaching threat within weapon range (24m)
            await setMoveKeys(closest.x - px, closest.z - pz);
          } else {
            // Orbit-strafe cleanly while auto-aim carbine fires!
            const tangentX = -(closest.z - pz);
            const tangentZ = closest.x - px;
            await setMoveKeys(tangentX, tangentZ);
          }
        } else {
          // Return toward Outpost center between spawns
          if (dist(px, pz, 0, 0) > 12) {
            await setMoveKeys(-px, -pz);
          } else {
            await releaseAllKeys();
          }
        }
      }

      await page.waitForTimeout(260);
    }

    await releaseAllKeys();

    // Final check: capture Codex & Meta Hangar if not captured yet during run
    const finalSnap = await snap();
    if (!capturedTags.has('hangar_upgraded')) {
      if (finalSnap.screen === 'playing') {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        await page.click('[data-testid="btn-return-title-pause"]');
        await page.waitForTimeout(500);
      }
      if ((await snap()).screen === 'title') {
        await page.click('[data-testid="btn-hangar"]');
        await page.waitForTimeout(450);
        await saveShot('hangar_upgraded', '19-meta-hangar-upgraded.png', '时空机库永久科技树面板');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(300);
        await page.click('[data-testid="btn-codex"]');
        await page.waitForTimeout(450);
        await saveShot('codex_unlocked', '20-codex-unlocked-logs.png', '废土档案馆（外勤日志与作战记录）');
        await page.keyboard.press('Escape');
      }
    }

    const report = {
      durationSec: +((Date.now() - startMs) / 1000).toFixed(1),
      runsStarted: runIndex,
      runsFinished: totalRunsFinished,
      victories,
      maxWaveReached,
      totalTowersBuilt,
      totalUpgradesDone,
      totalDraftsPicked,
      totalRerollsUsed,
      totalRelicsSeen,
      totalLogsSeen,
      totalBossesFought,
      totalMetaPurchases,
      visitedBiomes: [...visitedBiomes],
      finalProfile: (await snap()).profile,
      consoleErrors,
      pageErrors,
      failedRequests,
      anomalies,
      screenshots,
      telemetryLog,
    };

    fs.writeFileSync(path.join(OUT_DIR, 'playtest-report.json'), JSON.stringify(report, null, 2));

    console.log('\n======================================================================');
    console.log('10-MINUTE PLAYTEST COMPLETE — EXECUTIVE SUMMARY');
    console.log('======================================================================');
    console.log(`Duration: ${report.durationSec}s | Runs: ${report.runsStarted} (Finished: ${report.runsFinished}, Victories: ${report.victories})`);
    console.log(`Max Wave Reached: ${report.maxWaveReached} | Boss Encounters: ${report.totalBossesFought}`);
    console.log(`Organic Economy: Towers Built=${report.totalTowersBuilt}, Tower Upgrades=${report.totalUpgradesDone}`);
    console.log(`Roguelike Loop: Drafts Picked=${report.totalDraftsPicked}, Rerolls=${report.totalRerollsUsed}, Meta Purchases=${report.totalMetaPurchases}`);
    console.log(`Exploration: Biomes Visited=[${report.visitedBiomes.join(', ')}], Relics=${report.totalRelicsSeen}, Logs=${report.totalLogsSeen}`);
    console.log(`Stability: ConsoleErrors=${consoleErrors.length}, PageErrors=${pageErrors.length}, FailedReq=${failedRequests.length}, Anomalies=${anomalies.length}`);
    console.log(`Screenshots Saved: ${screenshots.length}`);
    if (anomalies.length > 0) {
      console.log('Anomalies:');
      anomalies.forEach((a) => console.log('  - ' + a));
    }
    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      console.log('Errors:', { consoleErrors, pageErrors });
      process.exitCode = 1;
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    server.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
  }
}

runPlaytest().catch((err) => {
  console.error('Playtest crashed:', err);
  process.exit(1);
});
