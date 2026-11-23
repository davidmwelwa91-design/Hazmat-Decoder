import { handleEdgeCategorizeFittings, type EdgeContext } from '../../shared/edgeBackend';

export async function onRequest(context: EdgeContext): Promise<Response> {
  return handleEdgeCategorizeFittings(context.request, context.env);
}
