export default {
  fetch(request, env) {
    const url = new URL(request.url);
    const { hostname, pathname, search } = url;

    if (hostname === 'panda.pidanzz.com') {
      return Response.redirect(`https://game.pidanzz.com/panda${pathname}${search}`, 308);
    }

    // Official Game Studio Portal at https://game.pidanzz.com/
    if (pathname === '/' || pathname === '/index.html') {
      url.pathname = '/portal/';
      return env.ASSETS.fetch(new Request(url, request));
    }
    if (pathname.startsWith('/portal/')) {
      return env.ASSETS.fetch(request);
    }

    const match = pathname.match(/^\/(wasteland-survival|panda)(\/.*)?$/);
    if (!match) return new Response('Not found', { status: 404 });

    const [, game, path] = match;
    if (!path || path === '/index.html') {
      return Response.redirect(`${url.origin}/${game}/${search}`, 308);
    }

    // 两个游戏都用相对路径加载资源，内部请求去掉各自的目录前缀。
    url.pathname = path;
    const service = game === 'panda' ? env.PANDA : env.ASSETS;
    return service.fetch(new Request(url, request));
  },
};
