import type { VercelRequest, VercelResponse } from '@vercel/node';
import https from 'https';
import http from 'http';
import { URL } from 'url';

export const config = {
  api: {
    bodyParser: false, // We need raw body for streaming
  },
};

export default function handler(req: VercelRequest, res: VercelResponse) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, DELETE, PUT, PATCH');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // Strip the /api-proxy prefix; Vercel passes original URL in req.url
  const rawPath = req.url || '/';
  const upstreamPath = rawPath.replace(/^\/api-proxy/, '') || '/';

  const targetUrl = new URL(`https://api.freemodel.dev${upstreamPath}`);

  // Build upstream request headers
  const forwardHeaders: Record<string, string | string[]> = {};
  const allow = ['authorization', 'content-type', 'accept', 'x-request-id', 'content-length'];
  for (const key of allow) {
    const val = req.headers[key];
    if (val !== undefined) {
      forwardHeaders[key] = val as string | string[];
    }
  }
  forwardHeaders['host'] = targetUrl.hostname;

  const lib = targetUrl.protocol === 'https:' ? https : http;

  const proxyReq = lib.request(
    {
      hostname: targetUrl.hostname,
      port: targetUrl.port || (targetUrl.protocol === 'https:' ? 443 : 80),
      path: targetUrl.pathname + (targetUrl.search || ''),
      method: req.method || 'GET',
      headers: forwardHeaders,
    },
    (proxyRes) => {
      res.status(proxyRes.statusCode || 200);

      // Forward response headers, skip problematic ones
      const skip = new Set(['transfer-encoding', 'connection', 'keep-alive']);
      for (const [key, value] of Object.entries(proxyRes.headers)) {
        if (!skip.has(key.toLowerCase()) && value !== undefined) {
          try {
            res.setHeader(key, value as string | string[]);
          } catch {
            // ignore
          }
        }
      }

      proxyRes.pipe(res, { end: true });
    }
  );

  proxyReq.on('error', (err) => {
    console.error('Proxy error:', err);
    if (!res.headersSent) {
      res.status(502).json({ error: 'Bad Gateway', details: err.message });
    }
  });

  // Pipe request body to upstream
  req.pipe(proxyReq, { end: true });
}
