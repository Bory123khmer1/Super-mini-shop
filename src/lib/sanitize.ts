const SAFE_EXTERNAL_URL_RE = /^https?:\/\//i;
const SAFE_RASTER_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[a-z0-9+/=\s]+$/i;
const SAFE_SVG_DATA_IMAGE_RE = /^data:image\/svg\+xml(;utf8,|;base64,)/i;
const SAFE_ASSET_PATH_RE = /^\/(src\/)?assets\/[a-z0-9/_\-.]+$/i;

export function sanitizeSafeHref(raw: string | undefined | null): string {
  const val = (raw || '').trim();
  if (!val) return '#';
  if (val.startsWith('@')) {
    const cleanHandle = val.slice(1).replace(/[^a-zA-Z0-9_]/g, '');
    return cleanHandle ? `https://t.me/${cleanHandle}` : '#';
  }
  if (SAFE_EXTERNAL_URL_RE.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return '#';
    }
  }
  if (SAFE_RASTER_DATA_IMAGE_RE.test(val)) {
    return val;
  }
  return '#';
}

export function sanitizeSafeImageSrc(raw: string | undefined | null): string {
  const val = (raw || '').trim();
  if (!val) return '';
  if (SAFE_ASSET_PATH_RE.test(val)) return val;
  if (SAFE_RASTER_DATA_IMAGE_RE.test(val)) return val;
  if (SAFE_SVG_DATA_IMAGE_RE.test(val)) return val;
  if (SAFE_EXTERNAL_URL_RE.test(val)) {
    try {
      const parsed = new URL(val);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
  }
  return '';
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

export function readValidatedImageFile(file: File): Promise<{ok: true; dataUrl: string} | {ok: false; error: string}> {
  return new Promise((resolve) => {
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      resolve({ok: false, error: 'Only PNG, JPG, or WebP images are allowed.'});
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      resolve({ok: false, error: 'Image must be 2 MB or smaller.'});
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => resolve({ok: false, error: 'Could not read image file.'});
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!SAFE_RASTER_DATA_IMAGE_RE.test(dataUrl)) {
        resolve({ok: false, error: 'Invalid image payload format.'});
        return;
      }
      resolve({ok: true, dataUrl});
    };
    reader.readAsDataURL(file);
  });
}
