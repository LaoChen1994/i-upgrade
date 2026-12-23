export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const { hostname, pathname, search } = url;

    if (hostname === 'panda.pidanzz.com') {
      return Response.redirect(`https://game.pidanzz.com/panda${pathname}${search}`, 308);
    }

    // Two live game sub-paths stay isolated on their own bundles/workers
    const match = pathname.match(/^\/(wasteland-survival|panda)(\/.*)?$/);
    if (match) {
      const [, game, path] = match;
      if (!path || path === '/index.html') {
        return Response.redirect(`${url.origin}/${game}/${search}`, 308);
      }
      // 两个游戏都用相对路径加载资源，内部请求去掉各自的目录前缀。
      url.pathname = path;
      const service = game === 'panda' ? env.PANDA : env.ASSETS;
      return service.fetch(new Request(url, request));
    }

    // Everything else on game.pidanzz.com (/, /_next/*, /sites/game/*, etc.)
    // is powered by the unified Next.js multi-site portal worker (pidanzz-frontend).
    return env.PORTAL.fetch(request);
  },
};
