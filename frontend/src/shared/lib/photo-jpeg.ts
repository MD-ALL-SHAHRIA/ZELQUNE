import 'server-only';
import { REVALIDATE_SECONDS } from '@/shared/api/server';

/**
 * A photo as JPEG (or PNG), for places that cannot show WebP: share cards and emails. It goes
 * through this app's own image optimizer, which answers JPEG when WebP is not accepted.
 * `width` must be one of the optimizer's sizes (next.config.ts).
 */
export async function photoAsJpeg(
  src: string,
  width: 640 | 1080,
): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  try {
    const origin = `http://127.0.0.1:${process.env.PORT ?? 3100}`;
    const url = `${origin}/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=80`;
    const res = await fetch(url, {
      headers: { accept: 'image/jpeg,image/png' },
      next: { revalidate: REVALIDATE_SECONDS },
    });
    const type = (res.headers.get('content-type') ?? '').split(';')[0] ?? '';
    if (!res.ok || !/^image\/(jpeg|png)$/.test(type)) return null;
    return { bytes: await res.arrayBuffer(), type };
  } catch {
    return null;
  }
}
