import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../worker.js';

const origin = 'https://game.pidanzz.com';

test('游戏入口补齐尾斜杠并保留查询参数', async () => {
  for (const game of ['wasteland-survival', 'panda', 'shadow-realm']) {
    for (const suffix of ['', '/index.html']) {
      const response = await worker.fetch(new Request(`${origin}/${game}${suffix}?lang=en`));
      assert.equal(response.status, 308);
      assert.equal(response.headers.get('location'), `${origin}/${game}/?lang=en`);
    }
  }
});

test('三个游戏分别从自己的服务加载页面和资源', async () => {
  for (const [game, binding] of [
    ['wasteland-survival', 'ASSETS'],
    ['panda', 'PANDA'],
    ['shadow-realm', 'SHADOW_REALM'],
  ]) {
    for (const [path, contentType, expectedCacheControl, expectVary] of [
      [
        '/',
        'text/html; charset=utf-8',
        'public, max-age=60, s-maxage=300, stale-while-revalidate=3600',
        true,
      ],
      [
        '/assets/index-DVqT3Cbh.js?v=1',
        'application/javascript; charset=utf-8',
        'public, max-age=31536000, immutable',
        true,
      ],
      [
        '/assets/image.png?v=2',
        'image/png',
        'public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000',
        false,
      ],
    ]) {
      let forwarded = null;
      const request = new Request(`${origin}/${game}${path}`, {
        headers: { 'If-None-Match': '"v1"' },
      });
      const response = await worker.fetch(request, {
        [binding]: {
          fetch: async (req) => {
            forwarded = req;
            return new Response('ok', {
              status: 200,
              headers: { 'Content-Type': contentType },
            });
          },
        },
      });
      assert.equal(forwarded.url, origin + path);
      assert.equal(forwarded.headers.get('If-None-Match'), '"v1"');
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Cache-Control'), expectedCacheControl);
      assert.equal(response.headers.get('X-Edge-Cache'), 'MISS');
      assert.equal(
        response.headers.get('Vary'),
        expectVary ? 'Accept-Encoding' : null,
      );
    }
  }
});

test('旧域名跳转保留原始路径和查询参数', async () => {
  for (const path of ['/', '/assets/image.png?v=2']) {
    const response = await worker.fetch(new Request(`https://panda.pidanzz.com${path}`));
    assert.equal(response.status, 308);
    assert.equal(response.headers.get('location'), `${origin}/panda${path}`);
  }
});

test('非游戏路径转发给 FRONTEND 并透传内部网关标记', async () => {
  for (const path of ['/', '/panda-other', '/assets/index.js']) {
    let forwarded = null;
    const response = await worker.fetch(new Request(origin + path), {
      FRONTEND: {
        fetch: async (req) => {
          forwarded = req;
          return new Response('<html>portal</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        },
      },
      ASSETS: {
        fetch: () => {
          throw new Error('non-game path must not hit ASSETS');
        },
      },
      PANDA: {
        fetch: () => {
          throw new Error('non-game path must not hit PANDA');
        },
      },
    });
    assert.equal(forwarded.url, origin + path);
    assert.equal(forwarded.headers.get('X-Internal-Gateway'), '1');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('X-Edge-Cache'), 'MISS');
    assert.equal(response.headers.get('Vary'), 'Accept-Encoding');
  }

  // 非 200 响应直接透传，不改写缓存头
  const notFound = await worker.fetch(new Request(`${origin}/missing-page`), {
    FRONTEND: {
      fetch: async () => new Response('Not found', { status: 404 }),
    },
  });
  assert.equal(notFound.status, 404);
  assert.equal(notFound.headers.get('X-Edge-Cache'), null);
});

test('Edge PoP 缓存命中、追踪参数归一化与 Range 绕过', async () => {
  const store = new Map();
  const prevCaches = globalThis.caches;
  const pending = [];
  const ctx = { waitUntil: (promise) => pending.push(promise) };

  globalThis.caches = {
    default: {
      async match(req) {
        const saved = store.get(req.url);
        return saved ? saved.clone() : undefined;
      },
      async put(req, res) {
        store.set(req.url, res.clone());
      },
    },
  };

  try {
    let upstreamCalls = 0;
    const env = {
      FRONTEND: {
        fetch: async () => {
          upstreamCalls += 1;
          return new Response('<html>home</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        },
      },
    };

    const first = await worker.fetch(new Request(`${origin}/?utm_source=email&fbclid=123`), env, ctx);
    await Promise.all(pending);
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('X-Edge-Cache'), 'MISS');
    assert.equal(upstreamCalls, 1);

    // 剥离追踪参数后命中同一缓存键
    const second = await worker.fetch(new Request(`${origin}/?gclid=abc`), env, ctx);
    assert.equal(second.status, 200);
    assert.equal(second.headers.get('X-Edge-Cache'), 'HIT');
    assert.equal(upstreamCalls, 1);

    // Range 请求绕过 Edge 缓存
    const ranged = await worker.fetch(
      new Request(`${origin}/`, { headers: { Range: 'bytes=0-10' } }),
      env,
      ctx,
    );
    assert.equal(ranged.status, 200);
    assert.equal(ranged.headers.get('X-Edge-Cache'), 'MISS');
    assert.equal(upstreamCalls, 2);
  } finally {
    if (prevCaches === undefined) {
      delete globalThis.caches;
    } else {
      globalThis.caches = prevCaches;
    }
  }
});
