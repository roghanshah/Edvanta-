import type { GeniusCardType } from '../../types/edvanta';
import { buildSafeExportFilename, triggerBlobDownload } from './docxExport';
import type { GeniusCardDraft } from '../../utils/geniusCardBuilder';

export type GeniusCardAspect = 'landscape' | 'square';

const CARD_TYPE_TITLES: Record<GeniusCardType, string> = {
  concept_card: 'CONCEPT CARD',
  formula_card: 'FORMULA & SOLUTION CARD',
  quiz_challenge: 'QUIZ CHALLENGE',
  study_milestone: 'STUDY MILESTONE',
};

function isRtlScript(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number,
  rightEdgeX?: number
): number {
  const rtl = isRtlScript(text);
  ctx.save();
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  const drawX = rtl && typeof rightEdgeX === 'number' ? rightEdgeX : x;

  const words = text.split(/\s+/).filter(Boolean);
  let line = '';
  let y = startY;
  let lineCount = 0;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      if (lineCount + 1 >= maxLines) {
        ctx.fillText(`${line.slice(0, Math.max(1, line.length - 1))}…`, drawX, y);
        ctx.restore();
        return y + lineHeight;
      }
      ctx.fillText(line, drawX, y);
      lineCount += 1;
      y += lineHeight;
      line = words[i];
    } else {
      line = testLine;
    }
  }

  if (line && lineCount < maxLines) {
    ctx.fillText(line, drawX, y);
    y += lineHeight;
  }
  ctx.restore();
  return y;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function renderGeniusCardPngBlob(
  draft: GeniusCardDraft,
  aspect: GeniusCardAspect = 'landscape'
): Promise<Blob> {
  const width = aspect === 'square' ? 1080 : 1200;
  const height = aspect === 'square' ? 1080 : 675;
  const pad = 56;
  const contentW = width - pad * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas rendering is unavailable in this browser.');
  }

  // Outer warm editorial backdrop
  ctx.fillStyle = '#FAF9F6';
  ctx.fillRect(0, 0, width, height);

  // Subtle card frame
  drawRoundedRect(ctx, 24, 24, width - 48, height - 48, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E5E2DA';
  ctx.stroke();

  // Deep Navy Top Header Band
  const headerH = 122;
  ctx.save();
  drawRoundedRect(ctx, 24, 24, width - 48, headerH, 24);
  ctx.clip();
  ctx.fillStyle = '#111C35';
  ctx.fillRect(24, 24, width - 48, headerH);
  ctx.restore();
  // Square off bottom corners of header band cleanly
  ctx.fillStyle = '#111C35';
  ctx.fillRect(24, 24 + headerH - 24, width - 48, 24);

  // Header Typography
  ctx.fillStyle = '#A5B4FC';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(
    `${CARD_TYPE_TITLES[draft.cardType]}  ·  ${draft.subject.toUpperCase()}  ·  ${draft.grade.toUpperCase()}`,
    pad,
    68
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('Edvanta Genius', pad, 108);

  // Card Main Title
  let cursorY = 196;
  ctx.fillStyle = '#111C35';
  ctx.font = 'bold 34px sans-serif';
  cursorY = drawWrappedText(ctx, draft.title, pad, cursorY, contentW, 42, 2, width - pad);

  // Key Summary Paragraph
  cursorY += 12;
  ctx.fillStyle = '#334155';
  ctx.font = '22px sans-serif';
  cursorY = drawWrappedText(
    ctx,
    draft.keySummary,
    pad,
    cursorY,
    contentW,
    31,
    aspect === 'square' ? 5 : 3,
    width - pad
  );

  // Formula / Core Highlight Box
  if (draft.formulaOrHighlight && cursorY < height - 210) {
    cursorY += 16;
    const boxH = aspect === 'square' ? 98 : 82;
    drawRoundedRect(ctx, pad, cursorY, contentW, boxH, 14);
    ctx.fillStyle = '#F5F4FF';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#C7D2FE';
    ctx.stroke();

    ctx.fillStyle = '#5B4FE9';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('KEY TAKEAWAY / FORMULA', pad + 20, cursorY + 28);

    ctx.fillStyle = '#111C35';
    ctx.font = 'bold 20px monospace';
    drawWrappedText(ctx, draft.formulaOrHighlight, pad + 20, cursorY + 58, contentW - 40, 26, 2, width - pad - 20);
    cursorY += boxH + 14;
  }

  // Bullet Points (if space remains)
  if (draft.bulletPoints.length > 0 && cursorY < height - 130) {
    cursorY += 14;
    ctx.fillStyle = '#111C35';
    ctx.font = '19px sans-serif';
    for (const point of draft.bulletPoints.slice(0, 3)) {
      if (cursorY > height - 110) break;
      ctx.fillStyle = '#5B4FE9';
      ctx.fillText('•', pad, cursorY);
      ctx.fillStyle = '#334155';
      cursorY = drawWrappedText(ctx, point, pad + 22, cursorY, contentW - 22, 27, 2, width - pad);
      cursorY += 4;
    }
  }

  // Footer Hairline & Brand Tagline
  const footerY = height - 62;
  ctx.strokeStyle = '#E5E2DA';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad, footerY - 24);
  ctx.lineTo(width - pad, footerY - 24);
  ctx.stroke();

  ctx.fillStyle = '#5B4FE9';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('Edvanta Genius · Understand Anything. Visualize Everything.', pad, footerY);

  if (draft.challengeQuestion) {
    ctx.fillStyle = '#4B556B';
    ctx.font = 'bold 16px sans-serif';
    const teaser = 'Includes Quiz Challenge';
    const textW = ctx.measureText(teaser).width;
    ctx.fillText(teaser, width - pad - textW, footerY);
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/png', 0.96)
  );
  if (!blob) {
    throw new Error('Failed to encode Genius Card PNG.');
  }
  return blob;
}

export async function downloadGeniusCardPng(
  draft: GeniusCardDraft,
  aspect: GeniusCardAspect = 'landscape'
): Promise<string> {
  const blob = await renderGeniusCardPngBlob(draft, aspect);
  const filename = buildSafeExportFilename(`${draft.title}-genius-card`, 'png');
  triggerBlobDownload(blob, filename);
  return filename;
}
