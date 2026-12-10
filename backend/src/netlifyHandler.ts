import serverless from 'serverless-http';
import { createApp } from './app.js';
import { flushDatabaseToPersistence, initDatabase } from './db/database.js';

const app = createApp();
const expressHandler = serverless(app, {
  binary: ['application/x-sqlite3', 'application/octet-stream'],
});

interface ServerlessHttpV2Response {
  statusCode?: number;
  headers?: Record<string, string | number | boolean>;
  cookies?: string[];
  body?: string;
  isBase64Encoded?: boolean;
}

export async function handleNetlifyRequest(
  req: Request,
  context: Record<string, unknown>
): Promise<Response> {
  await initDatabase();

  const url = new URL(req.url);
  const headers: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    // 让 Netlify Edge 层统一负责响应压缩，避免 Lambda 内重复编码
    if (lower === 'accept-encoding') return;
    headers[lower] = value;
  });

  const bodyBuf =
    req.method === 'GET' || req.method === 'HEAD'
      ? Buffer.alloc(0)
      : Buffer.from(await req.arrayBuffer());

  const v2Event = {
    version: '2.0',
    routeKey: '$default',
    rawPath: url.pathname,
    rawQueryString: url.search.startsWith('?') ? url.search.slice(1) : url.search,
    headers,
    requestContext: {
      http: {
        method: req.method,
        path: url.pathname,
        sourceIp: headers['x-nf-client-connection-ip'] || '127.0.0.1',
      },
    },
    body: bodyBuf.toString('base64'),
    isBase64Encoded: true,
  };

  try {
    const result = (await expressHandler(
      v2Event as never,
      context as never
    )) as ServerlessHttpV2Response;

    const resHeaders = new Headers();
    if (result.headers) {
      for (const [k, v] of Object.entries(result.headers)) {
        if (k.toLowerCase() === 'content-length') continue;
        if (v !== undefined && v !== null) {
          resHeaders.set(k, String(v));
        }
      }
    }
    if (Array.isArray(result.cookies)) {
      for (const c of result.cookies) {
        resHeaders.append('set-cookie', c);
      }
    }

    const outBody = result.isBase64Encoded
      ? Buffer.from(result.body ?? '', 'base64')
      : (result.body ?? '');

    return new Response(outBody, {
      status: result.statusCode || 200,
      headers: resHeaders,
    });
  } finally {
    await flushDatabaseToPersistence();
  }
}
