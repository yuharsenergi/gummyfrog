export function sanitizeFilename(name: string, ext: string): string {
  const stripped = name.replace(/\.(puml|plantuml|pu|txt|svg|png)$/i, '').trim() || 'diagram';
  const safe = stripped.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'diagram';
  return `${safe}.${ext}`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSvgFile(svgMarkup: string, baseName: string): string {
  const filename = sanitizeFilename(baseName, 'svg');
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  triggerBlobDownload(blob, filename);
  return filename;
}

export interface PngExportOptions {
  svgMarkup: string;
  width: number;
  height: number;
  baseName: string;
  scale?: number;
  backgroundColor?: string | null;
}

export async function exportPngFile({
  svgMarkup,
  width,
  height,
  baseName,
  scale = 2,
  backgroundColor = '#FFFFFF',
}: PngExportOptions): Promise<string> {
  const filename = sanitizeFilename(baseName, 'png');
  const outW = Math.max(1, Math.round(width * scale));
  const outH = Math.max(1, Math.round(height * scale));

  // Use data URI SVG so canvas stays untainted in offline Chromium/Firefox/Safari
  const svgBase64 = btoa(unescape(encodeURIComponent(svgMarkup)));
  const dataUrl = `data:image/svg+xml;base64,${svgBase64}`;

  await new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context is not available in this browser.'));
          return;
        }
        if (backgroundColor) {
          ctx.fillStyle = backgroundColor;
          ctx.fillRect(0, 0, outW, outH);
        }
        ctx.drawImage(img, 0, 0, outW, outH);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to generate PNG file.'));
              return;
            }
            triggerBlobDownload(blob, filename);
            resolve();
          },
          'image/png',
          1.0
        );
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error('Failed to render SVG to PNG image.'));
    img.src = dataUrl;
  });

  return filename;
}
