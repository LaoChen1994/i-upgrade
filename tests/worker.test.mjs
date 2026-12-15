import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker.js';

const origin = 'https://game.pidanzz.com';

test('游戏入口补齐尾斜杠并保留查询参数', () => {
  for (const game of ['wasteland-survival', 'panda']) {
    const response = worker.fetch(new Request(`${origin}/${game}?lang=en`));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), `${origin}/${game}/?lang=en`);
  }
});

test('两个游戏分别从自己的服务加载页面和资源', () => {
  for (const [game, binding] of [['wasteland-survival', 'ASSETS'], ['panda', 'PANDA']]) {
    for (const path of ['/', '/assets/index.js?v=1']) {
      const request = new Request(`${origin}/${game}${path}`, {
        headers: { 'If-None-Match': '"v1"' },
      });
      const forwarded = worker.fetch(request, { [binding]: { fetch: req => req } });
      assert.equal(forwarded.url, origin + path);
      assert.equal(forwarded.headers.get('If-None-Match'), '"v1"');
    }
  }
});

test('旧域名跳转保留原始路径和查询参数', () => {
  for (const path of ['/', '/assets/image.png?v=2']) {
    const response = worker.fetch(new Request(`https://panda.pidanzz.com${path}`));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), `${origin}/panda${path}`);
  }
});

test('其他路径不回退到游戏页面', () => {
  for (const path of ['/panda-other', '/assets/index.js']) {
    assert.equal(worker.fetch(new Request(origin + path)).status, 404);
  }
});
