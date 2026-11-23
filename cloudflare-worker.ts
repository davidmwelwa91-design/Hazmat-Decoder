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
      try {
        return await handleEdgeApiRouter(request, env, 'cloudflare-workers');
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unexpected edge API failure.';
        return new Response(JSON.stringify({ error: message }), {
          status: 500,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'no-store',
          },
        });
      }
    }
    return env.ASSETS.fetch(request);
  },
};
