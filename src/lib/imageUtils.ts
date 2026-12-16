/**
 * Comprime uma imagem (data URL ou File) para uma miniatura leve (~6-15 KB)
 * via Canvas API, protegendo a cota do localStorage.
 */
export async function compressThumbnailDataUrl(
  source: string | File,
  maxSize: number = 220,
  quality: number = 0.72
): Promise<string | undefined> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return typeof source === 'string' ? source : undefined;
  }

  let srcUrl = '';
  let revokeAfter = false;
  if (typeof source === 'string') {
    srcUrl = source;
  } else {
    srcUrl = URL.createObjectURL(source);
    revokeAfter = true;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao carregar imagem'));
      el.src = srcUrl;
    });

    const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    // Tenta WebP primeiro (menor tamanho), com fallback para JPEG
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    return undefined;
  } finally {
    if (revokeAfter) URL.revokeObjectURL(srcUrl);
  }
}
