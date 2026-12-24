export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { hostname, pathname, search } = url;

    if (hostname === 'panda.pidanzz.com') {
      return Response.redirect(`https://game.pidanzz.com/panda${pathname}${search}`, 308);
    }

    const isCacheableGet = request.method === 'GET' && !request.headers.has('Range');
    const cache = typeof caches !== 'undefined' ? caches.default : null;
    const cacheKey = isCacheableGet ? new Request(url.toString(), { method: 'GET' }) : null;

    // Front-door Edge PoP Cache: serves cached HTML, JS, CSS & WebP directly from nearest Cloudflare PoP!
    if (cache && cacheKey) {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const hitHeaders = new Headers(hit.headers);
        hitHeaders.set('X-Edge-Cache', 'HIT');
        return new Response(hit.body, {
          status: hit.status,
          statusText: hit.statusText,
          headers: hitHeaders,
        });
      }
    }

    const match = pathname.match(/^\/(wasteland-survival|panda)(\/.*)?$/);
    if (!match) {
      const resp = await env.FRONTEND.fetch(request);
      if (resp.status === 200) {
        const headers = new Headers(resp.headers);
        headers.set('X-Edge-Cache', 'MISS');
        const out = new Response(resp.body, {
          status: resp.status,
          statusText: resp.statusText,
          headers,
        });
        if (cache && cacheKey) {
          ctx.waitUntil(cache.put(cacheKey, out.clone()));
        }
        return out;
      }
      return resp;
    }

    const [, game, path] = match;
    if (!path || path === '/index.html') {
      return Response.redirect(`${url.origin}/${game}/${search}`, 308);
    }

    // 两个游戏都用相对路径加载资源，内部请求去掉各自的目录前缀。
    const internalUrl = new URL(url.toString());
    internalUrl.pathname = path;
    const service = game === 'panda' ? env.PANDA : env.ASSETS;
    const raw = await service.fetch(new Request(internalUrl, request));

    // Add long-lived immutable browser/edge caching for hashed Vite / static game assets!
    if (raw.status === 200) {
      const headers = new Headers(raw.headers);
      if (path.startsWith('/assets/index-')) {
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (/\.(png|webp|jpg|jpeg|svg|mp3|ogg|woff2)$/i.test(path)) {
        headers.set('Cache-Control', 'public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000');
      } else if (path === '/') {
        headers.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
      }
      headers.set('X-Edge-Cache', 'MISS');
      const cachedResp = new Response(raw.body, {
        status: raw.status,
        statusText: raw.statusText,
        headers,
      });
      if (cache && cacheKey) {
        ctx.waitUntil(cache.put(cacheKey, cachedResp.clone()));
      }
      return cachedResp;
    }

    return raw;
  },
};
