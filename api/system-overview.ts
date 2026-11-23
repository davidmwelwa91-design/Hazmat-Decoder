import {
  assertMethod,
  handleSystemOverview,
  type ApiRequest,
  type ApiResponse,
} from './_backend.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!assertMethod(req, res, 'GET')) return;
  await handleSystemOverview(req, res);
}
