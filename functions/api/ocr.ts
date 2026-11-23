import { handleEdgeOcr, type EdgeContext } from '../../shared/edgeBackend';

export async function onRequest(context: EdgeContext): Promise<Response> {
  return handleEdgeOcr(context.request, context.env);
}
