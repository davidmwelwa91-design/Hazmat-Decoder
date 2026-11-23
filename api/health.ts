import { assertMethod, handleHealth, type ApiRequest, type ApiResponse } from './_backend.ts';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (!assertMethod(req, res, 'GET')) return;
  await handleHealth(req, res);
}
