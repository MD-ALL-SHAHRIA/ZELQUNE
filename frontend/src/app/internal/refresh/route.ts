import { revalidatePath } from 'next/cache';
import { timingSafeEqual } from 'node:crypto';

/**
 * Called by the gateway right after someone saves a change in the dashboard: drops every cached
 * page and its data, so the next visit shows the change instead of waiting for the 60 s window.
 * Without REVALIDATE_SECRET the route does not exist.
 */
export function POST(request: Request): Response {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return new Response(null, { status: 404 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response(null, { status: 401 });
  }
  revalidatePath('/', 'layout');
  return new Response(null, { status: 204 });
}
