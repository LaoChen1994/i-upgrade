const CACHE_VERSION = '5';
const COMPRESSIBLE_RE = /^(text\/|application\/(?:javascript|json)|image\/svg\+xml)/i;
const HASHED_ASSET_RE = /^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css|wasm)$/i;
const MEDIA_ASSET_RE = /\.(png|webp|jpg|jpeg|svg|mp3|ogg|woff2|glb|hdr|wasm)$/i;

function appendVary(headers, token) {
  const existing = headers.get('Vary');
  if (!existing) {
    headers.set('Vary', token);
    return;
  }
  const parts = existing.split(',').map((s) => s.trim().toLowerCase());
  if (parts.includes('*') || parts.includes(token.toLowerCase())) return;
  headers.set('Vary', `${existing}, ${token}`);
}

function makeCacheKey(url) {
  const keyUrl = new URL(url.toString());
  for (const key of [...keyUrl.searchParams.keys()]) {
    if (/^(utm_|fbclid$|gclid$)/i.test(key)) {
      keyUrl.searchParams.delete(key);
    }
  }
  keyUrl.searchParams.set('__cv', CACHE_VERSION);
  return new Request(keyUrl.toString(), { method: 'GET' });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { hostname, pathname, search } = url;

    if (hostname === 'panda.pidanzz.com') {
      return Response.redirect(`https://game.pidanzz.com/panda${pathname}${search}`, 308);
    }

    const isApiRequest = pathname.includes('/api/');
    const isCacheableGet = !isApiRequest && request.method === 'GET' && !request.headers.has('Range');
    const cache = isCacheableGet && typeof caches !== 'undefined' ? caches.default : null;
    const cacheKey = cache ? makeCacheKey(url) : null;

    // Single front-door Edge PoP cache (downstream frontend skips duplicate caches.default via X-Internal-Gateway)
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

    const match = pathname.match(/^\/(wasteland-survival|panda|shadow-realm)(\/.*)?$/);
    if (!match) {
      const fwdHeaders = new Headers(request.headers);
      fwdHeaders.set('X-Internal-Gateway', '1');
      const resp = await env.FRONTEND.fetch(new Request(request, { headers: fwdHeaders }));
      if (resp.status !== 200) return resp;

      const headers = new Headers(resp.headers);
      if (COMPRESSIBLE_RE.test(headers.get('Content-Type') || '')) {
        appendVary(headers, 'Accept-Encoding');
      }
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

    const [, game, path] = match;
    if (!path || path === '/index.html') {
      return Response.redirect(`${url.origin}/${game}/${search}`, 308);
    }

    // 三个游戏都用相对路径加载资源，内部请求去掉各自的目录前缀。
    const internalUrl = new URL(url.toString());
    internalUrl.pathname = path;
    const service =
      game === 'panda'
        ? env.PANDA
        : game === 'shadow-realm'
          ? env.SHADOW_REALM
          : env.ASSETS;
    const raw = await service.fetch(new Request(internalUrl, request));

    // API 请求透传响应，绝不写入 Edge PoP 缓存
    if (path.startsWith('/api/')) {
      return raw;
    }

    if (raw.status !== 200) return raw;

    const headers = new Headers(raw.headers);
    if (path.startsWith('/assets/index-') || HASHED_ASSET_RE.test(path)) {
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
    } else if (MEDIA_ASSET_RE.test(path)) {
      headers.set('Cache-Control', 'public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000');
    } else if (path === '/') {
      headers.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    }
    if (COMPRESSIBLE_RE.test(headers.get('Content-Type') || '')) {
      appendVary(headers, 'Accept-Encoding');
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
  },
};
