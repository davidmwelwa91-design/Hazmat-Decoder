import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import {
  handleCategorizeFittings,
  handleDecodeAi,
  handleDesignerInterpret,
  handleHealth,
  handleOcr,
  handleSystemOverview,
  type ApiRequest,
  type ApiResponse,
} from '../../api/_backend';
import { getUserCapabilities } from '../lib/permissions';

function createMockResponse() {
  let statusCode = 200;
  let jsonBody: unknown = undefined;
  const headers: Record<string, string | string[]> = {};

  const res: ApiResponse = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(body: unknown) {
      jsonBody = body;
      return res;
    },
    setHeader(name: string, value: string | string[]) {
      headers[name] = value;
      return res;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => jsonBody as Record<string, unknown>,
    getHeaders: () => headers,
  };
}

describe('Backend endpoint authentication & security hardening', () => {
  it('allows public GET /api/health', async () => {
    const mock = createMockResponse();
    const req: ApiRequest = { method: 'GET', headers: {} };
    await handleHealth(req, mock.res);
    expect(mock.getStatus()).toBe(200);
    expect(mock.getBody().status).toBe('ok');
  });

  it('rejects unauthenticated requests to /api/ocr, /api/decode-ai, /api/designer-interpret, /api/categorize-fittings, and /api/system-overview with 401', async () => {
    const handlers = [handleOcr, handleDecodeAi, handleDesignerInterpret, handleCategorizeFittings, handleSystemOverview];

    for (const handler of handlers) {
      const mock = createMockResponse();
      const req: ApiRequest = {
        method: 'POST',
        headers: {},
        body: {},
      };
      await handler(req, mock.res);
      expect(mock.getStatus()).toBe(401);
      expect(typeof mock.getBody().error).toBe('string');
      expect(String(mock.getBody().error)).toContain('Bearer');
    }
  });

  it('rejects malformed non-Bearer Authorization headers with 401', async () => {
    const mock = createMockResponse();
    const req: ApiRequest = {
      method: 'POST',
      headers: { authorization: 'Basic abc123' },
      body: {},
    };
    await handleDecodeAi(req, mock.res);
    expect(mock.getStatus()).toBe(401);
  });

  it('ensures removed /api/system-file source inspection endpoints remain deleted', () => {
    const root = process.cwd();
    expect(fs.existsSync(path.join(root, 'api', 'system-file.ts'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'functions', 'api', 'system-file.ts'))).toBe(false);
  });

  it('restricts Workbench access strictly to active Main Admin users', () => {
    expect(getUserCapabilities(null).canAccessWorkbench).toBe(false);
    expect(
      getUserCapabilities({
        uid: 'u1',
        email: 'user@hazmat.co',
        displayName: 'User',
        role: 'user',
        status: 'active',
      }).canAccessWorkbench
    ).toBe(false);
    expect(
      getUserCapabilities({
        uid: 'a1',
        email: 'admin@hazmat.co',
        displayName: 'Admin',
        role: 'admin',
        status: 'active',
      }).canAccessWorkbench
    ).toBe(false);
    expect(
      getUserCapabilities({
        uid: 'm1',
        email: 'main@hazmat.co',
        displayName: 'Main Admin',
        role: 'main_admin',
        status: 'disabled',
      }).canAccessWorkbench
    ).toBe(false);
    expect(
      getUserCapabilities({
        uid: 'm1',
        email: 'main@hazmat.co',
        displayName: 'Main Admin',
        role: 'main_admin',
        status: 'active',
      }).canAccessWorkbench
    ).toBe(true);
  });
});
