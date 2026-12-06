import type { AcademicResource, VisualSpec } from '../../types/edvanta';
import { buildSafeExportFilename, triggerBlobDownload } from './docxExport';
import { buildTimelineSvgMarkup } from './visualDownload';

export interface ExportCapability {
  implemented: boolean;
  label: string;
  note: string;
}

export const PDF_PRINT_CAPABILITY: ExportCapability = {
  implemented: true,
  label: 'Print Sheet',
  note: 'Opens browser print dialog when permitted.',
};

export const PDF_DOWNLOAD_CAPABILITY: ExportCapability = {
  implemented: true,
  label: 'Download PDF (.pdf)',
  note: 'Direct PDF download for mobile & preview.',
};

// Keep backwards-compatible export name if referenced elsewhere
export const SERVER_PDF_CAPABILITY = PDF_DOWNLOAD_CAPABILITY;

const PAGE_W = 595.28; // A4 pt
const PAGE_H = 841.89;
const MARGIN = 44;
const CONTENT_W = PAGE_W - MARGIN * 2;
const BOTTOM_LIMIT = PAGE_H - MARGIN;

function hasComplexUnicodeScript(text: string): boolean {
  // Only rasterize non-Latin writing systems (Urdu/Arabic/CJK/etc.) where Helvetica lacks glyphs
  return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0900-\u097F\u4E00-\u9FFF]/.test(
    text
  );
}

function normalizeAsciiMathForPdf(text: string): string {
  return text
    .replace(/→|⇒|⟶/g, '->')
    .replace(/←|⇐/g, '<-')
    .replace(/↔|⇔/g, '<->')
    .replace(/−|–|—/g, '-')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/≈/g, '~=')
    .replace(/×/g, 'x')
    .replace(/÷/g, '/')
    .replace(/±/g, '+/-')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .replace(/θ/g, 'theta')
    .replace(/Δ/g, 'Delta')
    .replace(/Ω/g, 'Ohm')
    .replace(/μ/g, 'u')
    .replace(/°/g, ' deg')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/•/g, '*');
}

function isRtlText(text: string): boolean {
  return /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/.test(text);
}

async function rasterizeSvgStringToPng(
  svgStr: string,
  rawW = 720,
  rawH = 420
): Promise<{ dataUrl: string; widthPt: number; heightPt: number } | null> {
  if (typeof document === 'undefined') return null;
  try {
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    URL.revokeObjectURL(url);

    const scale = 2;
    const c = document.createElement('canvas');
    c.width = Math.round(rawW * scale);
    c.height = Math.round(rawH * scale);
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, rawW, rawH);

    const widthPt = Math.min(CONTENT_W, 480);
    const heightPt = Math.min(340, widthPt * (rawH / Math.max(1, rawW)));
    return {
      dataUrl: c.toDataURL('image/png'),
      widthPt,
      heightPt,
    };
  } catch {
    return null;
  }
}

function buildFallbackNodeGraphSvg(spec: VisualSpec): string | null {
  const nodes = spec.nodes || [];
  if (nodes.length === 0) return null;
  const cols = Math.min(3, Math.max(1, nodes.length));
  const boxW = 200;
  const boxH = 66;
  const gapX = 36;
  const gapY = 34;
  const pad = 28;
  const rows = Math.ceil(nodes.length / cols);
  const w = pad * 2 + cols * boxW + (cols - 1) * gapX;
  const h = 68 + pad + rows * boxH + (rows - 1) * gapY;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const items = nodes
    .map((n, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const x = pad + c * (boxW + gapX);
      const y = 58 + r * (boxH + gapY);
      const arrow =
        idx < nodes.length - 1 && c < cols - 1
          ? `<line x1="${x + boxW}" y1="${y + boxH / 2}" x2="${x + boxW + gapX - 4}" y2="${y + boxH / 2}" stroke="#5B4FE9" stroke-width="2" />`
          : '';
      return `
        <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="10" fill="#FAF9F6" stroke="#5B4FE9" stroke-width="1.5" />
        <text x="${x + 12}" y="${y + 26}" font-family="sans-serif" font-size="13" font-weight="700" fill="#111C35">${esc(n.label.slice(0, 26))}</text>
        ${n.sublabel ? `<text x="${x + 12}" y="${y + 46}" font-family="sans-serif" font-size="11" fill="#4B556B">${esc(n.sublabel.slice(0, 30))}</text>` : ''}
        ${arrow}
      `;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <rect x="0" y="0" width="${w}" height="${h}" fill="#FFFFFF" />
    <text x="${pad}" y="34" font-family="sans-serif" font-size="16" font-weight="700" fill="#111C35">${esc(spec.title)}</text>
    ${items}
  </svg>`;
}

export async function captureVisualDiagramDataUrl(
  containerEl?: HTMLElement | null,
  spec?: VisualSpec
): Promise<{ dataUrl: string; widthPt: number; heightPt: number } | null> {
  if (typeof document === 'undefined') return null;
  if (containerEl) {
    const visualRoot =
      containerEl.querySelector('[aria-label="Visual learning diagram"]') ?? containerEl;

    // Check Chart.js canvas first
    const canvasEl = visualRoot.querySelector('canvas');
    if (canvasEl && canvasEl.width > 0 && canvasEl.height > 0) {
      try {
        const out = document.createElement('canvas');
        out.width = canvasEl.width;
        out.height = canvasEl.height;
        const ctx = out.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, out.width, out.height);
          ctx.drawImage(canvasEl, 0, 0);
          const ratio = out.height / out.width;
          const widthPt = Math.min(CONTENT_W, 460);
          return {
            dataUrl: out.toDataURL('image/png'),
            widthPt,
            heightPt: Math.min(340, widthPt * ratio),
          };
        }
      } catch {
        // Ignore cross-origin canvas errors and try SVG/spec fallback
      }
    }

    // Otherwise serialize largest SVG inside visual section
    const svgs = Array.from(visualRoot.querySelectorAll('svg'));
    const targetSvg = svgs.find((s) => {
      const rect = s.getBoundingClientRect();
      return rect.width > 80 && rect.height > 60;
    });
    if (targetSvg) {
      const clone = targetSvg.cloneNode(true) as SVGSVGElement;
      const vb = targetSvg.viewBox?.baseVal;
      const rect = targetSvg.getBoundingClientRect();
      const rawW = (vb && vb.width > 0 ? vb.width : rect.width) || 640;
      const rawH = (vb && vb.height > 0 ? vb.height : rect.height) || 360;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(rawW));
      clone.setAttribute('height', String(rawH));
      const svgStr = new XMLSerializer().serializeToString(clone);
      const rendered = await rasterizeSvgStringToPng(svgStr, rawW, rawH);
      if (rendered) return rendered;
    }
  }

  // Fallback offscreen synthesis when user triggers PDF export from Explanation or Practice tab
  if (spec) {
    if (spec.visualType === 'timeline' && spec.timelineEvents?.length) {
      const svg = buildTimelineSvgMarkup(spec);
      const h = Math.max(240, 88 + spec.timelineEvents.length * 92);
      return rasterizeSvgStringToPng(svg, 760, h);
    }
    const fallbackSvg = buildFallbackNodeGraphSvg(spec);
    if (fallbackSvg) {
      return rasterizeSvgStringToPng(fallbackSvg, 740, 380);
    }
  }

  return null;
}

function renderUnicodeParagraphToImage(
  text: string,
  fontSizePt: number,
  bold: boolean,
  colorHex: string,
  rtl: boolean
): { dataUrl: string; widthPt: number; heightPt: number } | null {
  if (typeof document === 'undefined') return null;
  const scale = 2;
  const maxWidthPx = Math.round(CONTENT_W * scale);
  const fontSizePx = Math.round(fontSizePt * 1.33 * scale);
  const lineHeightPx = Math.round(fontSizePx * (rtl ? 1.85 : 1.45));

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return null;

  const fontFamily = rtl
    ? '"Noto Nastaliq Urdu", "Plus Jakarta Sans", Arial, sans-serif'
    : '"Plus Jakarta Sans", Arial, sans-serif';
  mCtx.font = `${bold ? '700' : '400'} ${fontSizePx}px ${fontFamily}`;

  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (mCtx.measureText(candidate).width <= maxWidthPx - 16) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  if (lines.length === 0) return null;

  const totalHeightPx = lines.length * lineHeightPx + 10 * scale;
  const canvas = document.createElement('canvas');
  canvas.width = maxWidthPx;
  canvas.height = totalHeightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${bold ? '700' : '400'} ${fontSizePx}px ${fontFamily}`;
  ctx.fillStyle = colorHex;
  ctx.textBaseline = 'top';
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';

  const xPos = rtl ? canvas.width - 4 : 0;
  lines.forEach((ln, idx) => {
    ctx.fillText(ln, xPos, idx * lineHeightPx + 4);
  });

  return {
    dataUrl: canvas.toDataURL('image/png'),
    widthPt: CONTENT_W,
    heightPt: totalHeightPx / scale,
  };
}

export async function generateResourcePdfBlob(
  resource: AcademicResource,
  visualContainerEl?: HTMLElement | null
): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  let y = MARGIN;

  const ensureSpace = (neededPt: number) => {
    if (y + neededPt > BOTTOM_LIMIT) {
      doc.addPage();
      y = MARGIN;
    }
  };

  const addTextBlock = (
    text: string,
    opts?: { size?: number; bold?: boolean; color?: [number, number, number]; hex?: string; gapAfter?: number; indent?: number }
  ) => {
    const clean = text.trim();
    if (!clean) return;
    const size = opts?.size ?? 10.5;
    const bold = opts?.bold ?? false;
    const gapAfter = opts?.gapAfter ?? 8;
    const indent = opts?.indent ?? 0;

    if (hasComplexUnicodeScript(clean)) {
      const img = renderUnicodeParagraphToImage(
        clean,
        size,
        bold,
        opts?.hex ?? '#111C35',
        isRtlText(clean) || resource.extractedParams.language === 'Urdu'
      );
      if (img) {
        ensureSpace(img.heightPt + gapAfter);
        doc.addImage(img.dataUrl, 'PNG', MARGIN + indent, y, img.widthPt - indent, img.heightPt);
        y += img.heightPt + gapAfter;
        return;
      }
    }

    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    const [r, g, b] = opts?.color ?? [17, 28, 53];
    doc.setTextColor(r, g, b);

    const safeText = normalizeAsciiMathForPdf(clean);
    const lines = doc.splitTextToSize(safeText, CONTENT_W - indent) as string[];
    const lineHeight = size * 1.4;
    for (const line of lines) {
      ensureSpace(lineHeight + 2);
      doc.text(line, MARGIN + indent, y);
      y += lineHeight;
    }
    y += gapAfter;
  };

  const addDivider = () => {
    ensureSpace(14);
    doc.setDrawColor(229, 226, 218);
    doc.setLineWidth(0.75);
    doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    y += 14;
  };

  // Header metadata
  const metaParts = [
    resource.extractedParams.documentType,
    resource.extractedParams.grade !== 'General' ? resource.extractedParams.grade : '',
    resource.extractedParams.subject,
    resource.extractedParams.board !== 'General' ? resource.extractedParams.board : '',
    resource.showMarks && resource.extractedParams.totalMarks > 0
      ? `Total Marks: ${resource.extractedParams.totalMarks}`
      : '',
  ].filter(Boolean);

  if (metaParts.length > 0) {
    addTextBlock(metaParts.join('  |  '), {
      size: 9,
      color: [75, 85, 107],
      hex: '#4B556B',
      gapAfter: 6,
    });
  }

  addTextBlock(resource.title, { size: 17, bold: true, gapAfter: 6 });
  if (resource.subtitle) {
    addTextBlock(resource.subtitle, { size: 11, color: [75, 85, 107], hex: '#4B556B', gapAfter: 8 });
  }

  if (resource.showStudentHeader) {
    addTextBlock(
      'Student Name: _____________________   Class/Section: _______________   Date: ____________',
      { size: 9.5, color: [75, 85, 107], hex: '#4B556B', gapAfter: 8 }
    );
  }
  addDivider();

  // Optional Visual Diagram Snapshot
  if (resource.visualSpec) {
    const vs = resource.visualSpec;
    addTextBlock(vs.title, { size: 13, bold: true, gapAfter: 6 });

    const diagramImg = await captureVisualDiagramDataUrl(visualContainerEl, vs);
    if (diagramImg) {
      ensureSpace(diagramImg.heightPt + 12);
      doc.addImage(diagramImg.dataUrl, 'PNG', MARGIN, y, diagramImg.widthPt, diagramImg.heightPt);
      y += diagramImg.heightPt + 12;
    }

    if (vs.summary) {
      addTextBlock(vs.summary, { size: 10.5, gapAfter: 10 });
    }
  }

  // Main format body
  if (resource.renderFormat === 'direct_answer' || resource.renderFormat === 'translation') {
    if (resource.directAnswer) {
      resource.directAnswer.split(/\n{2,}/).forEach((para) => addTextBlock(para));
    }
  }

  if (resource.renderFormat === 'correspondence' && resource.correspondence) {
    const c = resource.correspondence;
    if (c.date) addTextBlock(`Date: ${c.date}`, { size: 10, gapAfter: 4 });
    addTextBlock(`To: ${c.recipient}`, { size: 10.5, bold: true, gapAfter: 4 });
    if (c.sender) addTextBlock(`From: ${c.sender}`, { size: 10, gapAfter: 4 });
    addTextBlock(`Subject: ${c.subjectLine}`, { size: 10.5, bold: true, gapAfter: 12 });
    addTextBlock(c.salutation, { size: 10.5, bold: true, gapAfter: 8 });
    c.bodyParagraphs.forEach((p) => addTextBlock(p, { size: 10.5, gapAfter: 8 }));
    addTextBlock(c.closing, { size: 10.5, gapAfter: 4 });
    addTextBlock(c.signaturePlaceholder, { size: 10.5, bold: true, gapAfter: 10 });
  }

  if (resource.renderFormat === 'lesson_plan' && resource.lessonPlan) {
    const lp = resource.lessonPlan;
    addTextBlock(
      `Class/Grade: ${lp.classGrade}  |  Subject: ${lp.subject}  |  Topic: ${lp.topic}  |  Duration: ${lp.duration}`,
      { size: 10, bold: true, gapAfter: 10 }
    );
    if (lp.learningObjectives.length > 0) {
      addTextBlock('Learning Objectives', { size: 11.5, bold: true, gapAfter: 4 });
      lp.learningObjectives.forEach((o) => addTextBlock(`• ${o}`, { indent: 10, gapAfter: 4 }));
      y += 4;
    }
    if (lp.teachingResources.length > 0) {
      addTextBlock('Teaching Resources', { size: 11.5, bold: true, gapAfter: 4 });
      lp.teachingResources.forEach((r) => addTextBlock(`• ${r}`, { indent: 10, gapAfter: 4 }));
      y += 4;
    }
    if (lp.previousKnowledge) {
      addTextBlock('Previous Knowledge', { size: 11.5, bold: true, gapAfter: 4 });
      addTextBlock(lp.previousKnowledge);
    }
    if (lp.starterActivity) {
      addTextBlock('Starter Activity', { size: 11.5, bold: true, gapAfter: 4 });
      addTextBlock(lp.starterActivity);
    }
    if (lp.teachingProcedure.length > 0) {
      addTextBlock('Teaching Procedure', { size: 11.5, bold: true, gapAfter: 4 });
      lp.teachingProcedure.forEach((s, i) => addTextBlock(`${i + 1}. ${s}`, { indent: 10, gapAfter: 5 }));
      y += 4;
    }
    if (lp.studentParticipation) {
      addTextBlock('Student Participation', { size: 11.5, bold: true, gapAfter: 4 });
      addTextBlock(lp.studentParticipation);
    }
    if (lp.assessment) {
      addTextBlock('Assessment', { size: 11.5, bold: true, gapAfter: 4 });
      addTextBlock(lp.assessment);
    }
    if (lp.differentiation) {
      addTextBlock('Differentiation', { size: 11.5, bold: true, gapAfter: 4 });
      addTextBlock(lp.differentiation);
    }
    if (lp.homework) {
      addTextBlock('Homework', { size: 11.5, bold: true, gapAfter: 4 });
      addTextBlock(lp.homework);
    }
  }

  if (resource.renderFormat === 'math_solution' && resource.mathSolution) {
    const m = resource.mathSolution;
    if (m.given.length > 0) {
      addTextBlock('Given', { size: 11.5, bold: true, gapAfter: 4 });
      m.given.forEach((g) => addTextBlock(`• ${g}`, { indent: 10, gapAfter: 4 }));
    }
    if (m.required) addTextBlock(`Required: ${m.required}`, { bold: true });
    if (m.formula) addTextBlock(`Formula: ${m.formula}`, { bold: true });
    if (m.substitution) addTextBlock(`Substitution: ${m.substitution}`);
    if (m.steps.length > 0) {
      addTextBlock('Step-by-Step Solution', { size: 11.5, bold: true, gapAfter: 4 });
      m.steps.forEach((s, i) => addTextBlock(`${i + 1}. ${s}`, { indent: 10, gapAfter: 5 }));
    }
    addTextBlock(`Final Answer: ${m.finalAnswer}`, { size: 12, bold: true, color: [91, 79, 233], hex: '#5B4FE9' });
    if (m.alternativeCheck) {
      addTextBlock(`Verification Check: ${m.alternativeCheck}`, { size: 10, color: [5, 150, 105], hex: '#059669' });
    }
    if (m.commonMistakes?.length) {
      addTextBlock('Common Mistakes to Avoid', { size: 11, bold: true, gapAfter: 4 });
      m.commonMistakes.forEach((cm) => addTextBlock(`• ${cm}`, { indent: 10, gapAfter: 4 }));
    }
  }

  if (resource.renderFormat === 'science_practical' && resource.sciencePractical) {
    const sp = resource.sciencePractical;
    addTextBlock(`Objective: ${sp.objective}`, { bold: true });
    if (sp.apparatus.length > 0) {
      addTextBlock('Apparatus & Materials', { size: 11.5, bold: true, gapAfter: 4 });
      sp.apparatus.forEach((a) => addTextBlock(`• ${a}`, { indent: 10, gapAfter: 4 }));
    }
    if (sp.procedure.length > 0) {
      addTextBlock('Procedure', { size: 11.5, bold: true, gapAfter: 4 });
      sp.procedure.forEach((p, i) => addTextBlock(`${i + 1}. ${p}`, { indent: 10, gapAfter: 5 }));
    }
    addTextBlock('Observations', { size: 11.5, bold: true, gapAfter: 4 });
    addTextBlock(sp.observations);
    addTextBlock('Result', { size: 11.5, bold: true, gapAfter: 4 });
    addTextBlock(sp.result);
    if (sp.precautions.length > 0) {
      addTextBlock('Precautions', { size: 11.5, bold: true, gapAfter: 4 });
      sp.precautions.forEach((p) => addTextBlock(`• ${p}`, { indent: 10, gapAfter: 4 }));
    }
  }

  if (resource.renderFormat === 'table' && resource.tableData) {
    const td = resource.tableData;
    if (td.caption) addTextBlock(td.caption, { size: 10, color: [75, 85, 107], hex: '#4B556B' });
    if (td.headers.length > 0) {
      addTextBlock(td.headers.join('  |  '), { size: 10, bold: true, gapAfter: 4 });
      addDivider();
      td.rows.forEach((row) => addTextBlock(row.join('  |  '), { size: 9.5, gapAfter: 5 }));
    }
  }

  if (resource.blocks?.length) {
    resource.blocks.forEach((b) => {
      if (b.heading) addTextBlock(b.heading, { size: 12, bold: true, gapAfter: 4 });
      if (b.type === 'dialogue_turn' && b.text) {
        addTextBlock(`${b.speaker || 'Speaker'}: ${b.text}`);
      } else if (b.type === 'code_block' && b.text) {
        if (b.language) {
          addTextBlock(`[Code: ${b.language}]`, { size: 9, bold: true, color: [75, 85, 107], hex: '#4B556B', gapAfter: 2 });
        }
        b.text.split(/\n/).forEach((codeLn) => {
          addTextBlock(codeLn || ' ', { size: 9.5, indent: 12, color: [17, 28, 53], hex: '#111C35', gapAfter: 2 });
        });
        y += 6;
      } else if (b.type === 'bullet_list' && b.items?.length) {
        b.items.forEach((it) => addTextBlock(`• ${it}`, { indent: 10, gapAfter: 4 }));
        y += 4;
      } else if (b.type === 'numbered_list' && b.items?.length) {
        b.items.forEach((it, idx) => addTextBlock(`${idx + 1}. ${it}`, { indent: 10, gapAfter: 4 }));
        y += 4;
      } else if (b.text) {
        addTextBlock(b.text);
      }
    });
  }

  if (resource.renderFormat === 'assessment') {
    if (resource.learningObjectives.length > 0) {
      addTextBlock('Learning Objectives', { size: 11.5, bold: true, gapAfter: 4 });
      resource.learningObjectives.forEach((o) => addTextBlock(`• ${o}`, { indent: 10, gapAfter: 4 }));
      y += 4;
    }
    if (resource.instructions.length > 0) {
      addTextBlock('Instructions', { size: 11.5, bold: true, gapAfter: 4 });
      resource.instructions.forEach((inst, i) => addTextBlock(`${i + 1}. ${inst}`, { indent: 10, gapAfter: 4 }));
      y += 6;
    }
    resource.sections.forEach((sec) => {
      addTextBlock(
        `${sec.title}${resource.showMarks ? ` (${sec.sectionMarks} Marks)` : ''}`,
        { size: 12, bold: true, gapAfter: 4 }
      );
      if (sec.instructions) {
        addTextBlock(sec.instructions, { size: 9.5, color: [75, 85, 107], hex: '#4B556B', gapAfter: 6 });
      }
      sec.questions.forEach((q) => {
        addTextBlock(
          `Q${q.number}. ${q.prompt}${
            resource.showMarks ? ` [${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}]` : ''
          }`,
          { size: 10.5, gapAfter: 4 }
        );
        if (q.options?.length) {
          const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
          q.options.forEach((opt, idx) => {
            addTextBlock(`${letters[idx] ?? idx + 1}. ${opt}`, {
              size: 9.5,
              indent: 16,
              gapAfter: 3,
            });
          });
          y += 4;
        }
      });
      y += 6;
    });

    if (resource.answerKey.length > 0) {
      addDivider();
      addTextBlock('Answer Key & Marking Scheme', { size: 12, bold: true, gapAfter: 6 });
      resource.answerKey.forEach((ak) => {
        addTextBlock(`Q${ak.questionNumber}: ${ak.answer} (${ak.markingNote})`, {
          size: 9.5,
          gapAfter: 4,
        });
      });
      if (resource.markingSchemeNotes) {
        addTextBlock(`Marking Notes: ${resource.markingSchemeNotes}`, {
          size: 9.5,
          color: [75, 85, 107],
          hex: '#4B556B',
        });
      }
    }
  }

  if (resource.subjectTemplate) {
    const st = resource.subjectTemplate;
    addTextBlock(`Subject Breakdown (${st.domain.replace(/_/g, ' ')})`, { size: 12, bold: true, gapAfter: 4 });
    if (st.keyFormulaOrRule) addTextBlock(`Key Formula / Rule: ${st.keyFormulaOrRule}`, { bold: true });
    if (st.unitsAndConditions) addTextBlock(`Units & Conditions: ${st.unitsAndConditions}`, { size: 10 });
    if (st.stagesOrMechanism?.length) {
      addTextBlock('Stages & Mechanism', { size: 11, bold: true, gapAfter: 4 });
      st.stagesOrMechanism.forEach((s, i) => addTextBlock(`${i + 1}. ${s}`, { indent: 8, gapAfter: 4 }));
    }
    if (st.chronologyOrCauses?.length) {
      addTextBlock('Chronology & Factors', { size: 11, bold: true, gapAfter: 4 });
      st.chronologyOrCauses.forEach((c) => addTextBlock(`• ${c.label}: ${c.detail}`, { indent: 8, gapAfter: 4 }));
    }
    if (st.pseudocodeOrCode) {
      addTextBlock(`Code / Pseudocode (${st.pseudocodeOrCode.language})`, { size: 11, bold: true, gapAfter: 4 });
      st.pseudocodeOrCode.code.split(/\n/).forEach((ln) => {
        addTextBlock(ln || ' ', { size: 9.5, indent: 10, gapAfter: 2 });
      });
      if (st.pseudocodeOrCode.expectedOutput) {
        addTextBlock(`Expected Output: ${st.pseudocodeOrCode.expectedOutput}`, { size: 9.5, bold: true, indent: 10, gapAfter: 6 });
      }
    }
    if (st.workedExample) {
      addTextBlock(`Worked Example: ${st.workedExample.problem}`, { size: 10.5, bold: true, gapAfter: 4 });
      st.workedExample.steps.forEach((s, i) => addTextBlock(`${i + 1}. ${s}`, { indent: 8, gapAfter: 4 }));
      addTextBlock(`Result: ${st.workedExample.result}`, { bold: true });
    }
    if (st.realWorldApplication) {
      addTextBlock(`Real-World Application: ${st.realWorldApplication}`, { size: 10 });
    }
    if (st.commonMistakes?.length) {
      addTextBlock('Common Mistakes to Avoid', { size: 11, bold: true, gapAfter: 4 });
      st.commonMistakes.forEach((m) => addTextBlock(`• ${m}`, { indent: 8, gapAfter: 4 }));
    }
    if (st.conceptCheck) {
      addTextBlock(`Knowledge Check: ${st.conceptCheck.question}`, { size: 10, bold: true, gapAfter: 3 });
      addTextBlock(`Answer: ${st.conceptCheck.answer}`, { size: 10, color: [75, 85, 107], hex: '#4B556B' });
    }
  }

  // Remaining Visual Breakdown & Practice
  if (resource.visualSpec) {
    const vs = resource.visualSpec;
    if (vs.components.length > 0) {
      addTextBlock('Key Components & Roles', { size: 11.5, bold: true, gapAfter: 4 });
      vs.components.forEach((c) => addTextBlock(`• ${c.name}: ${c.role}`, { indent: 8, gapAfter: 4 }));
      y += 4;
    }
    if (vs.operationSteps.length > 0) {
      addTextBlock('Step-by-Step Working', { size: 11.5, bold: true, gapAfter: 4 });
      vs.operationSteps.forEach((s, i) => addTextBlock(`${i + 1}. ${s}`, { indent: 8, gapAfter: 4 }));
      y += 4;
    }
    if (vs.keyTakeaway) {
      addTextBlock(`Key Takeaway: ${vs.keyTakeaway}`, {
        size: 10.5,
        bold: true,
        color: [91, 79, 233],
        hex: '#5B4FE9',
      });
    }
    if (vs.practiceQuestion) {
      addTextBlock(`Practice Question: ${vs.practiceQuestion.prompt}`, { size: 10, bold: true, gapAfter: 4 });
      addTextBlock(`Answer: ${vs.practiceQuestion.answer}`, { size: 10, color: [75, 85, 107], hex: '#4B556B' });
    }
  }

  return doc.output('blob');
}

export async function downloadResourcePdf(
  resource: AcademicResource,
  visualContainerEl?: HTMLElement | null
): Promise<{ ok: boolean; message: string }> {
  try {
    const blob = await generateResourcePdfBlob(resource, visualContainerEl);
    triggerBlobDownload(blob, buildSafeExportFilename(resource.title, 'pdf'));
    return {
      ok: true,
      message: 'Downloaded formatted PDF (.pdf) file.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Unable to build PDF (${err.message}). Try Markdown or Word export.`
          : 'Unable to build PDF file. Try Markdown or Word export.',
    };
  }
}

export function printResourceToPdf(_resource: AcademicResource): { ok: boolean; message: string } {
  if (typeof window === 'undefined' || typeof window.print !== 'function') {
    return {
      ok: false,
      message: 'Browser printing is unavailable here. Use "Download PDF (.pdf)" instead.',
    };
  }

  try {
    window.print();
    return {
      ok: true,
      message: 'Print dialog requested. Choose "Save as PDF" — or use "Download PDF (.pdf)" if your preview frame blocks printing.',
    };
  } catch {
    return {
      ok: false,
      message: 'Print dialog is blocked in this browser context. Use "Download PDF (.pdf)" instead.',
    };
  }
}
