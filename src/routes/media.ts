import { Hono } from 'hono';
import type { Env } from '../env';

export const mediaRoutes = new Hono<{ Bindings: Env }>();

mediaRoutes.get('/api/media/*', async (c) => {
  const key = c.req.path.replace(/^\/api\/media\//, '');
  if (!key || key.includes('..')) {
    return c.text('Bad Request', 400);
  }
  const bucket = c.env?.MEDIA_BUCKET;
  if (!bucket) return c.text('Media storage unavailable', 503);

  let obj = await bucket.get(key);
  if (!obj && !key.startsWith('uploads/')) {
    obj = await bucket.get(`uploads/${key}`);
  }
  if (!obj) return c.text('Not Found', 404);

  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(obj.body, { headers });
});
