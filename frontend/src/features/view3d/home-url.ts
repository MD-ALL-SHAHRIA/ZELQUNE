import { MODELS_VERSION } from './models';

/**
 * Where the phone's own AR viewer finds a piece: Quick Look on iPhone, Scene Viewer on Android.
 * Null when the device has neither. The piece always shows at its real size.
 */
export function homeLink(slug: string, name: string, page: URL, agent: string, quickLook: boolean) {
  const file = (type: string) =>
    new URL(`/ar/${slug}.${type}?v=${MODELS_VERSION}`, page).toString();
  if (quickLook) return `${file('usdz')}#allowsContentScaling=0`;
  // Browsers inside other apps (Facebook, Instagram) cannot hand over to the camera.
  if (!/Android/.test(agent) || /; wv\)|FBAN|FBAV|Instagram/.test(agent)) return null;
  const ask = new URLSearchParams({
    file: file('glb'),
    mode: 'ar_preferred',
    resizable: 'false',
    title: name,
  });
  const back = encodeURIComponent(page.toString());
  return `intent://arvr.google.com/scene-viewer/1.0?${ask}#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;S.browser_fallback_url=${back};end;`;
}
