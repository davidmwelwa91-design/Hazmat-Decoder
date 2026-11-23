import { handleEdgeSystemFile, type EdgeContext } from '../../shared/edgeBackend';

export async function onRequest(context: EdgeContext): Promise<Response> {
  return handleEdgeSystemFile(context.request, context.env);
}
