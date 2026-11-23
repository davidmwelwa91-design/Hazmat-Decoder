import {
  assertMethod,
  handleCategorizeFittings,
  type ApiRequest,
  type ApiResponse,
} from './_backend.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!assertMethod(req, res, 'POST')) return;
  await handleCategorizeFittings(req, res);
}
