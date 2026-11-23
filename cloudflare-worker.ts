import { handleEdgeApiRouter, type EdgeEnv } from './shared/edgeBackend';

interface WorkerAssetsEnv extends EdgeEnv {
  ASSETS: {
    fetch: (request: Request | string) => Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: WorkerAssetsEnv): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    if (pathname.startsWith('/api/')) {
      return handleEdgeApiRouter(request, env, 'cloudflare-workers');
    }
    return env.ASSETS.fetch(request);
  },
};
