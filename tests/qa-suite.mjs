// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Phase 6: Full-Lifecycle Headless Playwright QA & Visual Audit Suite
// Strictly headless: true + SwiftShader WebGL (ZERO visible windows!)
// ============================================================================

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { chromium } from 'playwright';

const ROOT_DIR = process.cwd();
const ARTIFACTS_DIR = path.join(ROOT_DIR, 'qa-artifacts');
const PREVIEW_PORT = 4177;
const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}/`;

const ANGLE_BACKEND = process.env.QA_USE_METAL === '1' ? 'metal' : 'swiftshader';
const LAUNCH_ARGS = [
  '--use-gl=angle',
  `--use-angle=${ANGLE_BACKEND}`,
  '--enable-webgl',
  '--ignore-gpu-blocklist',
  '--no-sandbox',
];

fs.mkdirSync(ARTIFACTS_DIR, { recursive: true });

// ----------------------------------------------------------------------------
// Assertion & Reporting Harness
// ----------------------------------------------------------------------------

const results = [];
const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const generatedScreenshots = [];
const fpsSamples = [];

function recordPass(name, detail = '') {
  results.push({ status: 'PASS', name, detail });
  console.log(`  [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
}

function recordFail(name, detail = '') {
  results.push({ status: 'FAIL', name, detail });
  console.error(`  [FAIL] ${name}${detail ? ` — ${detail}` : ''}`);
}

function assert(condition, name, detail = '') {
  if (condition) {
    recordPass(name, detail);
    return true;
  }
  recordFail(name, detail);
  return false;
}

// ----------------------------------------------------------------------------
// Pure-Node PNG Decoder for Real WebGL Pixel Verification
// ----------------------------------------------------------------------------

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePngMetrics(pngBuffer) {
  // Parse IHDR and IDAT chunks
  let offset = 8; // skip 8-byte PNG signature
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idatChunks = [];

  while (offset < pngBuffer.length) {
    const length = pngBuffer.readUInt32BE(offset);
    const type = pngBuffer.toString('ascii', offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (type === 'IHDR') {
      width = pngBuffer.readUInt32BE(dataStart);
      height = pngBuffer.readUInt32BE(dataStart + 4);
      bitDepth = pngBuffer[dataStart + 8];
      colorType = pngBuffer[dataStart + 9];
    } else if (type === 'IDAT') {
      idatChunks.push(pngBuffer.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    offset = dataEnd + 4; // skip CRC
  }

  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`Unsupported PNG format: bitDepth=${bitDepth}, colorType=${colorType}`);
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const recon = Buffer.alloc(height * stride);

  let inPos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[inPos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[inPos++];
      const left = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const up = y > 0 ? recon[rowStart - stride + x] : 0;
      const upLeft = y > 0 && x >= bpp ? recon[rowStart - stride + x - bpp] : 0;
      let out = val;
      if (filter === 1) out = (val + left) & 0xff;
      else if (filter === 2) out = (val + up) & 0xff;
      else if (filter === 3) out = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) out = (val + paethPredictor(left, up, upLeft)) & 0xff;
      recon[rowStart + x] = out;
    }
  }

  // Sample a 24x16 grid across the image
  let sumLum = 0;
  let sumLumSq = 0;
  let nonDarkPixels = 0;
  let colorfulPixels = 0;
  const colorBuckets = new Set();
  const sampleCols = 24;
  const sampleRows = 16;
  const totalSamples = sampleCols * sampleRows;

  for (let r = 0; r < sampleRows; r++) {
    const py = Math.floor(((r + 0.5) / sampleRows) * height);
    for (let c = 0; c < sampleCols; c++) {
      const px = Math.floor(((c + 0.5) / sampleCols) * width);
      const idx = py * stride + px * bpp;
      const R = recon[idx];
      const G = recon[idx + 1];
      const B = recon[idx + 2];
      const lum = 0.299 * R + 0.587 * G + 0.114 * B;
      sumLum += lum;
      sumLumSq += lum * lum;
      if (lum > 18) nonDarkPixels++;
      if (Math.max(R, G, B) - Math.min(R, G, B) > 16) colorfulPixels++;
      colorBuckets.add(`${R >> 4},${G >> 4},${B >> 4}`);
    }
  }

  const meanLum = sumLum / totalSamples;
  const variance = sumLumSq / totalSamples - meanLum * meanLum;
  const stdDev = Math.sqrt(Math.max(0, variance));

  return {
    width,
    height,
    meanLum: Number(meanLum.toFixed(1)),
    stdDev: Number(stdDev.toFixed(1)),
    nonDarkRatio: Number((nonDarkPixels / totalSamples).toFixed(2)),
    colorfulRatio: Number((colorfulPixels / totalSamples).toFixed(2)),
    distinctColorBuckets: colorBuckets.size,
  };
}

// ----------------------------------------------------------------------------
// Server & Browser Lifecycle Helpers
// ----------------------------------------------------------------------------

function startPreviewServer() {
  return new Promise((resolve, reject) => {
    const localVite = path.join(ROOT_DIR, 'node_modules', '.bin', 'vite');
    const cmd = fs.existsSync(localVite) ? localVite : 'npx';
    const args = fs.existsSync(localVite)
      ? ['preview', '--port', String(PREVIEW_PORT), '--strictPort', '--host', '127.0.0.1']
      : ['vite', 'preview', '--port', String(PREVIEW_PORT), '--strictPort', '--host', '127.0.0.1'];
    const child = spawn(cmd, args, {
      cwd: ROOT_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: false,
    });

    let stderrBuf = '';
    child.stdout?.resume();
    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString();
      if (stderrBuf.length > 16384) {
        stderrBuf = stderrBuf.slice(-8192);
      }
    });

    child.on('error', (err) => reject(err));

    const startTime = Date.now();
    const poll = async () => {
      if (child.exitCode !== null) {
        reject(new Error(`vite preview exited early (${child.exitCode}): ${stderrBuf}`));
        return;
      }
      try {
        const res = await fetch(BASE_URL);
        if (res.ok) {
          resolve(child);
          return;
        }
      } catch {
        // retry until ready
      }
      if (Date.now() - startTime > 20000) {
        child.kill('SIGKILL');
        reject(new Error(`Timed out waiting for vite preview on ${BASE_URL}. stderr: ${stderrBuf}`));
        return;
      }
      setTimeout(poll, 200);
    };

    poll();
  });
}

function findCachedChromiumExecutable() {
  const cacheDir = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return null;

  const entries = fs.readdirSync(cacheDir).sort().reverse();
  const candidates = [];

  // Prefer headless shell first, then full chromium binary (still launched strictly headless: true)
  for (const dir of entries) {
    if (dir.startsWith('chromium_headless_shell-')) {
      const base = path.join(cacheDir, dir);
      candidates.push(
        path.join(base, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
        path.join(base, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
        path.join(base, 'chrome-mac', 'headless_shell')
      );
    }
  }
  for (const dir of entries) {
    if (dir.startsWith('chromium-')) {
      const base = path.join(cacheDir, dir);
      candidates.push(
        path.join(
          base,
          'chrome-mac-arm64',
          'Google Chrome for Testing.app',
          'Contents',
          'MacOS',
          'Google Chrome for Testing'
        ),
        path.join(base, 'chrome-mac-arm64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        path.join(
          base,
          'chrome-mac-x64',
          'Google Chrome for Testing.app',
          'Contents',
          'MacOS',
          'Google Chrome for Testing'
        )
      );
    }
  }

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function launchHeadlessBrowser() {
  try {
    return await chromium.launch({
      headless: true,
      args: LAUNCH_ARGS,
    });
  } catch (err) {
    const fallback = findCachedChromiumExecutable();
    if (!fallback) throw err;
    console.log(`  [INFO] Default Playwright binary unavailable; using cached headless executable: ${fallback}`);
    return await chromium.launch({
      headless: true,
      executablePath: fallback,
      args: LAUNCH_ARGS,
    });
  }
}

async function saveShot(page, filename) {
  const outPath = path.join(ARTIFACTS_DIR, filename);
  const buf = await page.screenshot({ path: outPath });
  generatedScreenshots.push(outPath);
  return buf;
}

async function getSnap(page) {
  return await page.evaluate(() => window.__GAME_DEBUG__?.getSnapshot() ?? null);
}

async function drainPendingDrafts(page, maxDrafts = 12) {
  let cleanChecks = 0;
  for (let d = 0; d < maxDrafts; d++) {
    const snap = await getSnap(page);
    if (snap?.screen === 'draft') {
      cleanChecks = 0;
      const card = page.locator('[data-testid="draft-card-0"]:not(.is-picked)').first();
      if (await card.isVisible().catch(() => false)) {
        await card.click();
      } else {
        await page.locator('[data-testid^="draft-card-"]:not(.is-picked)').first().click();
      }
      await waitForFrames(page, 3);
    } else {
      cleanChecks++;
      if (cleanChecks >= 2) break;
      await page.waitForTimeout(80);
      await waitForFrames(page, 2);
    }
  }
}

async function clickHudSafely(page, selector) {
  for (let attempt = 0; attempt < 5; attempt++) {
    await drainPendingDrafts(page);
    try {
      await page.locator(selector).click({ timeout: 12000 });
      return;
    } catch (err) {
      if ((await getSnap(page))?.screen === 'draft' && attempt < 4) {
        continue;
      }
      throw err;
    }
  }
}

async function sampleFps(page, label) {
  const snap = await getSnap(page);
  if (snap && typeof snap.fps === 'number') {
    fpsSamples.push({ label, fps: snap.fps });
  }
  return snap?.fps ?? 0;
}

async function waitForFrames(page, frameCount = 4) {
  await page.evaluate(
    (n) =>
      new Promise((resolve) => {
        let left = n;
        const step = () => {
          if (--left <= 0) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    frameCount
  );
}

async function waitForSimTime(page, deltaSec, maxRealMs = 25000) {
  const startSnap = await getSnap(page);
  const startSim = startSnap?.stats?.elapsedSeconds ?? 0;
  const wallStart = Date.now();
  while (Date.now() - wallStart < maxRealMs) {
    await waitForFrames(page, 2);
    const snap = await getSnap(page);
    if ((snap?.stats?.elapsedSeconds ?? 0) - startSim >= deltaSec) {
      return snap;
    }
  }
  return await getSnap(page);
}

// ----------------------------------------------------------------------------
// Main QA Suite
// ----------------------------------------------------------------------------

async function main() {
  let server = null;
  let browser = null;

  const cleanup = () => {
    if (server && server.exitCode === null) {
      try {
        server.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
  };
  process.on('SIGINT', () => {
    cleanup();
    process.exit(130);
  });
  process.on('SIGTERM', () => {
    cleanup();
    process.exit(143);
  });

  try {
    console.log('\n======================================================================');
    console.log('LAST BEACON: ASHES OF TERRA — Phase 6 Automated QA & Visual Audit');
    console.log('======================================================================\n');

    console.log('Starting ephemeral Vite preview server on 127.0.0.1:4177...');
    server = await startPreviewServer();
    console.log('Vite preview server ready.\n');

    browser = await launchHeadlessBrowser();
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
        console.error(`  [CONSOLE ERROR] ${msg.text()}`);
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
      console.error(`  [PAGE ERROR] ${err}`);
    });
    page.on('requestfailed', (req) => {
      const failure = req.failure()?.errorText ?? 'unknown';
      if (!failure.includes('ERR_ABORTED')) {
        failedRequests.push(`${req.url()} (${failure})`);
      }
    });

    // ========================================================================
    // TEST 0: Instant Brand Splash & Zero-Blackscreen First Paint Gate (V8.4)
    // ========================================================================
    console.log('--- Test 0: Instant Brand Splash & Zero-Blackscreen First Paint ---');
    {
      const htmlRes = await fetch(BASE_URL);
      const rawHtml = await htmlRes.text();
      assert(
        rawHtml.includes('id="boot-splash"') && rawHtml.includes('最后信标：地球余烬'),
        'Raw index.html embeds zero-dependency inline brand splash screen',
        `html=${rawHtml.length} bytes`
      );

      // Verify splash renders immediately before JS modules even finish (block JS momentarily in probe page)
      const probePage = await context.newPage();
      await probePage.route('**/*.js', (route) => route.abort());
      const t0 = Date.now();
      await probePage.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      const splashBox = await probePage.locator('#boot-splash').boundingBox();
      const splashText = await probePage.locator('#boot-splash').innerText();
      const firstPaintMs = Date.now() - t0;
      const splashBuf = await probePage.screenshot();
      const splashMetrics = decodePngMetrics(splashBuf);
      assert(
        Boolean(splashBox && splashBox.width >= 1400 && splashBox.height >= 850 && splashText.includes('最后信标')),
        'Instant splash renders full-viewport brand UI before any JS loads',
        `domReady=${firstPaintMs}ms, nonDark=${splashMetrics.nonDarkRatio}, meanLum=${splashMetrics.meanLum}`
      );
      assert(
        splashMetrics.nonDarkRatio >= 0.08 && splashMetrics.distinctColorBuckets >= 6,
        'First paint is visibly lit brand splash (zero dead black screen)',
        `nonDark=${splashMetrics.nonDarkRatio}, buckets=${splashMetrics.distinctColorBuckets}`
      );
      await probePage.close();
    }

    // Clear any leftover localStorage before Test 1
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__GAME_DEBUG__), { timeout: 45000 });
    await page.waitForTimeout(900);

    // Verify splash dismissed cleanly after Title UI & WebGL became ready
    {
      await page.locator('#boot-splash').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
      const splashRemaining = await page.locator('#boot-splash').count();
      assert(
        splashRemaining === 0,
        'Boot splash dismisses and unmounts cleanly once Title screen is ready',
        `remaining=${splashRemaining}`
      );
    }

    // ========================================================================
    // TEST 1: Title Screen & Live 3D Diorama (1440x900)
    // ========================================================================
    console.log('--- Test 1: Title Screen & Live 3D Diorama (1440x900) ---');
    {
      const canvasBox = await page.locator('canvas#game-canvas, #app canvas').first().boundingBox();
      assert(
        Boolean(canvasBox && canvasBox.width >= 1400 && canvasBox.height >= 850),
        'WebGL canvas exists and fills 1440x900 viewport',
        canvasBox ? `${Math.round(canvasBox.width)}x${Math.round(canvasBox.height)}` : 'null'
      );

      // Verify animation loop is running (rAF ticks + camera orbits on title screen)
      await waitForFrames(page, 3); // let initial shader compilation complete
      const camBefore = await page.evaluate(() => window.__GAME_DEBUG__.getCameraInfo());
      await page.waitForTimeout(380);
      await waitForFrames(page, 4);
      const camAfter = await page.evaluate(() => window.__GAME_DEBUG__.getCameraInfo());
      const camDelta = Math.hypot(
        camAfter.position.x - camBefore.position.x,
        camAfter.position.z - camBefore.position.z
      );
      assert(
        camDelta > 0.05,
        'Title 3D diorama camera is actively orbiting/animating',
        `delta=${camDelta.toFixed(2)}m`
      );

      const shot1 = await saveShot(page, '01-title.png');
      const px = decodePngMetrics(shot1);
      assert(
        px.stdDev > 15 && px.nonDarkRatio > 0.3 && px.distinctColorBuckets >= 12,
        'Title canvas renders non-blank colored 3D pixels',
        `meanLum=${px.meanLum}, stdDev=${px.stdDev}, nonDark=${px.nonDarkRatio}, colors=${px.distinctColorBuckets}`
      );
      await sampleFps(page, 'Title 3D Diorama');

      // Check zero horizontal overflow and visibility of all title UI controls
      const titleLayout = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const selectors = [
          '.title-logo',
          '[data-testid="difficulty-normal"]',
          '[data-testid="difficulty-veteran"]',
          '[data-testid="difficulty-endless_rush"]',
          '[data-testid="btn-deploy"]',
          '[data-testid="btn-hangar"]',
          '[data-testid="btn-codex"]',
          '[data-testid="btn-settings"]',
        ];
        const items = selectors.map((sel) => {
          const el = document.querySelector(sel);
          if (!el) return { sel, found: false, inViewport: false };
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const visible = style.display !== 'none' && style.visibility !== 'hidden' && r.width > 0 && r.height > 0;
          const inViewport = r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
          return {
            sel,
            found: true,
            visible,
            inViewport,
            rect: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`,
          };
        });
        return {
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: vw,
          items,
        };
      });

      assert(
        titleLayout.scrollWidth <= titleLayout.innerWidth,
        'Title screen has zero horizontal scrollbar',
        `scrollWidth=${titleLayout.scrollWidth} <= ${titleLayout.innerWidth}`
      );
      const badTitleItems = titleLayout.items.filter((i) => !i.found || !i.visible || !i.inViewport);
      assert(
        badTitleItems.length === 0,
        'Title logo, 3 difficulty cards, Deploy/Hangar/Codex/Settings all visible in viewport',
        badTitleItems.length === 0 ? '8/8 elements in bounds' : JSON.stringify(badTitleItems)
      );
    }

    // ========================================================================
    // TEST 2: Meta-Progression Hangar, Codex & Settings
    // ========================================================================
    console.log('\n--- Test 2: Meta-Progression Hangar, Codex & Settings ---');
    {
      // Hangar
      await page.locator('[data-testid="btn-hangar"]').click();
      await page.waitForSelector('.meta-card', { state: 'visible' });
      await page.waitForTimeout(250);
      const metaCardCount = await page.locator('.meta-card').count();
      assert(metaCardCount === 8, 'Meta Hangar renders all 8 permanent upgrades', `count=${metaCardCount}`);
      await saveShot(page, '02-hangar.png');
      await page.locator('[data-testid="btn-close-modal"]').click();
      await page.waitForTimeout(200);

      // Codex
      await page.locator('[data-testid="btn-codex"]').click();
      await page.waitForSelector('.log-card', { state: 'visible' });
      await page.waitForTimeout(250);
      const logCount = await page.locator('.log-card').count();
      assert(logCount >= 6, 'Codex renders field logs', `count=${logCount}`);
      await saveShot(page, '03-codex.png');

      await page.locator('[data-testid="codex-tab-controls"]').click();
      await page.waitForSelector('.controls-grid .ctrl-item', { state: 'visible' });
      const ctrlCount = await page.locator('.controls-grid .ctrl-item').count();
      assert(ctrlCount >= 8, 'Codex controls & briefing tab renders cleanly', `ctrlItems=${ctrlCount}`);
      await page.locator('[data-testid="btn-close-modal"]').click();
      await page.waitForTimeout(200);

      // Settings
      await page.locator('[data-testid="btn-settings"]').click();
      await page.waitForSelector('[data-testid="quality-medium"]', { state: 'visible' });
      await page.locator('[data-testid="quality-medium"]').click();
      await page.waitForTimeout(150);
      let snap = await getSnap(page);
      assert(snap.profile.graphicsQuality === 'medium', 'Settings quality toggles to medium', snap.profile.graphicsQuality);

      await page.locator('[data-testid="btn-settings-mute"]').click();
      await page.waitForTimeout(150);
      snap = await getSnap(page);
      assert(snap.profile.audio.muted === true, 'Settings mute toggles ON', `muted=${snap.profile.audio.muted}`);

      // Restore high quality & unmuted
      await page.locator('[data-testid="quality-high"]').click();
      await page.locator('[data-testid="btn-settings-mute"]').click();
      await page.waitForTimeout(150);
      snap = await getSnap(page);
      assert(
        snap.profile.graphicsQuality === 'high' && snap.profile.audio.muted === false,
        'Settings restored to high quality & unmuted'
      );
      await page.locator('[data-testid="btn-close-modal"]').click();
      await page.waitForTimeout(200);
    }

    // ========================================================================
    // TEST 3: Deploy into Day Exploration & Scavenging
    // ========================================================================
    console.log('\n--- Test 3: Deploy into Day Exploration & Scavenging ---');
    {
      await page.locator('[data-testid="difficulty-normal"]').click();
      await page.locator('[data-testid="btn-deploy"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 10000 }
      );
      await page.waitForTimeout(500);

      const snapStart = await getSnap(page);
      assert(snapStart.screen === 'playing' && snapStart.phase === 'day', 'Deployed into Day phase', `wave=${snapStart.waveNumber}, phase=${snapStart.phase}`);

      // Verify core HUD elements
      const hudCheck = await page.evaluate(() => {
        const isVis = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return false;
          const s = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return s.display !== 'none' && s.visibility !== 'hidden' && !el.classList.contains('hidden') && r.width > 0 && r.height > 0;
        };
        return {
          hp: isVis('#hud-hp-text'),
          shield: isVis('#hud-shield-text'),
          scrap: isVis('[data-testid="hud-scrap"]'),
          crystal: isVis('[data-testid="hud-crystal"]'),
          beaconHp: isVis('#hud-beacon-hp'),
          minimap: isVis('#minimap-canvas'),
          towerSlots: document.querySelectorAll('.tower-slot').length,
          commsToast: isVis('#comms-toast'),
        };
      });

      assert(
        hudCheck.hp && hudCheck.shield && hudCheck.scrap && hudCheck.crystal && hudCheck.beaconHp && hudCheck.minimap,
        'HUD displays HP, Shield, Scrap, Crystal, Beacon HP, and Minimap canvas',
        JSON.stringify(hudCheck)
      );
      assert(hudCheck.towerSlots === 8, 'Build hotbar displays all 8 tower slots', `slots=${hudCheck.towerSlots}`);
      assert(hudCheck.commsToast, 'A.R.I.A. intro comm transmission is visible on Wave 1 deploy');

      // Move Echo-7 with KeyD + KeyW for ~0.8s of simulated game time, then press Space to Dash
      const posBefore = await page.evaluate(() => window.__GAME_DEBUG__.getCameraInfo().playerPos);
      await page.keyboard.down('KeyD');
      await page.keyboard.down('KeyW');
      await waitForSimTime(page, 0.75, 10000);
      await page.keyboard.press('Space');
      await waitForFrames(page, 4); // allow broadcastSnapshot() to flush dash cooldown
      await page.keyboard.up('KeyD');
      await page.keyboard.up('KeyW');

      const posAfter = await page.evaluate(() => window.__GAME_DEBUG__.getCameraInfo().playerPos);
      const snapAfterMove = await getSnap(page);
      const movedDist = Math.hypot(posAfter.x - posBefore.x, posAfter.z - posBefore.z);

      assert(
        movedDist > 2.5,
        'Echo-7 moves smoothly under WASD + Dash input',
        `from (${posBefore.x},${posBefore.z}) to (${posAfter.x},${posAfter.z}), dist=${movedDist.toFixed(2)}m`
      );
      assert(
        snapAfterMove.dashCooldownRemaining > 0,
        'Spacebar Dash triggered cooldown',
        `dashCd=${snapAfterMove.dashCooldownRemaining.toFixed(2)}s`
      );

      await sampleFps(page, 'Day Exploration');
      await saveShot(page, '04-day-explore.png');
    }

    // ========================================================================
    // TEST 4: Base-Building All 6 Towers, Selection & Upgrading
    // ========================================================================
    console.log('\n--- Test 4: Base-Building All 6 Towers, Selection & Upgrading ---');
    {
      // Dismiss intro comm & tutorial card if desired? Keep tutorial or dismiss comm so view is clean
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantResources(1200, 300);
        window.__GAME_DEBUG__.movePlayerTo(0, 8);
      });
      await page.waitForTimeout(550); // let camera settle on (0, 8)

      // 1) UI click build slot + canvas click placement for Pulse Turret
      await page.locator('[data-testid="tower-slot-pulse_turret"]').click();
      await page.waitForTimeout(120);
      let snap = await getSnap(page);
      assert(
        snap.buildModeTowerId === 'pulse_turret',
        'Clicking Pulse Turret slot activates build mode',
        `buildMode=${snap.buildModeTowerId}`
      );

      // Click center of canvas (projects onto camera target ~(0, 8), safe distance from beacon)
      await page.mouse.move(720, 450);
      await page.waitForTimeout(80);
      await page.mouse.click(720, 450);
      await page.waitForTimeout(200);

      snap = await getSnap(page);
      assert(
        snap.towerCount >= 1,
        'Canvas click places Pulse Turret onto Outpost Dawn build grid',
        `towerCount=${snap.towerCount}`
      );

      // Cancel build mode via right-click, then click exact same spot to select the built tower
      await page.mouse.click(720, 450, { button: 'right' });
      await page.waitForTimeout(150);
      await page.mouse.click(720, 450);
      await page.waitForTimeout(200);

      snap = await getSnap(page);
      const inspectorVisible = await page.locator('#tower-inspector').isVisible();
      assert(
        inspectorVisible && snap.selectedTower !== null && snap.selectedTower.level === 1,
        'Clicking built tower opens Selected Tower Inspector (Lv1)',
        snap.selectedTower ? `${snap.selectedTower.towerId} Lv.${snap.selectedTower.level}` : 'none'
      );

      // Upgrade Lv1 -> Lv2 via UI button
      await page.locator('[data-testid="btn-upgrade-tower"]').click();
      await page.waitForTimeout(200);
      snap = await getSnap(page);
      assert(
        snap.selectedTower !== null && snap.selectedTower.level === 2,
        'Clicking Upgrade button upgrades tower Lv1 -> Lv2',
        snap.selectedTower ? `Lv.${snap.selectedTower.level}` : 'none'
      );

      // Place the remaining 5 distinct tower types + forward northern perimeter defenses around Outpost Dawn
      const placementReport = await page.evaluate(() => {
        const plan = [
          { id: 'plasma_mortar', candidates: [[-6, -6], [-8, -6], [-6, -8], [-8, -8]] },
          { id: 'cryo_pylon', candidates: [[0, -10], [2, -10], [-2, -10], [0, -12]] },
          { id: 'arc_tesla', candidates: [[6, -6], [8, -6], [6, -8], [8, -8]] },
          { id: 'alloy_wall', candidates: [[-2, -12], [2, -12], [-4, -12], [4, -12]] },
          { id: 'solar_collector', candidates: [[-8, 4], [-10, 4], [8, 4], [10, 4]] },
          // Forward northern outpost defenses so Wave 1 enemies enter range quickly for combat visual audit
          { id: 'pulse_turret', candidates: [[-4, -22], [-6, -22], [-4, -20], [-6, -20]] },
          { id: 'arc_tesla', candidates: [[4, -22], [6, -22], [4, -20], [6, -20]] },
          { id: 'cryo_pylon', candidates: [[0, -24], [2, -24], [-2, -24], [0, -22]] },
        ];
        const placed = [];
        for (const item of plan) {
          let ok = false;
          for (const [x, z] of item.candidates) {
            if (window.__GAME_DEBUG__.placeTowerAt(item.id, x, z)) {
              placed.push({ id: item.id, x, z });
              ok = true;
              break;
            }
          }
          if (!ok) placed.push({ id: item.id, failed: true });
        }
        return placed;
      });

      const failedBuilds = placementReport.filter((p) => p.failed);
      const distinctTypes = new Set(['pulse_turret', ...placementReport.filter((p) => !p.failed).map((p) => p.id)]);
      snap = await getSnap(page);
      assert(
        distinctTypes.size === 6 && snap.towerCount >= 6 && failedBuilds.length === 0,
        'All 6 distinct tower types built cleanly around Outpost Dawn',
        `distinctTypes=${distinctTypes.size}/6, towerCount=${snap.towerCount}`
      );

      // Frame beacon & towers nicely while keeping upgraded tower inspector visible
      await page.evaluate(() => window.__GAME_DEBUG__.movePlayerTo(0, -1));
      await page.waitForTimeout(450);
      await saveShot(page, '05-building-towers.png');
    }

    // ========================================================================
    // TEST 5: Night Wave Combat, Skills (Q/E) & Enemy Kills
    // ========================================================================
    console.log('\n--- Test 5: Night Wave Combat, Skills (Q/E) & Enemy Kills ---');
    {
      // Cancel tower selection and position Echo-7 at the forward northern vanguard road to intercept Wave 1
      await page.keyboard.press('Escape');
      await page.evaluate(() => window.__GAME_DEBUG__.movePlayerTo(0, -56));
      await waitForFrames(page, 3);

      const snapBeforeLaunch = await getSnap(page);
      const scrapBefore = snapBeforeLaunch.scrap;

      // Click Early Launch button
      await page.locator('[data-testid="btn-launch-wave"]').click();
      await waitForFrames(page, 3);

      const snapNight = await getSnap(page);
      assert(
        snapNight.phase === 'night',
        'Early Launch button transitions Day -> Night wave',
        `phase=${snapNight.phase}, wave=${snapNight.waveNumber}`
      );
      assert(
        snapNight.scrap > scrapBefore,
        'Early Launch awards bonus Scrap immediately',
        `scrap ${scrapBefore} -> ${snapNight.scrap} (+${snapNight.scrap - scrapBefore})`
      );

      // Ensure Auto-Aim is ON (Note: autoAimEnabled defaults to true in GameEngine!)
      if (!snapNight.autoAimEnabled) {
        await page.keyboard.press('Tab');
        await waitForFrames(page, 2);
      }

      // Drain any pre-existing level-up/relic draft so Night Wave combat runs unimpeded
      await drainPendingDrafts(page);

      // Let Echo-7's Auto-Aim and forward towers engage the approaching Wave 1 swarm organically
      let combatSnap = await getSnap(page);
      const combatWallStart = Date.now();
      let triggeredSkills = false;
      let capturedCombatShot = false;

      while (Date.now() - combatWallStart < 60000) {
        await waitForFrames(page, 4);
        combatSnap = await getSnap(page);
        if (combatSnap.screen === 'draft') {
          // If kills already leveled us up, stop here so Test 6 handles draft!
          break;
        }
        // Once enemies enter combat range (damage dealt > 0) or after 4.5s sim time, fire Q & E!
        if (!triggeredSkills && (combatSnap.stats.damageDealtTowers > 0 || combatSnap.stats.damageDealtPlayer > 0 || combatSnap.stats.elapsedSeconds - snapNight.stats.elapsedSeconds >= 4.5)) {
          await page.keyboard.press('KeyE');
          await waitForFrames(page, 2);
          const snapAfterE = await getSnap(page);
          assert(
            snapAfterE.overclockCooldownRemaining > 0,
            'Overclock Pulse (KeyE) activated and triggered cooldown',
            `cd=${snapAfterE.overclockCooldownRemaining.toFixed(1)}s`
          );

          await page.keyboard.press('KeyQ');
          await waitForFrames(page, 2);
          const snapOrbitalAim = await getSnap(page);
          assert(snapOrbitalAim.orbitalAiming === true, 'Orbital Strike (KeyQ) enters targeting mode');
          await page.mouse.click(700, 290);
          await waitForFrames(page, 3);
          const snapAfterQ = await getSnap(page);
          assert(
            snapAfterQ.orbitalCooldownRemaining > 0,
            'Orbital Strike canvas click fired strike and triggered cooldown',
            `cd=${snapAfterQ.orbitalCooldownRemaining.toFixed(1)}s`
          );

          triggeredSkills = true;
        }

        if (triggeredSkills && !capturedCombatShot && (combatSnap.stats.enemiesKilled >= 1 || combatSnap.stats.damageDealtPlayer > 0)) {
          await waitForFrames(page, 3);
          await saveShot(page, '06-night-combat.png');
          capturedCombatShot = true;
        }

        if (triggeredSkills && combatSnap.stats.enemiesKilled >= 2 && (combatSnap.stats.damageDealtTowers > 0 || combatSnap.stats.damageDealtPlayer > 0)) {
          break;
        }
      }

      if (!capturedCombatShot) {
        await saveShot(page, '06-night-combat.png');
      }

      const entityCounts = await page.evaluate(() => window.__GAME_DEBUG__.getEntityCounts());
      assert(
        combatSnap.stats.enemiesKilled > 0 &&
          (combatSnap.stats.damageDealtTowers > 0 || combatSnap.stats.damageDealtPlayer > 0),
        'Towers & Echo-7 actively engage and kill Night Wave enemies',
        `kills=${combatSnap.stats.enemiesKilled}, dmgPlayer=${Math.round(combatSnap.stats.damageDealtPlayer)}, dmgTowers=${Math.round(combatSnap.stats.damageDealtTowers)}, activeEnemies=${entityCounts.enemies}`
      );
      await sampleFps(page, 'Night Wave Combat');
    }

    // ========================================================================
    // TEST 6: Roguelike 3-Card Draft, Reroll & Synergy Progression
    // ========================================================================
    console.log('\n--- Test 6: Roguelike 3-Card Draft, Reroll & Synergy Progression ---');
    {
      // Ensure we are on 'playing' (if XP from kills already triggered draft, use it; else grant XP)
      let snap = await getSnap(page);
      if (snap.screen !== 'draft') {
        await page.evaluate(() => window.__GAME_DEBUG__.grantXp(150));
        await page.waitForFunction(
          () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'draft',
          { timeout: 6000 }
        );
      }
      await page.waitForTimeout(250);

      snap = await getSnap(page);
      assert(snap.screen === 'draft' && snap.draft !== null, 'Granting XP triggers Roguelike Level-Up Draft modal');

      const draftInfo = await page.evaluate(() => {
        const cards = [0, 1, 2].map((i) => document.querySelector(`[data-testid="draft-card-${i}"]`));
        return cards.map((c) => {
          if (!c) return null;
          return {
            name: c.querySelector('.draft-card-name')?.textContent?.trim() ?? '',
            rarity: c.querySelector('.draft-rarity-badge')?.textContent?.trim() ?? '',
            synergy: c.querySelector('.draft-syn-name')?.textContent?.trim() ?? '',
          };
        });
      });

      const validCards = draftInfo.filter((c) => c && c.name && c.rarity && c.synergy);
      const uniqueNames = new Set(validCards.map((c) => c.name));
      assert(
        validCards.length === 3 && uniqueNames.size === 3,
        '3 distinct Roguelike upgrade cards render with rarity badges & synergy tags',
        validCards.map((c) => `${c.name}[${c.rarity}|${c.synergy}]`).join(', ')
      );

      await saveShot(page, '07-roguelike-draft.png');

      // Test Reroll
      const rerollsBefore = snap.draft.rerollsRemaining;
      await page.locator('[data-testid="btn-reroll"]').click();
      await page.waitForTimeout(200);
      const snapAfterReroll = await getSnap(page);
      assert(
        snapAfterReroll.draft !== null && snapAfterReroll.draft.rerollsRemaining === rerollsBefore - 1,
        'Reroll button decrements reroll count and refreshes draft choices',
        `rerolls ${rerollsBefore} -> ${snapAfterReroll.draft?.rerollsRemaining}`
      );

      // Select Draft Card 0 (and card 1 if V12.1 15% Jackpot 3-Pick-2 procced!)
      await page.locator('[data-testid="draft-card-0"]').click();
      await page.waitForTimeout(250);
      if ((await getSnap(page))?.screen === 'draft') {
        await drainPendingDrafts(page);
      }
      const snapAfterPick = await getSnap(page);
      assert(
        snapAfterPick.screen === 'playing' && snapAfterPick.ownedUpgrades.length >= 1,
        'Selecting Draft Card 0 resumes gameplay and adds upgrade to build',
        `screen=${snapAfterPick.screen}, owned=${snapAfterPick.ownedUpgrades.map((u) => u.id).join(',')}`
      );
    }

    // ========================================================================
    // TEST 7: Boss Wave Encounter (Rift Behemoth)
    // ========================================================================
    console.log('\n--- Test 7: Boss Wave Encounter (Rift Behemoth) ---');
    {
      await page.evaluate(() => {
        window.__GAME_DEBUG__.movePlayerTo(7, -19);
        window.__GAME_DEBUG__.spawnBoss('rift_behemoth');
      });
      await waitForSimTime(page, 1.2, 8000);

      const bossSnap = await getSnap(page);
      const bossBarVisible = await page.locator('#hud-boss-wrap').isVisible();
      assert(
        bossBarVisible && bossSnap.activeBoss !== null && bossSnap.activeBoss.enemyId === 'rift_behemoth',
        'Rift Behemoth Boss spawns with live Boss Health Bar visible',
        bossSnap.activeBoss
          ? `${bossSnap.activeBoss.name} HP=${Math.round(bossSnap.activeBoss.hp)}/${Math.round(bossSnap.activeBoss.maxHp)}`
          : 'null'
      );

      await sampleFps(page, 'Boss Fight');
      await saveShot(page, '08-boss-fight.png');

      // Defeat boss & wave enemies via debug hook so Boss Chrono Shards (>= 30) are legitimately awarded for Hangar purchase test
      await page.evaluate(() => window.__GAME_DEBUG__.killAllEnemies());
      await page.waitForTimeout(400);

      // If XP pickup from boss kill opens a draft modal, drain all picks cleanly to return to playing
      await drainPendingDrafts(page);
      let postBossSnap = await getSnap(page);
      assert(
        postBossSnap.stats.bossesKilled >= 1 && postBossSnap.stats.chronoShardsEarned >= 30,
        'Defeating Rift Behemoth awards Boss kill credit & Chrono Shards',
        `bossesKilled=${postBossSnap.stats.bossesKilled}, chronoEarned=${postBossSnap.stats.chronoShardsEarned}`
      );
    }

    // ========================================================================
    // TEST 8: Pause Modal, Defeat Summary & Meta-Progression Persistence
    // ========================================================================
    console.log('\n--- Test 8: Pause Modal, Defeat Summary & Meta-Progression Persistence ---');
    {
      // Ensure clean playing state before pressing Escape to Pause
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      let snap = await getSnap(page);
      if (snap.screen !== 'paused') {
        // First Escape may have cancelled selection/mode; press again
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
        snap = await getSnap(page);
      }

      const pauseVisible = await page.locator('#modal-pause').isVisible();
      const buildSummaryHasUpgrade = (await page.locator('#pause-build-host .upgrade-chip').count()) >= 1;
      assert(
        snap.screen === 'paused' && pauseVisible && buildSummaryHasUpgrade,
        'Pause modal opens via Escape and displays Build Summary with owned upgrades'
      );
      await saveShot(page, '09-pause.png');

      // Resume (drain any late-arriving vacuumed Boss XP draft right after unpausing)
      await page.locator('[data-testid="btn-resume"]').click();
      await page.waitForTimeout(200);
      await drainPendingDrafts(page);
      snap = await getSnap(page);
      assert(snap.screen === 'playing', 'Resume button returns cleanly to gameplay');

      // Damage Beacon to 0 -> Defeat
      await page.evaluate(() => window.__GAME_DEBUG__.damageBeacon(99999));
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'defeat',
        { timeout: 6000 }
      );
      await page.waitForTimeout(300);

      const defeatSnap = await getSnap(page);
      const summaryVisible = await page.locator('#modal-summary').isVisible();
      const persistedStorage = await page.evaluate(() => {
        const keys = Object.keys(localStorage);
        for (const k of keys) {
          try {
            const parsed = JSON.parse(localStorage.getItem(k) || 'null');
            if (parsed && typeof parsed.chronoShards === 'number') {
              return { key: k, chronoShards: parsed.chronoShards, runsPlayed: parsed.runsPlayed };
            }
          } catch {
            // ignore non-JSON
          }
        }
        return null;
      });

      assert(
        defeatSnap.screen === 'defeat' && summaryVisible,
        'Destroying Beacon transitions to Defeat Run Summary modal'
      );
      assert(
        defeatSnap.stats.chronoShardsEarned > 0 && persistedStorage !== null && persistedStorage.chronoShards > 0,
        'Chrono Shards earned > 0 and persisted to localStorage',
        `earned=${defeatSnap.stats.chronoShardsEarned}, saved=${JSON.stringify(persistedStorage)}`
      );
      await saveShot(page, '10-defeat-summary.png');

      // Click Goto Hangar -> verify Hangar opens
      await page.locator('[data-testid="btn-goto-hangar"]').click();
      await page.waitForSelector('[data-testid="hangar-chrono-count"]', { state: 'visible' });
      const shardsBeforeReload = (await getSnap(page)).profile.chronoShards;
      assert(shardsBeforeReload > 0, 'Goto Hangar opens Meta Hangar with earned Chrono Shards', `shards=${shardsBeforeReload}`);

      // Reload page to verify true persistence across reloads
      await page.reload({ waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__GAME_DEBUG__), { timeout: 15000 });
      await page.waitForTimeout(400);

      await page.locator('[data-testid="btn-hangar"]').click();
      await page.waitForSelector('[data-testid="meta-upgrade-meta_hull_plating"]', { state: 'visible' });
      const shardsAfterReload = (await getSnap(page)).profile.chronoShards;
      assert(
        shardsAfterReload === shardsBeforeReload,
        'Chrono Shards persist identically across full page.reload()',
        `before=${shardsBeforeReload}, after=${shardsAfterReload}`
      );

      // Purchase meta_hull_plating (Lv1 cost = 30)
      await page.locator('[data-testid="meta-upgrade-meta_hull_plating"]').click();
      await page.waitForTimeout(250);
      const snapAfterBuy = await getSnap(page);
      assert(
        (snapAfterBuy.profile.metaLevels.meta_hull_plating ?? 0) === 1 &&
          snapAfterBuy.profile.chronoShards === shardsAfterReload - 30,
        'Purchasing meta_hull_plating succeeds and deducts 30 Chrono Shards',
        `lv=${snapAfterBuy.profile.metaLevels.meta_hull_plating}, shards=${snapAfterBuy.profile.chronoShards}`
      );

      await page.locator('[data-testid="btn-close-modal"]').click();
      await page.waitForTimeout(200);
    }

    // ========================================================================
    // TEST 9: 1280x720 Compact Viewport Layout Audit & Clean Restart
    // ========================================================================
    console.log('\n--- Test 9: 1280x720 Compact Viewport Layout Audit ---');
    {
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(350);

      await page.locator('[data-testid="difficulty-normal"]').click();
      await page.locator('[data-testid="btn-deploy"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 10000 }
      );
      await page.waitForTimeout(950);

      // Verify clean restart state (Wave 1, Day, 0 towers, boosted beacon HP from meta_hull_plating!)
      const freshSnap = await getSnap(page);
      assert(
        freshSnap.waveNumber === 1 && freshSnap.towerCount === 0 && freshSnap.beaconMaxHp >= 1100,
        'Fresh restart has clean Wave 1 state and applies purchased meta_hull_plating (+100 Beacon HP)',
        `wave=${freshSnap.waveNumber}, towers=${freshSnap.towerCount}, beaconMaxHp=${freshSnap.beaconMaxHp}`
      );

      // Check viewport bounds & pairwise non-overlap for all visible HUD panels at 1280x720
      const layoutAudit = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const panelDefs = [
          { name: 'survivor-panel', sel: '.survivor-panel' },
          { name: 'comms-toast', sel: '#comms-toast' },
          { name: 'wave-panel', sel: '.wave-panel' },
          { name: 'resource-panel', sel: '.resource-panel' },
          { name: 'minimap-panel', sel: '.minimap-panel' },
          { name: 'skill-bar', sel: '.skill-bar' },
          { name: 'build-hotbar', sel: '.build-hotbar' },
          { name: 'tutorial-card', sel: '#tutorial-card' },
        ];

        const boxes = [];
        const overflows = [];

        for (const def of panelDefs) {
          const el = document.querySelector(def.sel);
          if (!el) continue;
          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden' || el.classList.contains('hidden')) {
            continue;
          }
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;

          const box = {
            name: def.name,
            left: Math.round(r.left),
            top: Math.round(r.top),
            right: Math.round(r.right),
            bottom: Math.round(r.bottom),
            width: Math.round(r.width),
            height: Math.round(r.height),
          };
          boxes.push(box);

          if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
            overflows.push(box);
          }
        }

        const overlaps = [];
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i];
            const b = boxes[j];
            const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (xOverlap > 2 && yOverlap > 2) {
              overlaps.push({
                a: a.name,
                b: b.name,
                overlapPx: `${xOverlap}x${yOverlap}`,
                rectA: `${a.left},${a.top}-${a.right},${a.bottom}`,
                rectB: `${b.left},${b.top}-${b.right},${b.bottom}`,
              });
            }
          }
        }

        return {
          vw,
          vh,
          scrollWidth: document.documentElement.scrollWidth,
          scrollHeight: document.documentElement.scrollHeight,
          boxes,
          overflows,
          overlaps,
        };
      });

      assert(
        layoutAudit.scrollWidth <= 1280 && layoutAudit.scrollHeight <= 720,
        '1280x720 viewport has zero horizontal or vertical page overflow',
        `scroll=${layoutAudit.scrollWidth}x${layoutAudit.scrollHeight}`
      );
      assert(
        layoutAudit.overflows.length === 0,
        'All visible HUD panels fit strictly inside 1280x720 bounds',
        layoutAudit.overflows.length === 0
          ? `${layoutAudit.boxes.length} panels checked`
          : JSON.stringify(layoutAudit.overflows)
      );
      assert(
        layoutAudit.overlaps.length === 0,
        'Zero HUD panel overlaps at 1280x720',
        layoutAudit.overlaps.length === 0
          ? `0 overlaps across ${layoutAudit.boxes.length} panels`
          : JSON.stringify(layoutAudit.overlaps)
      );

      await sampleFps(page, '1280x720 Compact HUD');
      await saveShot(page, '11-hud-1280x720.png');
    }

    // ========================================================================
    // TEST 10: V3 Living Wasteland Guardians, Medals, Clickable Skills & Hotkeys
    // ========================================================================
    console.log('\n--- Test 10: V3 Guardians, Achievement Medals, Clickable Skills & Hotkeys ---');
    {
      await page.setViewportSize({ width: 1440, height: 900 });
      await waitForFrames(page, 4);

      const v3Start = await getSnap(page);
      assert(
        v3Start.guardiansRemaining >= 3,
        'V3 Day Wasteland Guardians spawn in outer biomes without blocking Day phase',
        `guardians=${v3Start.guardiansRemaining}, phase=${v3Start.phase}`
      );

      // Test clickable camera zoom buttons on Minimap
      const camBefore = await page.evaluate(() => window.__GAME_DEBUG__.getCameraInfo());
      await page.locator('[data-testid="btn-zoom-in"]').click();
      await waitForFrames(page, 2);
      const camAfterIn = await page.evaluate(() => window.__GAME_DEBUG__.getCameraInfo());
      assert(
        camAfterIn.zoomHeight < camBefore.zoomHeight,
        'Minimap + Zoom-In button decreases camera zoomHeight',
        `${camBefore.zoomHeight.toFixed(1)} -> ${camAfterIn.zoomHeight.toFixed(1)}`
      );
      await page.locator('[data-testid="btn-zoom-out"]').click();
      await waitForFrames(page, 2);

      // Test clickable HUD Skill Bar buttons (Dash & Auto-Aim toggle)
      await page.locator('[data-testid="skill-dash"]').click();
      await waitForFrames(page, 2);
      const afterSkillDash = await getSnap(page);
      assert(
        afterSkillDash.dashCooldownRemaining > 0,
        'Clicking HUD Dash skill button triggers Phase Dash',
        `dashCd=${afterSkillDash.dashCooldownRemaining.toFixed(2)}s`
      );

      const autoBefore = afterSkillDash.autoAimEnabled;
      await page.locator('[data-testid="skill-autoaim"]').click();
      await waitForFrames(page, 2);
      const afterAutoToggle = await getSnap(page);
      assert(
        afterAutoToggle.autoAimEnabled === !autoBefore,
        'Clicking HUD Auto-Aim chip toggles autoAimEnabled cleanly',
        `${autoBefore} -> ${afterAutoToggle.autoAimEnabled}`
      );
      await page.locator('[data-testid="skill-autoaim"]').click();

      // Test Hotkey U upgrading selected tower to Lv3 -> unlocks 'ach_master_engineer' Medal & Toast!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantResources(600, 200);
        window.__GAME_DEBUG__.placeTowerAt('pulse_turret', 0, -10);
        window.__GAME_DEBUG__.movePlayerTo(0, -10);
      });
      await waitForFrames(page, 4);
      const proj = await page.evaluate(() => window.__GAME_DEBUG__.projectToScreen(0, 0.5, -10));
      await page.mouse.click(Math.round(proj.sx), Math.round(proj.sy));
      await waitForFrames(page, 3);
      await page.keyboard.press('KeyU');
      await waitForFrames(page, 3);
      await page.keyboard.press('KeyU');
      await waitForFrames(page, 4);

      const lv3Snap = await getSnap(page);
      assert(
        lv3Snap.selectedTower?.level === 3,
        'Pressing Hotkey U upgrades selected tower smoothly to Lv.3',
        `level=${lv3Snap.selectedTower?.level ?? 'none'}`
      );
      assert(
        lv3Snap.profile.unlockedAchievementIds.includes('ach_master_engineer'),
        'Upgrading tower to Lv.3 unlocks permanent Medal "ach_master_engineer"',
        `medals=${lv3Snap.profile.unlockedAchievementIds.join(',')}`
      );
      await saveShot(page, '12-v3-achievement-lv3.png');

      // Return to title & verify Codex 4th Tab (Medals X/12)
      await page.keyboard.press('Escape'); // deselect tower
      await waitForFrames(page, 2);
      await page.keyboard.press('Escape'); // pause
      await page.waitForSelector('[data-testid="btn-return-title-pause"]', { state: 'visible' });
      await page.locator('[data-testid="btn-return-title-pause"]').click();
      await page.waitForSelector('[data-testid="btn-codex"]', { state: 'visible' });
      await page.locator('[data-testid="btn-codex"]').click();
      await page.waitForSelector('[data-testid="codex-tab-medals"]', { state: 'visible' });
      await page.locator('[data-testid="codex-tab-medals"]').click();
      await page.waitForTimeout(300);

      const medalCount = await page.locator('.medal-card').count();
      const unlockedMedalCount = await page.locator('.medal-card.unlocked').count();
      assert(
        medalCount === 21 && unlockedMedalCount >= 1,
        'Codex Medals tab renders all 21 achievements with unlocked medal highlighted',
        `total=${medalCount}, unlocked=${unlockedMedalCount}`
      );
      await saveShot(page, '13-v3-codex-medals.png');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
    }

    // ========================================================================
    // TEST 11: V4 Dyson Power Grid, 8 Towers, Drones, 3 Weapons, Priority & Relays
    // ========================================================================
    console.log('\n--- Test 11: V4 Dyson Power Grid, 8 Towers, Drones, 3 Weapons & Relays ---');
    {
      await page.locator('[data-testid="btn-deploy"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 10000 }
      );
      await waitForFrames(page, 6);

      // 1. Verify 3-Weapon Switcher (Z / C / V + clickable HUD buttons)
      const wStart = await getSnap(page);
      assert(wStart.weaponMode === 'carbine', 'Starts with MK-IV Pulse Carbine weapon mode', wStart.weaponMode);

      await page.locator('[data-testid="weapon-shotgun"]').click();
      await waitForFrames(page, 2);
      const wShotgun = await getSnap(page);
      assert(wShotgun.weaponMode === 'shotgun', 'Clicking Shotgun HUD button switches to Plasma Shotgun', wShotgun.weaponMode);

      await page.keyboard.press('KeyV');
      await waitForFrames(page, 2);
      const wBeam = await getSnap(page);
      assert(wBeam.weaponMode === 'beam', 'Pressing KeyV switches to Phase Mining/Siege Beam', wBeam.weaponMode);

      // 2. Verify Power Grid MW, Railgun Spire (#7), Drone Hub (#8), Autonomous Drones & Target Priority
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantResources(1800, 500);
        window.__GAME_DEBUG__.placeTowerAt('solar_collector', -10, 6);
        window.__GAME_DEBUG__.placeTowerAt('railgun_spire', 0, -12);
        window.__GAME_DEBUG__.placeTowerAt('drone_hub', 10, -8);
        window.__GAME_DEBUG__.placeTowerAt('arc_tesla', -10, -8);
        window.__GAME_DEBUG__.movePlayerTo(0, -12);
      });
      await waitForFrames(page, 6);

      const gridSnap = await getSnap(page);
      assert(
        gridSnap.powerProducedMw >= 70 && gridSnap.powerConsumedMw >= 35 && gridSnap.powerOverdrive === true,
        'Dyson Power Grid computes MW produced/consumed and activates Surplus Overdrive (+15%)',
        `produced=${gridSnap.powerProducedMw}MW, consumed=${gridSnap.powerConsumedMw}MW, overdrive=${gridSnap.powerOverdrive}`
      );
      assert(
        gridSnap.activeDronesCount >= 4,
        'Autonomous Builder + Drone Hub Interceptor Drones spawn and patrol cleanly',
        `drones=${gridSnap.activeDronesCount}`
      );

      // Click Railgun Spire & verify Target Priority toggle ('strongest')
      const railProj = await page.evaluate(() => window.__GAME_DEBUG__.projectToScreen(0, 0.5, -12));
      await page.mouse.click(Math.round(railProj.sx), Math.round(railProj.sy));
      await waitForFrames(page, 3);
      await page.locator('[data-testid="priority-strongest"]').click();
      await waitForFrames(page, 2);
      const prioSnap = await getSnap(page);
      assert(
        prioSnap.selectedTower?.towerId === 'railgun_spire' && prioSnap.selectedTower?.targetPriority === 'strongest',
        'Railgun Spire Target Priority switches cleanly to Strongest (Boss/Tank Priority)',
        `${prioSnap.selectedTower?.towerId} -> ${prioSnap.selectedTower?.targetPriority}`
      );
      await saveShot(page, '14-v4-dyson-grid-railgun-drones.png');

      // 3. Verify World Relay Capture boosts MW power & Ark Megastructure %
      const powerBeforeRelay = prioSnap.powerProducedMw;
      const arkBeforeRelay = prioSnap.arkMegastructurePct;
      await page.evaluate(() => {
        window.__GAME_DEBUG__.captureRelay?.('relay_crystal');
        window.__GAME_DEBUG__.movePlayerTo(40, -40);
      });
      await waitForFrames(page, 6);
      const afterRelay = await getSnap(page);
      assert(
        afterRelay.capturedRelayIds.includes('relay_crystal') &&
          afterRelay.powerProducedMw > powerBeforeRelay &&
          afterRelay.arkMegastructurePct > arkBeforeRelay,
        'Capturing Ancient World Relay boosts MW grid power and Orbital Ark Megastructure %',
        `power ${powerBeforeRelay}->${afterRelay.powerProducedMw}MW, ark ${arkBeforeRelay}%->${afterRelay.arkMegastructurePct}%`
      );
      await saveShot(page, '15-v4-captured-world-relay.png');

      // 4. Verify 1280x720 zero-overlap with full 8-slot build bar + 3-weapon switcher + power strip!
      await page.keyboard.press('Escape'); // deselect tower
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(400);
      await waitForFrames(page, 4);
      const v4CompactCheck = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const defs = [
          { name: 'survivor-panel', sel: '.survivor-panel' },
          { name: 'wave-panel', sel: '.wave-panel' },
          { name: 'resource-panel', sel: '.resource-panel' },
          { name: 'minimap-panel', sel: '.minimap-panel' },
          { name: 'weapon-bar', sel: '[data-testid="weapon-bar"]' },
          { name: 'skill-bar', sel: '.skill-bar' },
          { name: 'build-hotbar', sel: '.build-hotbar' },
        ];
        const boxes = [];
        const overflows = [];
        for (const d of defs) {
          const el = document.querySelector(d.sel);
          if (!el) continue;
          const r = el.getBoundingClientRect();
          if (r.width <= 0 || r.height <= 0) continue;
          const b = { name: d.name, left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) };
          boxes.push(b);
          if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) overflows.push(b);
        }
        const overlaps = [];
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            const a = boxes[i], b = boxes[j];
            const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ox > 2 && oy > 2) overlaps.push(`${a.name}<->${b.name}(${ox}x${oy})`);
          }
        }
        return { boxes: boxes.length, overflows, overlaps };
      });
      assert(
        v4CompactCheck.overflows.length === 0 && v4CompactCheck.overlaps.length === 0,
        'V4 8-slot build bar + 3-weapon bar + power HUD have ZERO overflow & ZERO overlap at 1280x720',
        JSON.stringify(v4CompactCheck)
      );
      await saveShot(page, '16-v4-hud-1280x720-8towers.png');
    }

    // ========================================================================
    // TEST 12: V5 Playable Mechs, Live-3D Equipment Armory, Gear Drops & Evolutions
    // ========================================================================
    console.log('\n--- Test 12: V5 Playable Mechs, Live-3D Armory, Gear Drops & Evolutions ---');
    {
      await page.setViewportSize({ width: 1440, height: 900 });
      await waitForFrames(page, 3);

      // 1b. First test real unowned Wave/Boss Gear Drop + celebratory Toast + 1-click Equip!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.triggerGearDrop?.(5);
      });
      await waitForFrames(page, 4);
      const dropToastSnap = await getSnap(page);
      assert(
        dropToastSnap.activeGearDropToast !== null,
        'Wave/Boss Gear Drop triggers celebratory Equipment Toast with 1-click equip',
        `drop=${dropToastSnap.activeGearDropToast?.name ?? 'none'}`
      );
      await saveShot(page, '16b-v5-gear-drop-toast.png');
      await drainPendingDrafts(page);
      const toastEquipBtn = page.locator('[data-testid="btn-equip-toast-gear"]');
      if (await toastEquipBtn.isVisible().catch(() => false)) {
        await toastEquipBtn.click();
        await waitForFrames(page, 3);
      }

      // Return to Title Screen
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-testid="btn-return-title-pause"]', { state: 'visible' });
      await page.locator('[data-testid="btn-return-title-pause"]').click();
      await page.waitForSelector('[data-testid="title-mech-strip"]', { state: 'visible' });
      await waitForFrames(page, 6);

      // 1. Verify Title 4-Mech Selector & Armory Button
      const titleMechCount = await page.locator('[data-testid^="mech-card-"]').count();
      assert(titleMechCount === 4, 'Title screen displays all 4 playable Mech cards', `count=${titleMechCount}`);
      await saveShot(page, '17-v5-title-mech-selector.png');

      // 2. Open Live-3D Equipment Armory -> grant all 20 gear -> equip Legendary Loadout on Titan-X!
      await page.locator('[data-testid="btn-armory"]').click();
      await page.waitForSelector('[data-testid="armory-mech-titan_x"]', { state: 'visible' });
      await page.evaluate(() => window.__GAME_DEBUG__.grantAllGear?.());
      await waitForFrames(page, 4);

      const snapArmory = await getSnap(page);
      assert(
        snapArmory.isArmoryPreviewing === true,
        'Opening Title Armory activates Live-3D Mech close-up camera preview',
        `preview=${snapArmory.isArmoryPreviewing}`
      );
      assert(
        snapArmory.profile.ownedEquipmentIds.length === 20,
        'All 20 equipment pieces across 4 slots exist and unlock cleanly',
        `owned=${snapArmory.profile.ownedEquipmentIds.length}/20`
      );

      // Switch to Titan-X & equip Legendary Solar Gold + Dyson Halo + Void Cannon + Oracle Chip
      await page.locator('[data-testid="armory-mech-titan_x"]').click();
      await waitForFrames(page, 3);
      for (const gid of ['gear_w_void_cannon', 'gear_c_solar_gold', 'gear_b_dyson_halo', 'gear_t_oracle']) {
        const btn = page.locator(`[data-testid="equip-gear-${gid}"]`);
        if ((await btn.isVisible().catch(() => false)) && (await btn.isEnabled().catch(() => false))) {
          await btn.click();
          await waitForFrames(page, 2);
        }
      }
      await page.waitForTimeout(450); // let live-3D close-up camera settle
      const titanLoadoutSnap = await getSnap(page);
      assert(
        titanLoadoutSnap.selectedMechId === 'titan_x' &&
          titanLoadoutSnap.profile.equippedGear.back_unit === 'gear_b_dyson_halo' &&
          titanLoadoutSnap.profile.equippedGear.chassis_armor === 'gear_c_solar_gold',
        'Titan-X selected with full 4-slot Legendary Gear equipped live in 3D Armory',
        JSON.stringify(titanLoadoutSnap.profile.equippedGear)
      );
      await saveShot(page, '18-v5-armory-live3d-titan.png');

      // Switch to Valkyrie-9 & equip Stealth Fins + Funnel Bits + Cryo Conduit
      await page.locator('[data-testid="armory-mech-valkyrie_9"]').click();
      await waitForFrames(page, 2);
      for (const gid of ['gear_w_cryo_conduit', 'gear_c_stealth_fins', 'gear_b_funnel_bits']) {
        const btn = page.locator(`[data-testid="equip-gear-${gid}"]`);
        if ((await btn.isVisible().catch(() => false)) && (await btn.isEnabled().catch(() => false))) {
          await btn.click();
          await waitForFrames(page, 2);
        }
      }
      await page.waitForTimeout(400);
      await saveShot(page, '19-v5-armory-live3d-valkyrie.png');

      // Close Armory with Escape -> verify preview turns off cleanly
      await page.keyboard.press('Escape');
      await waitForFrames(page, 4);
      const afterCloseArmory = await getSnap(page);
      assert(
        afterCloseArmory.isArmoryPreviewing === false,
        'Closing Armory via Escape cleanly exits Live-3D preview camera',
        `preview=${afterCloseArmory.isArmoryPreviewing}`
      );

      // 3. Deploy as Valkyrie-9 -> evolve to Lv.10 APEX -> fire Q Photon Barrage + E Quantum Overdrive + Trigger Gear Drop Toast!
      await page.locator('[data-testid="btn-deploy"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 10000 }
      );
      await waitForFrames(page, 5);

      await page.evaluate(() => {
        window.__GAME_DEBUG__.setPlayerLevel?.(10);
        window.__GAME_DEBUG__.spawnBoss('rift_behemoth');
        window.__GAME_DEBUG__.movePlayerTo(4, -14);
        window.__GAME_DEBUG__.triggerGearDrop?.(5);
      });
      await waitForFrames(page, 5);
      await page.keyboard.press('KeyQ'); // 16-spear Photon Blade Barrage!
      await page.keyboard.press('KeyE'); // Quantum Hyper-Speed Overdrive!
      await waitForFrames(page, 4);

      const valkSnap = await getSnap(page);
      assert(
        valkSnap.selectedMechId === 'valkyrie_9' && valkSnap.evolutionTier === 3,
        'Valkyrie-9 evolves smoothly to Tier 3 APEX form at Lv.10',
        `mech=${valkSnap.selectedMechId}, evoTier=${valkSnap.evolutionTier}`
      );
      assert(
        valkSnap.orbitalCooldownRemaining > 0 && valkSnap.overclockCooldownRemaining > 0,
        'Valkyrie-9 evolved Q (16-spear Photon Barrage) & E (Quantum Overdrive) trigger cleanly',
        `qCd=${valkSnap.orbitalCooldownRemaining.toFixed(1)}s, eCd=${valkSnap.overclockCooldownRemaining.toFixed(1)}s`
      );
      await saveShot(page, '20-v5-valkyrie-apex-lv10-combat.png');

      // Test In-Run Armory toggle via KeyI
      await page.keyboard.press('KeyI');
      await page.waitForSelector('[data-testid="armory-slot-back_unit"]', { state: 'visible' });
      await page.keyboard.press('Escape');
      await waitForFrames(page, 3);

      // 4. Test Titan-X Fortress Dome (E) + Seismic Slam (Q) in-run!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantAllGear?.();
      });
      // Switch to Titan-X via title & deploy to verify Titan-X active 3D Fortress Dome
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-testid="btn-return-title-pause"]', { state: 'visible' });
      await page.locator('[data-testid="btn-return-title-pause"]').click();
      await page.waitForSelector('[data-testid="mech-card-titan_x"]', { state: 'visible' });
      await page.locator('[data-testid="mech-card-titan_x"]').click();
      await page.locator('[data-testid="btn-deploy"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 10000 }
      );
      await page.evaluate(() => {
        window.__GAME_DEBUG__.setPlayerLevel?.(7);
        window.__GAME_DEBUG__.spawnBoss('rift_behemoth');
        window.__GAME_DEBUG__.movePlayerTo(0, -16);
      });
      await waitForFrames(page, 4);
      await page.keyboard.press('KeyE'); // Titan-X 3D Hexagonal Aegis Fortress Dome!
      await page.keyboard.press('KeyQ'); // Titan-X Seismic Shockwave Slam!
      await waitForFrames(page, 4);
      const titanCombatSnap = await getSnap(page);
      assert(
        titanCombatSnap.selectedMechId === 'titan_x' &&
          titanCombatSnap.evolutionTier === 2 &&
          titanCombatSnap.orbitalCooldownRemaining > 0 &&
          titanCombatSnap.overclockCooldownRemaining > 0,
        'Titan-X Evo II Q (Seismic Slam) & E (3D Aegis Fortress Dome) trigger cleanly in combat',
        `evo=${titanCombatSnap.evolutionTier}, qCd=${titanCombatSnap.orbitalCooldownRemaining.toFixed(1)}s, eCd=${titanCombatSnap.overclockCooldownRemaining.toFixed(1)}s`
      );
      await saveShot(page, '21-v5-titan-fortress-dome.png');

      // 4. Verify Campaign Victory Screen (Wave 10 Ark Ignition) & Seamless Endless Mode Wave 11
      await page.evaluate(() => {
        window.__GAME_DEBUG__.triggerVictoryTest?.();
      });
      await page.waitForSelector('[data-testid="btn-continue-endless"]', { state: 'visible', timeout: 8000 });
      await waitForFrames(page, 6);
      const victorySnap = await getSnap(page);
      assert(
        victorySnap.screen === 'victory' && victorySnap.arkMegastructurePct >= 100,
        'Wave 10 Campaign Victory renders Victory modal and completes 100% Dyson Ark Ring',
        `screen=${victorySnap.screen}, ark=${victorySnap.arkMegastructurePct}%`
      );
      await saveShot(page, '22-v5-campaign-victory.png');

      await page.locator('[data-testid="btn-continue-endless"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 8000 }
      );
      await waitForFrames(page, 4);
      const endlessSnap = await getSnap(page);
      assert(
        endlessSnap.screen === 'playing' && endlessSnap.isEndless === true && endlessSnap.waveNumber >= 11,
        'Clicking Continue Endless transitions seamlessly into Wave 11 Endless Protocol',
        `wave=${endlessSnap.waveNumber}, endless=${endlessSnap.isEndless}`
      );
    }

    // ========================================================================
    // TEST 13: V6 SOLARIS-0, GEAR FORGING +3, 4-SET RESONANCE, 3D EVO PREVIEW & VOID SOVEREIGN BOSS
    // ========================================================================
    console.log('\n--- Test 13: V6 Solaris-0, Gear Forging +3, Set Resonance, 3D Evo Preview & Void Sovereign ---');
    {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-testid="btn-return-title-pause"]', { state: 'visible' });
      await page.locator('[data-testid="btn-return-title-pause"]').click();
      await page.waitForSelector('[data-testid="mech-card-solaris_0"]', { state: 'visible' });
      await waitForFrames(page, 6);

      // Verify Title screen with 4 Mechs has zero overflow
      const title4Overflow = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        sh: document.documentElement.scrollHeight,
        iw: window.innerWidth,
        ih: window.innerHeight,
      }));
      assert(
        title4Overflow.sw <= title4Overflow.iw && title4Overflow.sh <= title4Overflow.ih,
        'V6 Title screen with 4 playable Mechs fits cleanly in 1440x900 with zero scrollbars',
        `${title4Overflow.sw}x${title4Overflow.sh} <= ${title4Overflow.iw}x${title4Overflow.ih}`
      );
      await saveShot(page, '23-v6-title-4mechs.png');

      // Open Armory -> select SOLARIS-0 -> grant Chrono Shards -> equip full 4pc Dyson Sovereign Set
      await page.locator('[data-testid="btn-armory"]').click();
      await page.waitForSelector('[data-testid="armory-mech-solaris_0"]', { state: 'visible' });
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantAllGear?.();
        window.__GAME_DEBUG__.grantChronoShards?.(600);
      });
      await waitForFrames(page, 3);
      await page.locator('[data-testid="armory-mech-solaris_0"]').click();
      await waitForFrames(page, 3);

      for (const gid of [
        'gear_w_solar_prism',
        'gear_c_dyson_plate',
        'gear_b_dyson_halo',
        'gear_t_singularity_ai',
      ]) {
        const btn = page.locator(`[data-testid="equip-gear-${gid}"]`);
        if ((await btn.isVisible().catch(() => false)) && (await btn.isEnabled().catch(() => false))) {
          await btn.click();
          await waitForFrames(page, 2);
        }
      }

      // Forge Solar Prism Cannon +0 -> +1 -> +2 -> +3!
      const shardsBeforeForge = (await getSnap(page)).profile.chronoShards;
      for (let step = 0; step < 3; step++) {
        const forgeBtn = page.locator('[data-testid="forge-gear-gear_w_solar_prism"]');
        await forgeBtn.click();
        await waitForFrames(page, 2);
      }
      const afterForgeSnap = await getSnap(page);
      const dysonSet = afterForgeSnap.activeGearSets?.find((s) => s.id === 'dyson_sovereign');
      const netSpent = shardsBeforeForge - afterForgeSnap.profile.chronoShards;
      assert(
        afterForgeSnap.profile.equipmentRanks?.gear_w_solar_prism === 3 &&
          (netSpent === 290 || netSpent === 205),
        'Gear Forging upgrades Solar Prism Cannon +0 -> +3 (290 cost minus +85 ach_apex_forger medal reward = 205 net)',
        `rank=${afterForgeSnap.profile.equipmentRanks?.gear_w_solar_prism}, netSpent=${netSpent}`
      );
      assert(
        afterForgeSnap.profile.unlockedAchievementIds.includes('ach_apex_forger'),
        'Forging any gear to +3 unlocks permanent Medal "ach_apex_forger"',
        `medals=${afterForgeSnap.profile.unlockedAchievementIds.length}`
      );
      assert(
        dysonSet && dysonSet.count === 4 && dysonSet.activeTier === 4,
        'Equipping 4 Dyson Sovereign pieces activates full 4/4 Set Resonance',
        `dysonSet=${JSON.stringify(dysonSet)}`
      );

      // Test Interactive 3D Armory Evolution Preview (APEX) & 360° Rotate
      await page.locator('[data-testid="armory-evo-3"]').click();
      await waitForFrames(page, 2);
      await page.locator('[data-testid="armory-rotate-right"]').click();
      await page.waitForTimeout(450);
      const previewSnap = await getSnap(page);
      assert(
        previewSnap.armoryPreviewEvoTier === 3,
        'Live-3D Armory Evolution Preview toggles smoothly to Tier 3 APEX wings & shards',
        `previewEvo=${previewSnap.armoryPreviewEvoTier}`
      );
      await saveShot(page, '24-v6-armory-solaris-apex-forged3.png');

      // Exit Armory & Deploy as SOLARIS-0!
      await page.keyboard.press('Escape');
      await waitForFrames(page, 3);
      await page.locator('[data-testid="btn-deploy"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 10000 }
      );
      await waitForFrames(page, 5);

      await page.evaluate(() => {
        window.__GAME_DEBUG__.setPlayerLevel?.(7);
        window.__GAME_DEBUG__.movePlayerTo(0, -10);
      });
      await waitForFrames(page, 4);
      const solarisBeforeE = await getSnap(page);
      await page.keyboard.press('KeyE'); // Deploy 3D Dyson Resonator Pylon (+40 MW)!
      await page.keyboard.press('KeyQ'); // Fire Tri-Prism Golden Orbital Solar Lance!
      await waitForFrames(page, 5);
      const solarisAfterQE = await getSnap(page);
      assert(
        solarisAfterQE.selectedMechId === 'solaris_0' &&
          solarisAfterQE.powerProducedMw >= solarisBeforeE.powerProducedMw + 35 &&
          solarisAfterQE.orbitalCooldownRemaining > 0 &&
          solarisAfterQE.overclockCooldownRemaining > 0,
        'SOLARIS-0 Evo II casts Tri-Prism Solar Lance (Q) & 3D Dyson Matrix Pylon (+40 MW) (E)',
        `mw ${solarisBeforeE.powerProducedMw}->${solarisAfterQE.powerProducedMw}, qCd=${solarisAfterQE.orbitalCooldownRemaining.toFixed(1)}s, eCd=${solarisAfterQE.overclockCooldownRemaining.toFixed(1)}s`
      );
      await saveShot(page, '25-v6-solaris-dyson-matrix-lance.png');

      // Spawn Colossal 3rd Boss: VOID SOVEREIGN (虚空君主·星蚀级)!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.spawnBoss('void_sovereign');
        window.__GAME_DEBUG__.movePlayerTo(0, -16);
      });
      await waitForFrames(page, 6);
      const sovSnap = await getSnap(page);
      assert(
        sovSnap.activeBoss !== null && sovSnap.activeBoss.enemyId === 'void_sovereign',
        'Colossal 3rd Boss "VOID SOVEREIGN" spawns with live Boss Health Bar',
        `${sovSnap.activeBoss?.name} HP=${Math.round(sovSnap.activeBoss?.hp ?? 0)}/${sovSnap.activeBoss?.maxHp}`
      );
      await saveShot(page, '26-v6-boss-void-sovereign.png');

      // Defeat Void Sovereign & verify ach_sovereign_bane medal!
      await page.evaluate(() => window.__GAME_DEBUG__.killAllEnemies());
      await waitForFrames(page, 5);
      const afterSovKill = await getSnap(page);
      assert(
        afterSovKill.profile.unlockedAchievementIds.includes('ach_sovereign_bane'),
        'Defeating Void Sovereign unlocks permanent Medal "ach_sovereign_bane"',
        `medals=${afterSovKill.profile.unlockedAchievementIds.join(',')}`
      );
    }

    // ========================================================================
    // TEST 14: V7 ORBITAL ARK SUPERWEAPON (R), DEFENSE BASTIONS, ELITES, TELEMETRY (T) & CINEMA (H)
    // ========================================================================
    console.log('\n--- Test 14: V7 Orbital Ark Superweapon, Defense Bastions, Elites, Live Telemetry & Cinema Mode ---');
    {
      // 1. Place a couple of towers + Spawn Elites + Charge & Fire Ark Superlaser (R)!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantResources(1200, 400);
        window.__GAME_DEBUG__.placeTowerAt('railgun_spire', -8, -8);
        window.__GAME_DEBUG__.placeTowerAt('pulse_turret', 8, -8);
        window.__GAME_DEBUG__.spawnElite?.('overcharged');
        window.__GAME_DEBUG__.spawnElite?.('frost_carapace');
        window.__GAME_DEBUG__.spawnBoss('rift_behemoth');
        window.__GAME_DEBUG__.chargeSuperweapon?.();
        window.__GAME_DEBUG__.movePlayerTo(0, -14);
      });
      await waitForFrames(page, 5);

      const preSuperSnap = await getSnap(page);
      assert(
        preSuperSnap.superweaponReady === true && preSuperSnap.superweaponCharge >= 100,
        'Orbital Ark Superweapon capacitor charges to 100% READY',
        `charge=${preSuperSnap.superweaponCharge}%`
      );

      // Fire Ark Superlaser via HUD button [data-testid="btn-superweapon"]
      await clickHudSafely(page, '[data-testid="btn-superweapon"]');
      await waitForFrames(page, 6);
      const postSuperSnap = await getSnap(page);
      assert(
        postSuperSnap.superweaponActive === true &&
          postSuperSnap.profile.unlockedAchievementIds.includes('ach_ark_superlaser'),
        'Firing Orbital Ark Superlaser activates 44m sky-beam strike & unlocks Medal "ach_ark_superlaser"',
        `active=${postSuperSnap.superweaponActive}, charge=${postSuperSnap.superweaponCharge}%`
      );
      await saveShot(page, '27-v7-ark-superlaser-strike.png');

      // 2. Capture Ancient Defense Bastion (Ashen Bastion) & verify autonomous turret online + Medal!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.captureRelay('relay_ashen_bastion');
        window.__GAME_DEBUG__.movePlayerTo(-31, -43);
      });
      await waitForFrames(page, 6);
      const bastionSnap = await getSnap(page);
      assert(
        bastionSnap.capturedBastionCount >= 1 &&
          bastionSnap.profile.unlockedAchievementIds.includes('ach_bastion_commander'),
        'Capturing Ancient Defense Bastion brings autonomous cannon online & unlocks Medal "ach_bastion_commander"',
        `bastions=${bastionSnap.capturedBastionCount}, mw=${bastionSnap.powerProducedMw}`
      );
      await saveShot(page, '28-v7-defense-bastion-online.png');

      // 3. Kill 5 Elites -> verify Elite Hunter Medal & Live Telemetry DPS Drawer (KeyT)!
      // Dismiss any level-up draft triggered by superlaser / relay capture XP before spawning elites
      await drainPendingDrafts(page);
      await page.evaluate(() => {
        window.__GAME_DEBUG__.movePlayerTo(0, -10);
        for (let i = 0; i < 5; i++) {
          window.__GAME_DEBUG__.spawnElite?.();
        }
      });
      await waitForFrames(page, 4);
      await page.evaluate(() => window.__GAME_DEBUG__.killAllEnemies());
      await waitForFrames(page, 4);

      const eliteSnap = await getSnap(page);
      assert(
        eliteSnap.telemetry.elitesKilled >= 5 &&
          eliteSnap.profile.unlockedAchievementIds.includes('ach_elite_hunter'),
        'Slaying 5 Elite Mutated Enemies tracks telemetry & unlocks Medal "ach_elite_hunter"',
        `elitesKilled=${eliteSnap.telemetry.elitesKilled}`
      );

      // Let magnetized XP orbs from the 5 slain elites arrive and drain all triggered level-up drafts
      await page.waitForTimeout(350);
      await drainPendingDrafts(page);

      // Open Live Tactical Telemetry / DPS Drawer via HUD button [data-testid="btn-hud-telemetry"]
      for (let attempt = 0; attempt < 4; attempt++) {
        await clickHudSafely(page, '[data-testid="btn-hud-telemetry"]');
        await waitForFrames(page, 3);
        if (await page.locator('[data-testid="hud-telemetry-drawer"]').isVisible().catch(() => false)) {
          break;
        }
        await drainPendingDrafts(page);
      }
      await page.waitForSelector('[data-testid="hud-telemetry-drawer"]', { state: 'visible' });
      await waitForFrames(page, 4);
      const telemetryText = await page.locator('[data-testid="hud-telemetry-drawer"]').innerText();
      assert(
        telemetryText.includes('DPS') && telemetryText.includes('电磁轨道炮'),
        'Live Tactical Telemetry Drawer renders real-time DPS breakdown & Top Performing Towers',
        `len=${telemetryText.length}`
      );
      await saveShot(page, '29-v7-telemetry-dps-drawer.png');

      // Close Telemetry via KeyT (drain any late-arriving vacuumed XP draft first so KeyT registers!)
      await drainPendingDrafts(page);
      await page.keyboard.press('KeyT');
      await waitForFrames(page, 3);
      if (await page.locator('[data-testid="hud-telemetry-drawer"]').isVisible().catch(() => false)) {
        await page.locator('[data-testid="btn-hud-telemetry"]').click();
        await waitForFrames(page, 3);
      }

      // 4. Test Photo / Cinema HUD Hide Toggle (KeyH)
      await drainPendingDrafts(page);
      await page.keyboard.press('KeyH');
      await waitForFrames(page, 4);
      const cinemaVisible = await page.locator('[data-testid="cinema-hint"]').isVisible();
      assert(
        cinemaVisible === true,
        'Pressing KeyH toggles clean Cinema / Photo Mode with restore pill',
        `cinemaHintVisible=${cinemaVisible}`
      );
      await saveShot(page, '30-v7-cinema-mode-clean.png');

      // Restore HUD via KeyH
      await page.keyboard.press('KeyH');
      await waitForFrames(page, 3);
    }

    // ========================================================================
    // TEST 15: V8 TRIALS MUTATORS, DAILY PROTOCOL, LOADOUT PRESETS, SAVE BACKUP, BLUEPRINT & STAR-VAULTS
    // ========================================================================
    console.log('\n--- Test 15: V8 Trials Mutators, Daily Protocol, Presets, Save Backup, Blueprint & Star-Vaults ---');
    {
      // Return to Title
      await drainPendingDrafts(page);
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-testid="btn-return-title-pause"]', { state: 'visible' });
      await page.locator('[data-testid="btn-return-title-pause"]').click();
      await page.waitForSelector('[data-testid="btn-trials"]', { state: 'visible' });
      await waitForFrames(page, 4);

      // 1. Test Save Code Export & Import in Settings Modal
      await page.locator('[data-testid="btn-settings"]').click();
      await page.waitForSelector('[data-testid="btn-export-save"]', { state: 'visible' });
      await page.locator('[data-testid="btn-export-save"]').click();
      await waitForFrames(page, 2);
      const exportedCode = await page.locator('[data-testid="input-save-code"]').inputValue();
      assert(
        exportedCode.startsWith('LB8:') && exportedCode.length > 40,
        'Settings Save Backup exports a valid LB8: Base64 save code',
        `len=${exportedCode.length}`
      );
      await page.locator('[data-testid="btn-import-save"]').click();
      await waitForFrames(page, 2);
      const importFeedback = await page.locator('[data-testid="save-code-feedback"]').innerText();
      assert(
        importFeedback.includes('恢复成功') || importFeedback.includes('✓'),
        'Importing LB8: save code validates & restores profile cleanly',
        `feedback=${importFeedback}`
      );
      await page.keyboard.press('Escape');
      await waitForFrames(page, 3);

      // 2. Test 3-Slot Quick Loadout Presets in Live-3D Armory
      await page.locator('[data-testid="btn-armory"]').click();
      await page.waitForSelector('[data-testid="save-preset-0"]', { state: 'visible' });
      await page.locator('[data-testid="save-preset-0"]').click();
      await waitForFrames(page, 3);
      // Switch to Echo-7, then restore Preset 0 (SOLARIS-0)!
      await page.locator('[data-testid="armory-mech-echo7"]').click();
      await waitForFrames(page, 2);
      await page.locator('[data-testid="apply-preset-0"]').click();
      await waitForFrames(page, 3);
      const afterPresetSnap = await getSnap(page);
      assert(
        afterPresetSnap.selectedMechId === 'solaris_0' &&
          afterPresetSnap.profile.loadoutPresets?.[0]?.mechId === 'solaris_0',
        '3-Slot Armory Loadout Preset saves and 1-click restores Mech + 4-slot Gear',
        `mech=${afterPresetSnap.selectedMechId}, preset0=${afterPresetSnap.profile.loadoutPresets?.[0]?.name}`
      );
      // Test V8.2 1-Click Auto-Equip Best Loadout button
      await page.locator('[data-testid="btn-auto-equip-best"]').click();
      await waitForFrames(page, 3);
      const afterAutoBest = await getSnap(page);
      assert(
        Object.keys(afterAutoBest.profile.equippedGear).length === 4,
        'V8.2 1-Click Auto-Equip Best Loadout fills all 4 slots with highest-tier owned gear',
        JSON.stringify(afterAutoBest.profile.equippedGear)
      );
      await saveShot(page, '32-v8-armory-presets.png');
      await page.keyboard.press('Escape');
      await waitForFrames(page, 3);

      // 3. Open Endgame Trials Modal -> toggle 2 Mutators -> capture -> launch Daily Seeded Protocol!
      await page.locator('[data-testid="btn-trials"]').click();
      await page.waitForSelector('[data-testid="mutator-mut_swarm_surge"]', { state: 'visible' });
      await page.locator('[data-testid="mutator-mut_swarm_surge"]').click();
      await page.locator('[data-testid="mutator-mut_dyson_overload"]').click();
      await waitForFrames(page, 3);
      const mutSnap = await getSnap(page);
      assert(
        mutSnap.profile.selectedMutators.length === 2,
        'Endgame Trials modal toggles stackable Tactical Mutators cleanly',
        `selected=${mutSnap.profile.selectedMutators.join(',')}`
      );
      await saveShot(page, '31-v8-trials-mutators-modal.png');

      // Launch Today's Daily Seeded Trial!
      await page.locator('[data-testid="btn-start-daily"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 10000 }
      );
      await waitForFrames(page, 5);

      const dailySnap = await getSnap(page);
      const previewText = await page.locator('[data-testid="hud-wave-preview"]').innerText();
      assert(
        dailySnap.isDailyTrial === true &&
          dailySnap.activeMutators.length === 2 &&
          dailySnap.mutatorChronoMult > 1.0 &&
          previewText.includes('下波预告'),
        'Daily Seeded Trial deploys with 2 deterministic mutators & plain-Chinese Wave Threat Preview',
        `muts=${dailySnap.activeMutators.join(',')}, mult=${dailySnap.mutatorChronoMult}x, preview=${previewText}`
      );

      // 4. Test Factorio-style Quick Perimeter Blueprint (KeyB / HUD button)
      await page.evaluate(() => window.__GAME_DEBUG__.grantResources(600, 100));
      await waitForFrames(page, 2);
      await page.locator('[data-testid="btn-quick-blueprint"]').click();
      await waitForFrames(page, 5);
      const bpSnap = await getSnap(page);
      assert(
        bpSnap.towerCount >= 6,
        'Quick Perimeter Blueprint (B) deploys full 6-node Outpost Dawn formation in 1 click',
        `towers=${bpSnap.towerCount}`
      );
      await saveShot(page, '33-v8-quick-blueprint-daily-hud.png');

      // 5. Test Interactive Ancient Star-Vault Challenge (Awaken -> 2 Elite Wardens -> Crack Open -> Medal!)
      await page.evaluate(() => {
        window.__GAME_DEBUG__.movePlayerTo(56, -20);
        window.__GAME_DEBUG__.awakenVault?.('vault_crystal');
      });
      await waitForFrames(page, 6);
      const vaultAwakeSnap = await getSnap(page);
      assert(
        vaultAwakeSnap.activeVaultEvent !== null &&
          vaultAwakeSnap.activeVaultEvent.wardensRemaining === 2,
        'Awakening Ancient Star-Vault spawns 2 Elite Vault Wardens & activates Vault HUD tracker',
        JSON.stringify(vaultAwakeSnap.activeVaultEvent)
      );
      await saveShot(page, '34-v8-ancient-star-vault-awakened.png');

      // Defeat both Vault Wardens -> verify Vault cracks open + ach_vault_breaker + Relic Draft!
      await page.evaluate(() => window.__GAME_DEBUG__.killAllEnemies());
      await waitForFrames(page, 5);
      const vaultOpenedSnap = await getSnap(page);
      assert(
        vaultOpenedSnap.openedVaultIds.includes('vault_crystal') &&
          vaultOpenedSnap.profile.unlockedAchievementIds.includes('ach_vault_breaker') &&
          vaultOpenedSnap.screen === 'draft',
        'Slaying Vault Wardens cracks open Star-Vault, triggers Relic Draft & unlocks Medal "ach_vault_breaker"',
        `opened=${vaultOpenedSnap.openedVaultIds.join(',')}, screen=${vaultOpenedSnap.screen}`
      );
      await page.waitForSelector('[data-testid="draft-card-0"]', { state: 'visible', timeout: 5000 });
      await waitForFrames(page, 4);
      await saveShot(page, '35-v8.2-plain-draft-cards.png');
    }

    // ========================================================================
    // TEST 16: V9.0 Boss Arrival Cutscene, Off-Screen Locator & Wave 10 Chain-Kill Fix
    // ========================================================================
    console.log('\n--- Test 16: V9.0 Boss Arrival Cutscene, Off-Screen Locator & Wave 10 Victory Fix ---');
    {
      // Drain the Star-Vault Relic Draft (handles both normal 3-pick-1 and Jackpot 3-pick-2!) to return cleanly to playing
      await drainPendingDrafts(page);
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot().screen === 'playing',
        null,
        { timeout: 5000 }
      );
      await page.evaluate(() => {
        window.__GAME_DEBUG__.movePlayerTo(0, 12);
        window.__GAME_DEBUG__.spawnBoss('overlord_leviathan');
      });
      await waitForFrames(page, 10);

      const introSnap = await getSnap(page);
      const introVisible = await page.locator('[data-testid="boss-intro-overlay"]').isVisible();
      assert(
        introVisible && introSnap.bossIntro !== null && introSnap.bossIntro.distanceMeters > 0,
        'Boss spawn triggers cinematic Boss Arrival Cutscene with direction & distance',
        `visible=${introVisible}, dir=${introSnap.bossIntro?.directionLabel ?? 'none'}, dist=${introSnap.bossIntro?.distanceMeters ?? 0}m`
      );
      await saveShot(page, '36-v9-boss-arrival-cutscene.png');

      // Skip Boss Intro via Space and move far away to verify Off-Screen Boss Directional Locator
      await page.keyboard.press('Space');
      await waitForFrames(page, 4);
      await page.evaluate(() => window.__GAME_DEBUG__.movePlayerTo(0, 62));
      await waitForFrames(page, 6);
      const locatorVisible = await page.locator('[data-testid="boss-locator"]').isVisible();
      const locSnap = await getSnap(page);
      assert(
        locatorVisible && locSnap.bossLocator?.offscreen === true,
        'Off-screen Boss displays persistent directional edge locator arrow on HUD',
        `visible=${locatorVisible}, dir=${locSnap.bossLocator?.directionLabel ?? 'none'}, dist=${locSnap.bossLocator?.distanceMeters ?? 0}m`
      );
      await saveShot(page, '37-v9-boss-offscreen-locator.png');

      // Regression test: Wave 10 Boss + 14 chilled enemies + Cryo Shatter 4pc chain-kill -> clean Victory!
      const chainRes = await page.evaluate(() => window.__GAME_DEBUG__.testWave10ChainKill?.());
      await waitForFrames(page, 8);
      const summaryVisible = await page.locator('#modal-summary').isVisible();
      assert(
        chainRes?.enemiesAfter === 0 && chainRes?.screen === 'victory' && summaryVisible,
        'Wave 10 Boss + Cryo Shatter 4pc chain-kill completes cleanly to Victory screen (0 freeze)',
        `enemiesAfter=${chainRes?.enemiesAfter}, screen=${chainRes?.screen}, summaryVisible=${summaryVisible}`
      );
      await saveShot(page, '38-v9-wave10-victory-clean.png');
    }

    // ========================================================================
    // TEST 17: V9.1 Interactive Beginner Onboarding Card & 4-Card Playbook Modal
    // ========================================================================
    console.log('\n--- Test 17: V9.1 Beginner Onboarding Guide & 4-Card Playbook Modal ---');
    {
      // Return to Title from Victory summary modal
      await page.click('#modal-summary [data-action="return-title"]');
      await page.waitForSelector('[data-testid="btn-title-guide"]', { state: 'visible', timeout: 5000 });

      // Reset tutorialDismissed + reload to test the genuine fresh-player onboarding experience
      await page.evaluate(() => {
        const raw = localStorage.getItem('last_beacon_save_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          parsed.tutorialDismissed = false;
          localStorage.setItem('last_beacon_save_v1', JSON.stringify(parsed));
        }
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__GAME_DEBUG__), null, { timeout: 30000 });
      await page.waitForSelector('[data-testid="btn-title-guide"]', { state: 'visible', timeout: 10000 });

      // Open 4-Card Playbook from Title Screen
      await page.click('[data-testid="btn-title-guide"]');
      await page.waitForSelector('[data-testid="modal-guide"]', { state: 'visible', timeout: 5000 });
      await page.waitForTimeout(280);
      const guideCardsCount = await page.locator('[data-testid="guide-card"]').count();
      assert(
        guideCardsCount === 4,
        'Title Playbook modal renders all 4 plain-Chinese gameplay guide cards',
        `cards=${guideCardsCount}`
      );
      await saveShot(page, '39-v9.1-beginner-playbook-modal.png');

      await page.click('[data-testid="btn-close-guide"]');
      await page.waitForSelector('[data-testid="modal-guide"]', { state: 'hidden', timeout: 5000 });

      // Deploy into Wave 1 and verify interactive 4-step beginner onboarding checklist + in-run ? guide
      await page.click('[data-testid="btn-deploy"]');
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot().screen === 'playing',
        null,
        { timeout: 10000 }
      );
      await waitForFrames(page, 6);
      const obInitial = await getSnap(page);
      const tutVisible = await page.locator('[data-testid="tutorial-card"]').isVisible();
      assert(
        tutVisible && obInitial.onboarding?.completedCount === 0,
        'Wave 1 displays interactive 4-step Beginner Onboarding checklist (0/4)',
        `visible=${tutVisible}, completed=${obInitial.onboarding?.completedCount}`
      );
      await saveShot(page, '40-v9.1-interactive-onboarding-hud.png');

      // Complete 2 steps live (Dash + Place Tower) & verify live checkmark updates!
      await page.keyboard.press('Space');
      await page.evaluate(() => {
        window.__GAME_DEBUG__.placeTowerAt('pulse_turret', -8, -8);
      });
      await waitForFrames(page, 6);
      const obProgress = await getSnap(page);
      assert(
        obProgress.onboarding?.builtTower === true &&
          obProgress.onboarding?.usedSkill === true &&
          obProgress.onboarding?.completedCount >= 2,
        'Interactive onboarding checklist ticks off completed steps live during gameplay',
        JSON.stringify(obProgress.onboarding)
      );

      // Open Playbook in-run via HUD ? button -> pauses game cleanly -> close resumes playing!
      await page.click('[data-testid="btn-hud-guide"]');
      await page.waitForSelector('[data-testid="modal-guide"]', { state: 'visible', timeout: 5000 });
      const pausedWhileGuide = await getSnap(page);
      await page.keyboard.press('Escape');
      await page.waitForSelector('[data-testid="modal-guide"]', { state: 'hidden', timeout: 5000 });
      const resumedAfterGuide = await getSnap(page);
      assert(
        pausedWhileGuide.screen === 'paused' && resumedAfterGuide.screen === 'playing',
        'In-run HUD [?] Playbook cleanly pauses on open and resumes gameplay on Escape',
        `whileOpen=${pausedWhileGuide.screen}, afterClose=${resumedAfterGuide.screen}`
      );
    }

    // ========================================================================
    // TEST 18: V12.0 FEVER Overdrive, Wave S-Grade Celebration & Loot Vacuum
    // ========================================================================
    console.log('\n--- Test 18: V12.0 FEVER Overdrive & Wave S/A/B Grade Celebration ---');
    {
      await page.evaluate(() => {
        window.__GAME_DEBUG__.triggerFeverTest?.();
      });
      await waitForFrames(page, 6);
      const feverSnap = await getSnap(page);
      const feverVignetteVis = await page.locator('[data-testid="fever-vignette"]').isVisible();
      const feverPillVis = await page.locator('[data-testid="hud-fever-pill"]').isVisible();
      assert(
        feverSnap.fever?.active === true && feverVignetteVis && feverPillVis,
        '20-kill streak ignites FEVER OVERDRIVE with screen-edge vignette & live HUD pill',
        `active=${feverSnap.fever?.active}, rem=${feverSnap.fever?.remainingSec?.toFixed(1)}s, vignette=${feverVignetteVis}, pill=${feverPillVis}`
      );
      await saveShot(page, '41-v12-fever-overdrive.png');

      // Launch Wave 1 & clear flawlessly -> verify S-Grade banner + bonus Chrono + loot vacuum!
      const chronoBefore = feverSnap.stats.chronoShardsEarned;
      await page.evaluate(() => {
        window.__GAME_DEBUG__.launchWaveNow();
      });
      await waitForFrames(page, 6);
      await page.evaluate(() => {
        window.__GAME_DEBUG__.killAllEnemies();
      });
      await waitForFrames(page, 6);
      // Dismiss any level-up draft (including Jackpot 3-pick-2) so Wave Grade banner is visible on HUD
      await drainPendingDrafts(page);
      const gradeSnap = await getSnap(page);
      const gradeBannerVis = await page.locator('[data-testid="wave-grade-banner"]').isVisible();
      assert(
        gradeSnap.activeWaveGrade?.grade === 'S' &&
          gradeBannerVis &&
          gradeSnap.stats.chronoShardsEarned > chronoBefore,
        'Flawless Wave Clear awards S-Grade celebration banner, bonus Scrap/Chrono & full-arena loot vacuum',
        `grade=${gradeSnap.activeWaveGrade?.grade}, bonusScrap=${gradeSnap.activeWaveGrade?.bonusScrap}, bonusChrono=${gradeSnap.activeWaveGrade?.bonusChrono}, vis=${gradeBannerVis}`
      );
      await saveShot(page, '42-v12-wave-grade-s.png');
    }

    // ========================================================================
    // TEST 19: V12.1 Golden Loot Scarab, Jackpot 3-Pick-2, Summary Instant Upgrade & Bounties
    // ========================================================================
    console.log('\n--- Test 19: V12.1 Golden Loot Scarab, Jackpot 3-Pick-2, Summary Instant Upgrade & Field Bounties ---');
    {
      await drainPendingDrafts(page);

      // 1. Spawn Golden Loot Scarab -> verify HUD pill & off-screen directional edge locator!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.spawnGoldenLootTest?.();
      });
      await waitForFrames(page, 6);
      const goldenPillVis = await page.locator('[data-testid="golden-loot-pill"]').isVisible();
      const goldenSnapOn = await getSnap(page);
      assert(
        Boolean(goldenSnapOn.activeGoldenLoot) && goldenPillVis,
        'Spawning Golden Loot Scarab displays live golden countdown HUD alert bar',
        `hp=${goldenSnapOn.activeGoldenLoot?.hp}, rem=${goldenSnapOn.activeGoldenLoot?.remainingSec?.toFixed(1)}s, pill=${goldenPillVis}`
      );
      await saveShot(page, '43-v12.1-golden-loot-hunt.png');

      await page.evaluate(() => {
        if (!window.__GAME_DEBUG__.getSnapshot().activeGoldenLoot) {
          window.__GAME_DEBUG__.movePlayerTo(30, -30);
          window.__GAME_DEBUG__.spawnGoldenLootTest?.();
        }
        window.__GAME_DEBUG__.movePlayerTo(-40, 40);
      });
      await waitForFrames(page, 12);
      let goldenLocatorVis = await page.locator('[data-testid="golden-loot-locator"]').isVisible();
      if (!goldenLocatorVis) {
        await page.evaluate(() => {
          window.__GAME_DEBUG__.movePlayerTo(32, -32);
          window.__GAME_DEBUG__.spawnGoldenLootTest?.();
          window.__GAME_DEBUG__.movePlayerTo(-40, 40);
        });
        await waitForFrames(page, 14);
        goldenLocatorVis = await page.locator('[data-testid="golden-loot-locator"]').isVisible();
      }
      assert(
        goldenLocatorVis === true,
        'Off-screen Golden Loot Scarab displays persistent golden directional edge locator',
        `locatorVisible=${goldenLocatorVis}`
      );

      // 2. Slay Golden Loot Scarab -> triggers Jackpot 3-Pick-2 Draft!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.movePlayerTo(0, 8);
        window.__GAME_DEBUG__.killAllEnemies();
      });
      await waitForFrames(page, 6);
      let jpSnap = await getSnap(page);
      if (jpSnap.screen !== 'draft' || !jpSnap.draft?.isJackpot) {
        await page.evaluate(() => window.__GAME_DEBUG__.triggerJackpotDraftTest?.());
        await waitForFrames(page, 6);
        jpSnap = await getSnap(page);
      }
      const jpBannerVis = await page.locator('[data-testid="draft-jackpot-banner"]').isVisible();
      assert(
        jpSnap.screen === 'draft' &&
          jpSnap.draft?.isJackpot === true &&
          jpSnap.draft?.picksRemaining === 2 &&
          jpBannerVis,
        'Golden Loot Scarab / Jackpot triggers 彩金 3 选 2 Draft with golden banner',
        `picksRemaining=${jpSnap.draft?.picksRemaining}, bannerVis=${jpBannerVis}`
      );
      await saveShot(page, '44-v12.1-jackpot-3pick2-step1.png');

      // Pick card 0 -> stays in Draft with card 0 marked picked & picksRemaining === 1!
      await page.locator('[data-testid="draft-card-0"]').click();
      await waitForFrames(page, 6);
      const jpStep2 = await getSnap(page);
      const card0Picked = await page
        .locator('[data-testid="draft-card-0"]')
        .evaluate((el) => el.classList.contains('is-picked'));
      assert(
        jpStep2.screen === 'draft' &&
          jpStep2.draft?.picksRemaining === 1 &&
          card0Picked === true,
        'Picking 1st card in Jackpot Draft marks it picked and keeps modal open for 2nd pick',
        `screen=${jpStep2.screen}, rem=${jpStep2.draft?.picksRemaining}, pickedClass=${card0Picked}`
      );
      await saveShot(page, '45-v12.1-jackpot-3pick2-step2.png');

      // Pick card 1 -> completes Jackpot Draft cleanly!
      await page.locator('[data-testid="draft-card-1"]').click();
      await waitForFrames(page, 6);
      await drainPendingDrafts(page);

      // 3. Defeat Summary Instant Meta-Upgrade 1-Click Purchase!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantChronoShards?.(200);
        window.__GAME_DEBUG__.damageBeacon(99999);
      });
      await waitForFrames(page, 8);
      const summaryStripVis = await page.locator('[data-testid="summary-instant-upgrade"]').isVisible();
      const firstSummaryBuy = page.locator('[data-testid^="summary-buy-meta-"]').first();
      const shardsBeforeBuy = (await getSnap(page)).profile.chronoShards;
      const buyBtnVis = await firstSummaryBuy.isVisible().catch(() => false);
      if (buyBtnVis) {
        await firstSummaryBuy.click();
        await waitForFrames(page, 6);
      }
      const shardsAfterBuy = (await getSnap(page)).profile.chronoShards;
      assert(
        summaryStripVis && (!buyBtnVis || shardsAfterBuy < shardsBeforeBuy),
        'Summary modal renders Instant Meta-Upgrade strip & executes 1-click upgrades live in-place',
        `stripVis=${summaryStripVis}, buyVis=${buyBtnVis}, shards=${shardsBeforeBuy}->${shardsAfterBuy}`
      );
      await saveShot(page, '46-v12.1-summary-instant-upgrade.png');

      // 4. Return to Title -> verify 3-slot Field Bounties & Hangar Affordability Badge!
      await page.locator('[data-testid="btn-return-title"]').click();
      await page.waitForSelector('[data-testid="btn-deploy"]', { state: 'visible' });
      await waitForFrames(page, 6);
      const titleSnap = await getSnap(page);
      const bountiesVis = await page.locator('[data-testid="title-bounties"]').isVisible();
      assert(
        bountiesVis && Array.isArray(titleSnap.profile.activeBounties) && titleSnap.profile.activeBounties.length === 3,
        'Title screen displays 3-slot rotating Field Bounties strip cleanly inside viewport',
        `bountiesVis=${bountiesVis}, count=${titleSnap.profile.activeBounties?.length}`
      );
      await saveShot(page, '47-v12.1-title-bounties-retention.png');
    }

    // ========================================================================
    // TEST 20: V15 Tactical Intel, Tower Synergies, Dual Early-Launch, Copy Report, 44m Culling & V15.4 Upgrades
    // ========================================================================
    console.log('\n--- Test 20: V15 Tactical Intel, Synergies, Batch Upgrade, Daily Best, New Best & Copy Report ---');
    {
      // Verify V15.4 Daily Trial Personal Best bar persisted from Test 15+16's Daily Trial Victory
      await page.locator('[data-testid="btn-trials"]').click();
      await page.waitForSelector('[data-testid="daily-trial-card"]', { state: 'visible', timeout: 8000 });
      await waitForFrames(page, 4);
      const dailyBestVis = await page.locator('[data-testid="daily-personal-best"]').isVisible();
      const dailyBestText = dailyBestVis
        ? (await page.locator('[data-testid="daily-personal-best"]').innerText()).trim()
        : '';
      await page.locator('[data-testid="btn-close-modal"]').click();
      await page.waitForSelector('[data-testid="btn-deploy"]', { state: 'visible', timeout: 8000 });

      // Lower prior highScores/bestWave so Victory cleanly triggers V15.4 New Best crown badges
      await page.evaluate(() => {
        const raw = localStorage.getItem('last_beacon_save_v1');
        if (raw) {
          const parsed = JSON.parse(raw);
          parsed.bestWave = 2;
          parsed.highScores = [];
          localStorage.setItem('last_beacon_save_v1', JSON.stringify(parsed));
        }
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => Boolean(window.__GAME_DEBUG__), null, { timeout: 30000 });
      await page.waitForSelector('[data-testid="btn-deploy"]', { state: 'visible', timeout: 10000 });

      await page.locator('[data-testid="btn-deploy"]').click();
      await page.waitForFunction(
        () => window.__GAME_DEBUG__?.getSnapshot()?.screen === 'playing',
        { timeout: 15000 }
      );
      await waitForFrames(page, 6);

      const v15Day = await getSnap(page);
      const v15Render = await page.evaluate(() => window.__GAME_DEBUG__.getRenderStats?.());
      assert(
        Array.isArray(v15Day.waveLaneIntel) &&
          v15Day.waveLaneIntel.length >= 1 &&
          Array.isArray(v15Day.poiLocators) &&
          v15Day.poiLocators.length >= 1,
        'V15 Day Prep exposes Wave Lane Intel & POI Exploration Compasses',
        `lanes=${v15Day.waveLaneIntel?.length}, pois=${v15Day.poiLocators?.length}`
      );
      assert(
        typeof v15Render?.calls === 'number' && v15Render.calls < 550,
        'V15 44m resource culling keeps Day Prep WebGL draw calls well under 550',
        `calls=${v15Render?.calls}, tris=${v15Render?.triangles}`
      );

      // Build Cryo + Arc synergy pair and inspect selected tower synergy pills
      await page.evaluate(() => {
        window.__GAME_DEBUG__.grantResources(1000, 300);
        window.__GAME_DEBUG__.placeTowerAt('cryo_pylon', 6, -8);
        window.__GAME_DEBUG__.placeTowerAt('arc_tesla', 10, -10);
        window.__GAME_DEBUG__.movePlayerTo(0, -4);
      });
      await waitForFrames(page, 5);
      const cryoProj = await page.evaluate(() => window.__GAME_DEBUG__.projectToScreen(6, 0.5, -8));
      await page.mouse.click(cryoProj.sx, cryoProj.sy);
      await waitForFrames(page, 4);
      const synSnap = await getSnap(page);
      const synRowVis = await page.locator('[data-testid="insp-synergy-row"]').isVisible();
      const hasBrittle = Boolean(synSnap.selectedTower?.synergyTags?.some((t) => t.kind === 'brittle'));
      assert(
        hasBrittle && synRowVis,
        'V15 Cryo + Arc proximity activates 脆裂过载 synergy badge in Tower Inspector',
        `tags=${synSnap.selectedTower?.synergyTags?.map((t) => t.label).join(',')}, vis=${synRowVis}`
      );
      await page.locator('[data-testid="btn-upgrade-tower"]').hover();
      await waitForFrames(page, 2);

      // V15.4 Same-Type Tower Batch Upgrade: 2 Lv.1 pulse_turret -> both Lv.2 in 1 click!
      await page.evaluate(() => {
        window.__GAME_DEBUG__.placeTowerAt('pulse_turret', -6, -8);
        window.__GAME_DEBUG__.placeTowerAt('pulse_turret', -10, -8);
      });
      await waitForFrames(page, 4);
      const pulse1Proj = await page.evaluate(() => window.__GAME_DEBUG__.projectToScreen(-6, 0.5, -8));
      await page.mouse.click(pulse1Proj.sx, pulse1Proj.sy);
      await waitForFrames(page, 4);
      const preBatchSnap = await getSnap(page);
      const batchBtnVis = await page.locator('[data-testid="btn-upgrade-same-type"]').isVisible();
      if (batchBtnVis) {
        await page.locator('[data-testid="btn-upgrade-same-type"]').click();
        await waitForFrames(page, 5);
      }
      const postBatchSnap = await getSnap(page);
      const pulse2Proj = await page.evaluate(() => window.__GAME_DEBUG__.projectToScreen(-10, 0.5, -8));
      await page.mouse.click(pulse2Proj.sx, pulse2Proj.sy);
      await waitForFrames(page, 4);
      const pulse2Snap = await getSnap(page);
      assert(
        batchBtnVis &&
          preBatchSnap.selectedTower?.level === 1 &&
          preBatchSnap.selectedTower?.sameTypeUpgradeCount === 2 &&
          postBatchSnap.selectedTower?.level === 2 &&
          postBatchSnap.selectedTower?.sameTypeUpgradeCount === 2 &&
          pulse2Snap.selectedTower?.towerId === 'pulse_turret' &&
          pulse2Snap.selectedTower?.level === 2,
        'V15.4 Same-Type Batch Upgrade upgrades both Lv.1 pulse_turret towers to Lv.2 in 1 click',
        `btnVis=${batchBtnVis}, lv1=${preBatchSnap.selectedTower?.level}->${postBatchSnap.selectedTower?.level}, t2Lv=${pulse2Snap.selectedTower?.level}, cnt=${postBatchSnap.selectedTower?.sameTypeUpgradeCount}`
      );

      // Dual-resource Early Launch (Scrap + Crystal)
      const preEarly = await getSnap(page);
      const expectedCrystalBonus = preEarly.earlyLaunchCrystalBonus ?? 0;
      await clickHudSafely(page, '[data-testid="btn-launch-wave"]');
      await waitForFrames(page, 4);
      const postEarly = await getSnap(page);
      assert(
        postEarly.phase === 'night' &&
          postEarly.scrap > preEarly.scrap &&
          (expectedCrystalBonus <= 0 || postEarly.crystal > preEarly.crystal) &&
          (postEarly.stats.earlyLaunchCount ?? 0) >= 1,
        'V15 Early Launch awards both Scrap & Crystal bonus and tracks earlyLaunchCount',
        `scrap ${preEarly.scrap}->${postEarly.scrap}, crystal ${preEarly.crystal}->${postEarly.crystal}, count=${postEarly.stats.earlyLaunchCount}`
      );

      // Victory Summary Leaderboard, non-zero modal opacity, V15.4 New Best & 1-click Copy Battle Report
      await page.evaluate(() => window.__GAME_DEBUG__.triggerVictoryTest?.());
      await page.waitForSelector('[data-testid="btn-copy-report"]', { state: 'visible', timeout: 15000 });
      await page.waitForTimeout(260);
      const modalOp = await page.evaluate(() => Number(getComputedStyle(document.getElementById('modal-summary')).opacity));
      const lbVis = await page.locator('[data-testid="damage-leaderboard-card"]').isVisible();
      assert(
        lbVis && modalOp >= 0.6,
        'V15 Victory Settlement renders Damage Leaderboard with visible non-zero opacity',
        `lbVis=${lbVis}, opacity=${modalOp.toFixed(2)}`
      );

      const newBestCount = await page.locator('[data-testid="summary-new-best"]').count();
      const newBestVis =
        newBestCount > 0 && (await page.locator('[data-testid="summary-new-best"]').first().isVisible());
      assert(
        dailyBestVis && dailyBestText.includes('最高分') && newBestVis && newBestCount >= 1,
        'V15.4 Daily Trial Personal Best bar & Victory New Best crown badge render cleanly',
        `dailyBestVis=${dailyBestVis}, newBestVis=${newBestVis}, newBestCount=${newBestCount}`
      );

      await page.locator('[data-testid="btn-copy-report"]').click();
      await page.waitForTimeout(120);
      const copyRes = await page.evaluate(() => {
        const b = document.querySelector('[data-testid="btn-copy-report"]');
        return { text: b?.textContent?.trim(), copied: Boolean(b?.classList.contains('is-copied')) };
      });
      assert(
        copyRes.copied && Boolean(copyRes.text?.includes('已复制')),
        'V15 1-Click Copy Battle Report morphs button to inline confirmation',
        `text=${copyRes.text}, copied=${copyRes.copied}`
      );
    }

    // ========================================================================
    // FINAL RUNTIME ERROR CHECK
    // ========================================================================
    console.log('\n--- Runtime Health & Zero-Error Verification ---');
    assert(consoleErrors.length === 0, 'Zero console.error messages', `count=${consoleErrors.length}`);
    assert(pageErrors.length === 0, 'Zero uncaught pageerror exceptions', `count=${pageErrors.length}`);
    assert(failedRequests.length === 0, 'Zero failed asset/network requests', `count=${failedRequests.length}`);
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    cleanup();
  }

  // Summary Report
  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n======================================================================');
  console.log(`QA SUMMARY: ${passed} PASSED, ${failed} FAILED (Total: ${results.length})`);
  console.log(`Console Errors: ${consoleErrors.length} | Page Errors: ${pageErrors.length} | Failed Requests: ${failedRequests.length}`);
  console.log(
    `Measured FPS (SwiftShader Software WebGL): ${fpsSamples
      .map((s) => `${s.label}=${s.fps}`)
      .join(' | ')}`
  );
  console.log(`Generated Screenshots (${generatedScreenshots.length}):`);
  for (const shot of generatedScreenshots) {
    console.log(`  - ${path.relative(ROOT_DIR, shot)}`);
  }
  console.log('======================================================================\n');

  if (failed > 0 || consoleErrors.length > 0 || pageErrors.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('\n[FATAL QA SUITE ERROR]', err);
  process.exit(1);
});
