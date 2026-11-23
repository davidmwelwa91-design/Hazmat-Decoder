import { handleEdgeDecodeAi, type EdgeContext } from '../../shared/edgeBackend';

export async function onRequest(context: EdgeContext): Promise<Response> {
  return handleEdgeDecodeAi(context.request, context.env);
}
