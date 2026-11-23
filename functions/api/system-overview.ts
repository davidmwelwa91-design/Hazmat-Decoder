import { handleEdgeSystemOverview, type EdgeContext } from '../../shared/edgeBackend';

export async function onRequest(context: EdgeContext): Promise<Response> {
  return handleEdgeSystemOverview(context.request, context.env, 'cloudflare-pages');
}
