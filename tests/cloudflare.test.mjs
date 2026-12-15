import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from 'playwright';

test('Cloudflare 生产入口', async t => {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  t.after(() => browser.close());

  await t.test('废土求生可以刷新并进入战斗', async () => {
    const page = await browser.newPage();
    await page.goto('https://game.pidanzz.com/wasteland-survival');
    assert.equal(page.url(), 'https://game.pidanzz.com/wasteland-survival/');
    await page.reload();
    await page.getByTestId('btn-deploy').click();
    await page.waitForFunction(() => window.__GAME_DEBUG__?.getSnapshot().screen === 'playing');
    await page.close();
  });

  await t.test('Panda 旧地址跳转后可以刷新、选角并加载战场', async () => {
    const page = await browser.newPage();
    await page.goto('https://panda.pidanzz.com/?from=ci');
    assert.equal(page.url(), 'https://game.pidanzz.com/panda/?from=ci');
    await page.reload();
    await page.locator('[data-character="shanlan"]').click();
    await page.locator('#game canvas').waitFor();
    await page.locator('#loading-overlay').waitFor({ state: 'hidden', timeout: 90000 });
    await page.close();
  });
});
