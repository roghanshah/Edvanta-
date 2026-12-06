import type { VisualSpec } from '../../types/edvanta';
import { buildSafeExportFilename, triggerBlobDownload } from './docxExport';

export interface VisualDownloadResult {
  ok: boolean;
  message: string;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapTextLines(text: string, maxChars = 64): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
    else {
      lines.push(cur);
      cur = w;
    }
    if (lines.length === 3) break;
  }
  if (cur && lines.length < 3) lines.push(cur);
  return lines.length ? lines : [text];
}

/**
 * Generates a standalone clean SVG representation for HTML-based timelines
 * so timeline visuals also export cleanly as SVG & PNG.
 */
export function buildTimelineSvgMarkup(spec: VisualSpec): string {
  const events = spec.timelineEvents || [];
  const rowH = 92;
  const width = 760;
  const height = Math.max(240, 88 + events.length * rowH);

  const itemsSvg = events
    .map((ev, idx) => {
      const y = 76 + idx * rowH;
      const detailLines = wrapTextLines(ev.detail || '', 72);
      return `
        ${
          idx < events.length - 1
            ? `<line x1="48" y1="${y + 20}" x2="48" y2="${y + rowH}" stroke="#D7D2C6" stroke-width="2" />`
            : ''
        }
        <circle cx="48" cy="${y + 18}" r="14" fill="#5B4FE9" />
        <text x="48" y="${y + 22}" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="700" fill="#FFFFFF">${idx + 1}</text>
        <rect x="82" y="${y - 4}" width="646" height="${rowH - 14}" rx="10" fill="#FAF9F6" stroke="#E5E2DA" stroke-width="1.25" />
        <text x="98" y="${y + 16}" font-family="monospace, sans-serif" font-size="11" font-weight="700" fill="#5B4FE9">${escapeXml(ev.dateOrOrder)}</text>
        <text x="98" y="${y + 34}" font-family="sans-serif" font-size="14" font-weight="700" fill="#111C35">${escapeXml(ev.title)}</text>
        ${detailLines
          .map(
            (ln, lIdx) =>
              `<text x="98" y="${y + 52 + lIdx * 15}" font-family="sans-serif" font-size="12" fill="#4B556B">${escapeXml(ln)}</text>`
          )
          .join('')}
      `;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <rect x="0" y="0" width="${width}" height="${height}" fill="#FFFFFF" />
    <text x="32" y="38" font-family="sans-serif" font-size="18" font-weight="700" fill="#111C35">${escapeXml(spec.title)}</text>
    <text x="32" y="56" font-family="sans-serif" font-size="11" font-weight="600" fill="#5B4FE9">Edvanta Genius · Visual Timeline</text>
    ${itemsSvg}
  </svg>`;
}

/**
 * Normalizes SVG markup so it renders reliably both standalone and inside HTMLImageElement/Canvas.
 */
export function sanitizeSvgForExport(rawSvg: string, widthHint = 800, heightHint = 480): string {
  let cleaned = rawSvg
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '');

  if (!/xmlns\s*=/.test(cleaned)) {
    cleaned = cleaned.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  const vbMatch = cleaned.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  let w = widthHint;
  let h = heightHint;
  if (vbMatch) {
    const parts = vbMatch[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && Number.isFinite(parts[2]) && Number.isFinite(parts[3]) && parts[2] > 0 && parts[3] > 0) {
      w = parts[2];
      h = parts[3];
    }
  }

  // Ensure explicit pixel width/height attributes on root <svg> for Canvas rasterization
  cleaned = cleaned.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    const withoutSize = attrs
      .replace(/\swidth\s*=\s*["'][^"']*["']/gi, '')
      .replace(/\sheight\s*=\s*["'][^"']*["']/gi, '');
    return `<svg${withoutSize} width="${Math.round(w)}" height="${Math.round(h)}">`;
  });

  // Ensure white background rectangle right after <svg...> if none exists near the start
  if (!/<rect[^>]+x=["']0["'][^>]+y=["']0["']/i.test(cleaned.slice(0, 600))) {
    cleaned = cleaned.replace(
      /(<svg\b[^>]*>)/i,
      `$1<rect x="0" y="0" width="${Math.round(w)}" height="${Math.round(h)}" fill="#FFFFFF" />`
    );
  }

  return cleaned;
}

function findPrimarySvgElement(containerEl: HTMLElement): SVGSVGElement | null {
  const explicit = containerEl.querySelector('svg[role="img"]');
  if (explicit instanceof SVGSVGElement) return explicit;

  const svgs = Array.from(containerEl.querySelectorAll('svg'));
  let best: SVGSVGElement | null = null;
  let bestArea = 0;
  for (const svg of svgs) {
    const rect = svg.getBoundingClientRect();
    const area = rect.width * rect.height;
    if (rect.width >= 100 && area > bestArea) {
      best = svg;
      bestArea = area;
    }
  }
  return best || (svgs[0] instanceof SVGSVGElement ? svgs[0] : null);
}

function extractSvgSource(
  containerEl: HTMLElement | null,
  spec: VisualSpec
): { svgMarkup: string; width: number; height: number } | null {
  if (containerEl) {
    const svgEl = findPrimarySvgElement(containerEl);
    if (svgEl) {
      const rect = svgEl.getBoundingClientRect();
      const vb = svgEl.viewBox?.baseVal;
      const w = vb && vb.width > 0 ? vb.width : Math.max(640, Math.round(rect.width || 800));
      const h = vb && vb.height > 0 ? vb.height : Math.max(360, Math.round(rect.height || 480));
      const serialized = new XMLSerializer().serializeToString(svgEl);
      return {
        svgMarkup: sanitizeSvgForExport(serialized, w, h),
        width: w,
        height: h,
      };
    }
  }

  if (spec.visualType === 'timeline' && spec.timelineEvents?.length) {
    const timelineSvg = buildTimelineSvgMarkup(spec);
    const height = Math.max(240, 88 + spec.timelineEvents.length * 92);
    return { svgMarkup: timelineSvg, width: 760, height };
  }

  return null;
}

export function downloadVisualAsSvg(
  containerEl: HTMLElement | null,
  spec: VisualSpec
): VisualDownloadResult {
  if (spec.visualType === 'statistical_chart' && containerEl?.querySelector('canvas')) {
    return {
      ok: false,
      message: 'Statistical charts render on Canvas — use Download PNG for crisp chart export.',
    };
  }

  const extracted = extractSvgSource(containerEl, spec);
  if (!extracted) {
    return {
      ok: false,
      message: 'Switch to the diagram view first to download the SVG diagram.',
    };
  }

  const blob = new Blob([extracted.svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const filename = buildSafeExportFilename(`${spec.title}-diagram`, 'svg');
  triggerBlobDownload(blob, filename);
  return {
    ok: true,
    message: `Downloaded ${filename}`,
  };
}

export async function downloadVisualAsPng(
  containerEl: HTMLElement | null,
  spec: VisualSpec
): Promise<VisualDownloadResult> {
  // 1. Direct Canvas path (Chart.js statistical charts)
  const canvasEl = containerEl?.querySelector('canvas');
  if (canvasEl instanceof HTMLCanvasElement && canvasEl.width > 0 && canvasEl.height > 0) {
    const scale = 2;
    const padX = 48;
    const headerH = 72;
    const footerH = 44;
    const outW = Math.max(960, canvasEl.width) + padX * 2;
    const outH = Math.max(520, canvasEl.height * (960 / canvasEl.width)) + headerH + footerH;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = outW;
    outCanvas.height = outH;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) {
      return { ok: false, message: 'Canvas PNG export is unavailable in this browser.' };
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
    ctx.fillStyle = '#111C35';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(spec.title, padX, 42, outW - padX * 2);
    ctx.drawImage(canvasEl, padX, headerH, outW - padX * 2, outH - headerH - footerH);
    ctx.fillStyle = '#5B4FE9';
    ctx.font = '600 14px sans-serif';
    ctx.fillText('Edvanta Genius · Visual Learning Engine', padX, outH - 16);

    const blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob(resolve, 'image/png', 0.96)
    );
    if (!blob) {
      return { ok: false, message: 'Failed to encode PNG image.' };
    }
    const filename = buildSafeExportFilename(`${spec.title}-visual`, 'png');
    triggerBlobDownload(blob, filename);
    void scale;
    return { ok: true, message: `Downloaded ${filename}` };
  }

  // 2. SVG -> High-Resolution 2x Canvas -> PNG path
  const extracted = extractSvgSource(containerEl, spec);
  if (!extracted) {
    return {
      ok: false,
      message: 'No exportable visual canvas is currently active.',
    };
  }

  const svgBlob = new Blob([extracted.svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('SVG rasterization error'));
      image.src = svgUrl;
    });

    const targetW = 1600;
    const ratio = extracted.height / Math.max(1, extracted.width);
    const drawH = Math.round(targetW * ratio);
    const padX = 48;
    const headerH = 74;
    const footerH = 44;

    const canvas = document.createElement('canvas');
    canvas.width = targetW + padX * 2;
    canvas.height = drawH + headerH + footerH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { ok: false, message: 'Canvas PNG export is unavailable in this browser.' };
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#111C35';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(spec.title, padX, 46, targetW);

    ctx.drawImage(img, padX, headerH, targetW, drawH);

    ctx.fillStyle = '#5B4FE9';
    ctx.font = '600 16px sans-serif';
    ctx.fillText('Edvanta Genius · Understand Anything. Visualize Everything.', padX, canvas.height - 16);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png', 0.96)
    );
    if (!pngBlob) {
      return { ok: false, message: 'Unable to create PNG blob in this browser.' };
    }
    const filename = buildSafeExportFilename(`${spec.title}-diagram`, 'png');
    triggerBlobDownload(pngBlob, filename);
    return { ok: true, message: `Downloaded ${filename}` };
  } catch {
    return {
      ok: false,
      message: 'PNG export failed on this diagram; try Download SVG instead.',
    };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
