import { onRequest } from "./functions/api/[[route]].js";

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/api/")) {
      const route = pathname.slice("/api/".length);
      return onRequest({ request, env, params: { route: [route] } });
    }
    return env.ASSETS.fetch(request);
  }
};
