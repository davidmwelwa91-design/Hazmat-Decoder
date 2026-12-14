import fs from 'fs';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

  describe('Main-Admin-only /api/designer-interpret endpoint authorization', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('rejects active standard users and regular admins with 403', async () => {
      for (const role of ['user', 'admin'] as const) {
        const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
          const url = String(input);
          if (url.includes('identitytoolkit.googleapis.com')) {
            return new Response(
              JSON.stringify({
                users: [{ localId: `${role}-uid`, email: `${role}@hazmat.co`, emailVerified: true }],
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          if (url.includes('firestore.googleapis.com')) {
            return new Response(
              JSON.stringify({
                fields: {
                  role: { stringValue: role },
                  status: { stringValue: 'active' },
                },
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            );
          }
          throw new Error(`Unexpected fetch URL: ${url}`);
        });
        vi.stubGlobal('fetch', fetchMock);

        const mock = createMockResponse();
        const req: ApiRequest = {
          method: 'POST',
          headers: { authorization: 'Bearer test-token' },
          body: { description: '1/2 inch BSP female hose assembly' },
        };
        await handleDesignerInterpret(req, mock.res);
        expect(mock.getStatus()).toBe(403);
        expect(String(mock.getBody().error)).toContain('Insufficient permissions');
      }
    });

    it('allows active Main Admin users past authorization check', async () => {
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('identitytoolkit.googleapis.com')) {
          return new Response(
            JSON.stringify({
              users: [{ localId: 'main-uid', email: 'main@hazmat.co', emailVerified: true }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url.includes('firestore.googleapis.com')) {
          return new Response(
            JSON.stringify({
              fields: {
                role: { stringValue: 'main_admin' },
                status: { stringValue: 'active' },
              },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        throw new Error(`Unexpected fetch URL: ${url}`);
      });
      vi.stubGlobal('fetch', fetchMock);

      const mock = createMockResponse();
      const req: ApiRequest = {
        method: 'POST',
        headers: { authorization: 'Bearer test-token' },
        body: {},
      };
      await handleDesignerInterpret(req, mock.res);
      expect(mock.getStatus()).toBe(400);
    });
  });
});
