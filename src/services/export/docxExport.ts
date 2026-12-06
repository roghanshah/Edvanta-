import type { Paragraph as DocxParagraph, Table as DocxTable, HeadingLevel as DocxHeadingLevel } from 'docx';
import type { AcademicResource } from '../../types/edvanta';
import { captureVisualDiagramDataUrl, type ExportCapability } from './pdfExport';

export const MARKDOWN_EXPORT_CAPABILITY: ExportCapability = {
  implemented: true,
  label: 'Download Markdown (.md)',
  note: 'Structured plain-text Markdown file.',
};

export const DOCX_EXPORT_CAPABILITY: ExportCapability = {
  implemented: true,
  label: 'Download Word (.docx)',
  note: 'Formatted Microsoft Word document.',
};

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  // Keep URL alive briefly so sandboxed iframes & mobile browsers finish reading the Blob
  setTimeout(() => {
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
    URL.revokeObjectURL(url);
  }, 2000);
}

export function buildSafeExportFilename(title: string, extension: string): string {
  const safeName = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return `${safeName || 'edvanta-resource'}.${extension}`;
}

function appendVisualMarkdown(lines: string[], resource: AcademicResource): void {
  const vs = resource.visualSpec;
  if (!vs) return;
  lines.push('');
  lines.push(`## Visual Learning Guide: ${vs.title}`);
  if (vs.summary) {
    lines.push(vs.summary);
    lines.push('');
  }
  if (vs.comparisonSpec) {
    lines.push(`### ${vs.comparisonSpec.left.name} vs ${vs.comparisonSpec.right.name}`);
    lines.push(`**${vs.comparisonSpec.left.name}:**`);
    vs.comparisonSpec.left.points.forEach((p) => lines.push(`- ${p}`));
    lines.push(`**${vs.comparisonSpec.right.name}:**`);
    vs.comparisonSpec.right.points.forEach((p) => lines.push(`- ${p}`));
    if (vs.comparisonSpec.sharedBasis?.length) {
      lines.push(`**Shared / Key Takeaways:** ${vs.comparisonSpec.sharedBasis.join('; ')}`);
    }
    lines.push('');
  } else if (vs.visualType === 'timeline' && vs.timelineEvents?.length) {
    lines.push('### Timeline');
    vs.timelineEvents.forEach((ev, idx) =>
      lines.push(`${idx + 1}. **${ev.dateOrOrder} — ${ev.title}:** ${ev.detail}`)
    );
    lines.push('');
  } else if (vs.mathPlot?.equations?.length) {
    lines.push('### Plotted Equations');
    vs.mathPlot.equations.forEach((eq) => lines.push(`- ${eq.label ? `${eq.label}: ` : ''}\`${eq.expr}\``));
    lines.push('');
  } else if (vs.chartData?.datasets?.length) {
    lines.push('### Chart Data');
    lines.push(`Labels: ${vs.chartData.labels.join(', ')}`);
    vs.chartData.datasets.forEach((ds) => lines.push(`- **${ds.label}:** ${ds.data.join(', ')}`));
    lines.push('');
  } else if (vs.mermaidCode) {
    lines.push('```mermaid');
    lines.push(vs.mermaidCode);
    lines.push('```');
    lines.push('');
  } else if (vs.nodes && vs.nodes.length > 0) {
    lines.push('### Diagram Nodes');
    vs.nodes.forEach((n) => lines.push(`- **${n.label}**${n.sublabel ? ` (${n.sublabel})` : ''}`));
    lines.push('');
  }
  if (vs.components.length > 0) {
    lines.push('### Key Components');
    vs.components.forEach((c) => lines.push(`- **${c.name}:** ${c.role}`));
    lines.push('');
  }
  if (vs.operationSteps.length > 0) {
    lines.push('### Step-by-Step Working');
    vs.operationSteps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    lines.push('');
  }
  if (vs.keyTakeaway) {
    lines.push(`**Key Takeaway:** ${vs.keyTakeaway}`);
    lines.push('');
  }
  if (vs.practiceQuestion) {
    lines.push(`**Practice Question:** ${vs.practiceQuestion.prompt}`);
    lines.push(`_Answer:_ ${vs.practiceQuestion.answer}`);
  }
}

function appendSubjectTemplateMarkdown(lines: string[], resource: AcademicResource): void {
  const st = resource.subjectTemplate;
  if (!st) return;
  lines.push('');
  lines.push(`## Subject Breakdown (${st.domain.replace(/_/g, ' ')})`);
  if (st.keyFormulaOrRule) lines.push(`- **Key Formula / Rule:** ${st.keyFormulaOrRule}`);
  if (st.unitsAndConditions) lines.push(`- **Units & Conditions:** ${st.unitsAndConditions}`);
  if (st.stagesOrMechanism?.length) {
    lines.push('### Stages & Mechanism');
    st.stagesOrMechanism.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  }
  if (st.chronologyOrCauses?.length) {
    lines.push('### Chronology & Factors');
    st.chronologyOrCauses.forEach((c) => lines.push(`- **${c.label}:** ${c.detail}`));
  }
  if (st.pseudocodeOrCode) {
    lines.push(`\`\`\`${st.pseudocodeOrCode.language}`);
    lines.push(st.pseudocodeOrCode.code);
    lines.push('```');
    if (st.pseudocodeOrCode.expectedOutput) {
      lines.push(`**Expected Output:** ${st.pseudocodeOrCode.expectedOutput}`);
    }
  }
  if (st.workedExample) {
    lines.push(`### Worked Example: ${st.workedExample.problem}`);
    st.workedExample.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
    lines.push(`**Result:** ${st.workedExample.result}`);
  }
  if (st.realWorldApplication) lines.push(`**Real-World Application:** ${st.realWorldApplication}`);
  if (st.commonMistakes?.length) {
    lines.push('### Common Mistakes');
    st.commonMistakes.forEach((m) => lines.push(`- ${m}`));
  }
  if (st.conceptCheck) {
    lines.push(`**Knowledge Check:** ${st.conceptCheck.question}`);
    lines.push(`_Answer:_ ${st.conceptCheck.answer}`);
  }
}

export function formatResourceAsMarkdown(resource: AcademicResource): string {
  const lines = [formatResourceBodyMarkdown(resource)];
  if (resource.subjectTemplate) {
    appendSubjectTemplateMarkdown(lines, resource);
  }
  if (resource.visualSpec) {
    appendVisualMarkdown(lines, resource);
  }
  return lines.join('\n');
}

function formatResourceBodyMarkdown(resource: AcademicResource): string {
  const lines: string[] = [];

  if (resource.renderFormat === 'direct_answer' && resource.directAnswer) {
    lines.push(`# ${resource.title}`);
    lines.push('');
    lines.push(resource.directAnswer);
    return lines.join('\n');
  }

  if (resource.renderFormat === 'translation') {
    lines.push(`# ${resource.title}`);
    lines.push('');
    if (resource.directAnswer) {
      lines.push(resource.directAnswer);
    }
    if (resource.blocks?.length) {
      resource.blocks.forEach((b) => {
        if (b.heading) lines.push(`## ${b.heading}`);
        if (b.text) lines.push(b.text);
        lines.push('');
      });
    }
    return lines.join('\n');
  }

  lines.push(`# ${resource.title}`);
  if (resource.subtitle) {
    lines.push(resource.subtitle);
  }
  lines.push('');

  if (resource.renderFormat === 'correspondence' && resource.correspondence) {
    const c = resource.correspondence;
    if (c.date) lines.push(`**Date:** ${c.date}`);
    lines.push(`**To:** ${c.recipient}`);
    if (c.sender) lines.push(`**From:** ${c.sender}`);
    lines.push(`**Subject:** ${c.subjectLine}`);
    lines.push('');
    lines.push(c.salutation);
    lines.push('');
    c.bodyParagraphs.forEach((p) => {
      lines.push(p);
      lines.push('');
    });
    lines.push(c.closing);
    lines.push(c.signaturePlaceholder);
    return lines.join('\n');
  }

  if (resource.renderFormat === 'lesson_plan' && resource.lessonPlan) {
    const lp = resource.lessonPlan;
    lines.push(
      `**Class/Grade:** ${lp.classGrade} | **Subject:** ${lp.subject} | **Topic:** ${lp.topic} | **Duration:** ${lp.duration}`
    );
    lines.push('');
    if (lp.learningObjectives.length > 0) {
      lines.push('## Learning Objectives');
      lp.learningObjectives.forEach((o) => lines.push(`- ${o}`));
      lines.push('');
    }
    if (lp.teachingResources.length > 0) {
      lines.push('## Teaching Resources');
      lp.teachingResources.forEach((r) => lines.push(`- ${r}`));
      lines.push('');
    }
    if (lp.previousKnowledge) {
      lines.push('## Previous Knowledge');
      lines.push(lp.previousKnowledge);
      lines.push('');
    }
    if (lp.starterActivity) {
      lines.push('## Starter Activity');
      lines.push(lp.starterActivity);
      lines.push('');
    }
    if (lp.teachingProcedure.length > 0) {
      lines.push('## Teaching Procedure');
      lp.teachingProcedure.forEach((step, idx) => lines.push(`${idx + 1}. ${step}`));
      lines.push('');
    }
    if (lp.studentParticipation) {
      lines.push('## Student Participation');
      lines.push(lp.studentParticipation);
      lines.push('');
    }
    if (lp.assessment) {
      lines.push('## Assessment');
      lines.push(lp.assessment);
      lines.push('');
    }
    if (lp.differentiation) {
      lines.push('## Differentiation');
      lines.push(lp.differentiation);
      lines.push('');
    }
    if (lp.homework) {
      lines.push('## Homework');
      lines.push(lp.homework);
      lines.push('');
    }
    return lines.join('\n');
  }

  if (resource.renderFormat === 'math_solution' && resource.mathSolution) {
    const m = resource.mathSolution;
    if (m.given.length > 0) {
      lines.push('## Given');
      m.given.forEach((g) => lines.push(`- ${g}`));
      lines.push('');
    }
    if (m.required) {
      lines.push(`**Required:** ${m.required}`);
      lines.push('');
    }
    if (m.formula) {
      lines.push(`**Formula:** ${m.formula}`);
      lines.push('');
    }
    if (m.substitution) {
      lines.push(`**Substitution:** ${m.substitution}`);
      lines.push('');
    }
    if (m.steps.length > 0) {
      lines.push('## Solution Steps');
      m.steps.forEach((s, idx) => lines.push(`${idx + 1}. ${s}`));
      lines.push('');
    }
    lines.push(`**Final Answer:** ${m.finalAnswer}`);
    if (m.alternativeCheck) {
      lines.push(`**Verification Check:** ${m.alternativeCheck}`);
    }
    if (m.commonMistakes?.length) {
      lines.push('### Common Mistakes');
      m.commonMistakes.forEach((cm) => lines.push(`- ${cm}`));
    }
    return lines.join('\n');
  }

  if (resource.renderFormat === 'science_practical' && resource.sciencePractical) {
    const sp = resource.sciencePractical;
    lines.push(`**Objective:** ${sp.objective}`);
    lines.push('');
    if (sp.apparatus.length > 0) {
      lines.push('## Apparatus & Materials');
      sp.apparatus.forEach((a) => lines.push(`- ${a}`));
      lines.push('');
    }
    if (sp.procedure.length > 0) {
      lines.push('## Procedure');
      sp.procedure.forEach((p, idx) => lines.push(`${idx + 1}. ${p}`));
      lines.push('');
    }
    lines.push('## Observations');
    lines.push(sp.observations);
    lines.push('');
    lines.push('## Result');
    lines.push(sp.result);
    lines.push('');
    if (sp.precautions.length > 0) {
      lines.push('## Precautions');
      sp.precautions.forEach((p) => lines.push(`- ${p}`));
      lines.push('');
    }
    return lines.join('\n');
  }

  if (resource.renderFormat === 'table' && resource.tableData) {
    const td = resource.tableData;
    if (td.caption) {
      lines.push(`_${td.caption}_`);
      lines.push('');
    }
    if (td.headers.length > 0) {
      lines.push(`| ${td.headers.join(' | ')} |`);
      lines.push(`| ${td.headers.map(() => '---').join(' | ')} |`);
      td.rows.forEach((r) => {
        lines.push(`| ${r.join(' | ')} |`);
      });
    }
    return lines.join('\n');
  }

  if (resource.renderFormat === 'prose_blocks' && resource.blocks?.length) {
    resource.blocks.forEach((b) => {
      if (b.heading) lines.push(`## ${b.heading}`);
      if (b.type === 'code_block' && b.text) {
        lines.push(`\`\`\`${b.language || ''}`);
        lines.push(b.text);
        lines.push('```');
      } else if (b.type === 'dialogue_turn' && b.text) {
        lines.push(`**${b.speaker || 'Speaker'}:** ${b.text}`);
      } else if (b.type === 'bullet_list' && b.items?.length) {
        b.items.forEach((it) => lines.push(`- ${it}`));
      } else if (b.type === 'numbered_list' && b.items?.length) {
        b.items.forEach((it, idx) => lines.push(`${idx + 1}. ${it}`));
      } else if (b.text) {
        lines.push(b.text);
      }
      lines.push('');
    });
    return lines.join('\n');
  }

  // Assessment (Worksheet, Question Paper, Quiz, MCQs, Homework, Assignment)
  lines.push(
    `**Grade:** ${resource.extractedParams.grade} | **Subject:** ${resource.extractedParams.subject} | **Board:** ${resource.extractedParams.board} | **Difficulty:** ${resource.extractedParams.difficulty}${
      resource.showMarks ? ` | **Total Marks:** ${resource.extractedParams.totalMarks}` : ''
    }`
  );
  lines.push(`**Source Status:** ${resource.groundingNotice}`);
  lines.push('');

  if (resource.learningObjectives.length > 0) {
    lines.push('## Learning Objectives');
    resource.learningObjectives.forEach((obj) => lines.push(`- ${obj}`));
    lines.push('');
  }

  if (resource.instructions.length > 0) {
    lines.push('## Instructions');
    resource.instructions.forEach((inst, i) => lines.push(`${i + 1}. ${inst}`));
    lines.push('');
  }

  resource.sections.forEach((section) => {
    lines.push(
      `## ${section.title}${resource.showMarks ? ` (${section.sectionMarks} Marks)` : ''}`
    );
    if (section.instructions) {
      lines.push(`_${section.instructions}_`);
    }
    lines.push('');
    section.questions.forEach((q) => {
      lines.push(
        `**Q${q.number}.** ${q.prompt}${
          resource.showMarks ? ` _(${q.marks} ${q.marks === 1 ? 'mark' : 'marks'})_` : ''
        }`
      );
      if (q.options && q.options.length > 0) {
        const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        q.options.forEach((opt, idx) => {
          lines.push(`   ${letters[idx] ?? idx + 1}) ${opt}`);
        });
      }
      lines.push('');
    });
  });

  if (resource.answerKey.length > 0) {
    lines.push('## Answer Key & Marking Scheme');
    resource.answerKey.forEach((item) => {
      lines.push(`- **Q${item.questionNumber}:** ${item.answer} — _${item.markingNote}_`);
    });
    if (resource.markingSchemeNotes) {
      lines.push('');
      lines.push(`**Marking Notes:** ${resource.markingSchemeNotes}`);
    }
  }

  return lines.join('\n');
}

export function formatResourceAsPlainText(resource: AcademicResource): string {
  return formatResourceAsMarkdown(resource)
    .replace(/^#{1,3}\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/_(.*?)_/g, '$1')
    .replace(/```[a-z]*\n?/gi, '')
    .trim();
}

export function downloadResourceMarkdown(resource: AcademicResource): void {
  const md = formatResourceAsMarkdown(resource);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, buildSafeExportFilename(resource.title, 'md'));
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array | null {
  try {
    const base64 = dataUrl.split(',')[1];
    if (!base64 || typeof atob !== 'function') return null;
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function generateResourceDocxBlob(
  resource: AcademicResource,
  visualContainerEl?: HTMLElement | null
): Promise<Blob> {
  const {
    AlignmentType,
    BorderStyle,
    Document,
    HeadingLevel,
    ImageRun,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');

  const isUrdu = resource.extractedParams.language === 'Urdu';
  const alignment = isUrdu ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const children: Array<DocxParagraph | DocxTable> = [];

  const makePara = (
    text: string,
    opts?: {
      bold?: boolean;
      italics?: boolean;
      heading?: (typeof DocxHeadingLevel)[keyof typeof DocxHeadingLevel];
      spacingAfter?: number;
      sizeHalfPt?: number;
      color?: string;
    }
  ) =>
    new Paragraph({
      heading: opts?.heading,
      alignment,
      bidirectional: isUrdu,
      spacing: { after: opts?.spacingAfter ?? 120 },
      children: [
        new TextRun({
          text,
          bold: opts?.bold,
          italics: opts?.italics,
          size: opts?.sizeHalfPt,
          color: opts?.color,
          rightToLeft: isUrdu,
        }),
      ],
    });

  const makeLabeledPara = (label: string, value: string, spacingAfter = 100) =>
    new Paragraph({
      alignment,
      bidirectional: isUrdu,
      spacing: { after: spacingAfter },
      children: [
        new TextRun({ text: `${label}: `, bold: true, rightToLeft: isUrdu }),
        new TextRun({ text: value, rightToLeft: isUrdu }),
      ],
    });

  children.push(
    makePara(resource.title, {
      heading: HeadingLevel.HEADING_1,
      bold: true,
      spacingAfter: 80,
      color: '111C35',
    })
  );

  if (resource.subtitle) {
    children.push(makePara(resource.subtitle, { italics: true, spacingAfter: 120, color: '4B556B' }));
  }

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
    children.push(makePara(metaParts.join(' · '), { sizeHalfPt: 20, color: '4B556B', spacingAfter: 160 }));
  }

  if (resource.showStudentHeader) {
    children.push(
      makePara(
        'Student Name: ______________________    Class / Section: ______________    Date: ______________',
        { sizeHalfPt: 20, spacingAfter: 180 }
      )
    );
  }

  // Body by format
  if (resource.renderFormat === 'direct_answer' || resource.renderFormat === 'translation') {
    if (resource.directAnswer) {
      resource.directAnswer.split(/\n+/).forEach((line) => {
        if (line.trim()) children.push(makePara(line.trim()));
      });
    }
  }

  if (resource.renderFormat === 'correspondence' && resource.correspondence) {
    const c = resource.correspondence;
    if (c.date) children.push(makeLabeledPara('Date', c.date));
    children.push(makeLabeledPara('To', c.recipient));
    if (c.sender) children.push(makeLabeledPara('From', c.sender));
    children.push(makeLabeledPara('Subject', c.subjectLine, 180));
    children.push(makePara(c.salutation, { bold: true }));
    c.bodyParagraphs.forEach((p) => children.push(makePara(p)));
    children.push(makePara(c.closing, { spacingAfter: 60 }));
    children.push(makePara(c.signaturePlaceholder, { bold: true }));
  }

  if (resource.renderFormat === 'lesson_plan' && resource.lessonPlan) {
    const lp = resource.lessonPlan;
    children.push(
      makeLabeledPara(
        'Overview',
        `${lp.classGrade} · ${lp.subject} · ${lp.topic} (${lp.duration})`,
        160
      )
    );
    if (lp.learningObjectives.length > 0) {
      children.push(makePara('Learning Objectives', { heading: HeadingLevel.HEADING_2, bold: true }));
      lp.learningObjectives.forEach((o) => children.push(makePara(`• ${o}`, { spacingAfter: 70 })));
    }
    if (lp.teachingResources.length > 0) {
      children.push(makePara('Teaching Resources', { heading: HeadingLevel.HEADING_2, bold: true }));
      lp.teachingResources.forEach((r) => children.push(makePara(`• ${r}`, { spacingAfter: 70 })));
    }
    if (lp.previousKnowledge) {
      children.push(makePara('Previous Knowledge', { heading: HeadingLevel.HEADING_2, bold: true }));
      children.push(makePara(lp.previousKnowledge));
    }
    if (lp.starterActivity) {
      children.push(makePara('Starter Activity', { heading: HeadingLevel.HEADING_2, bold: true }));
      children.push(makePara(lp.starterActivity));
    }
    if (lp.teachingProcedure.length > 0) {
      children.push(makePara('Teaching Procedure', { heading: HeadingLevel.HEADING_2, bold: true }));
      lp.teachingProcedure.forEach((s, i) => children.push(makePara(`${i + 1}. ${s}`, { spacingAfter: 80 })));
    }
    if (lp.studentParticipation) {
      children.push(makePara('Student Participation', { heading: HeadingLevel.HEADING_2, bold: true }));
      children.push(makePara(lp.studentParticipation));
    }
    if (lp.assessment) {
      children.push(makePara('Assessment', { heading: HeadingLevel.HEADING_2, bold: true }));
      children.push(makePara(lp.assessment));
    }
    if (lp.differentiation) {
      children.push(makePara('Differentiation', { heading: HeadingLevel.HEADING_2, bold: true }));
      children.push(makePara(lp.differentiation));
    }
    if (lp.homework) {
      children.push(makePara('Homework', { heading: HeadingLevel.HEADING_2, bold: true }));
      children.push(makePara(lp.homework));
    }
  }

  if (resource.renderFormat === 'math_solution' && resource.mathSolution) {
    const m = resource.mathSolution;
    if (m.given.length > 0) {
      children.push(makePara('Given', { heading: HeadingLevel.HEADING_2, bold: true }));
      m.given.forEach((g) => children.push(makePara(`• ${g}`, { spacingAfter: 70 })));
    }
    if (m.required) children.push(makeLabeledPara('Required', m.required));
    if (m.formula) children.push(makeLabeledPara('Formula', m.formula));
    if (m.substitution) children.push(makeLabeledPara('Substitution', m.substitution));
    if (m.steps.length > 0) {
      children.push(makePara('Solution Steps', { heading: HeadingLevel.HEADING_2, bold: true }));
      m.steps.forEach((s, i) => children.push(makePara(`${i + 1}. ${s}`, { spacingAfter: 80 })));
    }
    children.push(makeLabeledPara('Final Answer', m.finalAnswer, 120));
    if (m.alternativeCheck) {
      children.push(makeLabeledPara('Verification Check', m.alternativeCheck, 120));
    }
    if (m.commonMistakes?.length) {
      children.push(makePara('Common Mistakes to Avoid', { heading: HeadingLevel.HEADING_3, bold: true }));
      m.commonMistakes.forEach((cm) => children.push(makePara(`• ${cm}`, { spacingAfter: 70 })));
    }
  }

  if (resource.renderFormat === 'science_practical' && resource.sciencePractical) {
    const sp = resource.sciencePractical;
    children.push(makeLabeledPara('Objective', sp.objective, 140));
    if (sp.apparatus.length > 0) {
      children.push(makePara('Apparatus & Materials', { heading: HeadingLevel.HEADING_2, bold: true }));
      sp.apparatus.forEach((a) => children.push(makePara(`• ${a}`, { spacingAfter: 70 })));
    }
    if (sp.procedure.length > 0) {
      children.push(makePara('Procedure', { heading: HeadingLevel.HEADING_2, bold: true }));
      sp.procedure.forEach((p, i) => children.push(makePara(`${i + 1}. ${p}`, { spacingAfter: 80 })));
    }
    children.push(makePara('Observations', { heading: HeadingLevel.HEADING_2, bold: true }));
    children.push(makePara(sp.observations));
    children.push(makePara('Result', { heading: HeadingLevel.HEADING_2, bold: true }));
    children.push(makePara(sp.result));
    if (sp.precautions.length > 0) {
      children.push(makePara('Precautions', { heading: HeadingLevel.HEADING_2, bold: true }));
      sp.precautions.forEach((p) => children.push(makePara(`• ${p}`, { spacingAfter: 70 })));
    }
  }

  if (resource.renderFormat === 'table' && resource.tableData && resource.tableData.headers.length > 0) {
    const td = resource.tableData;
    if (td.caption) {
      children.push(makePara(td.caption, { italics: true, color: '4B556B' }));
    }
    const colWidth = Math.floor(9000 / td.headers.length);
    const makeCell = (text: string, isHeader = false) =>
      new TableCell({
        width: { size: colWidth, type: WidthType.DXA },
        shading: isHeader ? { fill: 'F3F1EC' } : undefined,
        borders: {
          top: { style: BorderStyle.SINGLE, size: 1, color: 'E5E2DA' },
          bottom: { style: BorderStyle.SINGLE, size: 1, color: 'E5E2DA' },
          left: { style: BorderStyle.SINGLE, size: 1, color: 'E5E2DA' },
          right: { style: BorderStyle.SINGLE, size: 1, color: 'E5E2DA' },
        },
        children: [makePara(text, { bold: isHeader, spacingAfter: 40 })],
      });

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ children: td.headers.map((h) => makeCell(h, true)) }),
          ...td.rows.map((row) => new TableRow({ children: row.map((cell) => makeCell(cell, false)) })),
        ],
      })
    );
    children.push(makePara('', { spacingAfter: 100 }));
  }

  if (resource.blocks?.length) {
    resource.blocks.forEach((b) => {
      if (b.heading) {
        children.push(makePara(b.heading, { heading: HeadingLevel.HEADING_2, bold: true }));
      }
      if (b.type === 'dialogue_turn' && b.text) {
        children.push(makeLabeledPara(b.speaker || 'Speaker', b.text));
      } else if (b.type === 'code_block' && b.text) {
        if (b.language) {
          children.push(makePara(`Code (${b.language})`, { bold: true, sizeHalfPt: 18, color: '4B556B', spacingAfter: 40 }));
        }
        b.text.split(/\n/).forEach((line) => {
          children.push(
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { after: 30 },
              shading: { fill: 'F3F4F6' },
              children: [new TextRun({ text: line || ' ', font: 'Courier New', size: 19, color: '111C35' })],
            })
          );
        });
        children.push(makePara('', { spacingAfter: 80 }));
      } else if (b.type === 'bullet_list' && b.items?.length) {
        b.items.forEach((it) => children.push(makePara(`• ${it}`, { spacingAfter: 70 })));
      } else if (b.type === 'numbered_list' && b.items?.length) {
        b.items.forEach((it, idx) => children.push(makePara(`${idx + 1}. ${it}`, { spacingAfter: 70 })));
      } else if (b.text) {
        children.push(makePara(b.text));
      }
    });
  }

  if (resource.renderFormat === 'assessment') {
    if (resource.learningObjectives.length > 0) {
      children.push(makePara('Learning Objectives', { heading: HeadingLevel.HEADING_2, bold: true }));
      resource.learningObjectives.forEach((o) => children.push(makePara(`• ${o}`, { spacingAfter: 70 })));
    }
    if (resource.instructions.length > 0) {
      children.push(makePara('Instructions', { heading: HeadingLevel.HEADING_2, bold: true }));
      resource.instructions.forEach((inst, i) =>
        children.push(makePara(`${i + 1}. ${inst}`, { spacingAfter: 70 }))
      );
    }
    resource.sections.forEach((sec) => {
      children.push(
        makePara(`${sec.title}${resource.showMarks ? ` (${sec.sectionMarks} Marks)` : ''}`, {
          heading: HeadingLevel.HEADING_2,
          bold: true,
        })
      );
      if (sec.instructions) children.push(makePara(sec.instructions, { italics: true }));
      sec.questions.forEach((q) => {
        children.push(
          makeLabeledPara(
            `Q${q.number}`,
            `${q.prompt}${resource.showMarks ? ` [${q.marks} ${q.marks === 1 ? 'mark' : 'marks'}]` : ''}`,
            80
          )
        );
        if (q.options?.length) {
          const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
          q.options.forEach((opt, idx) => {
            children.push(makePara(`    ${letters[idx] ?? idx + 1}. ${opt}`, { spacingAfter: 50 }));
          });
        }
      });
    });
    if (resource.answerKey.length > 0) {
      children.push(
        makePara('Answer Key & Marking Scheme', { heading: HeadingLevel.HEADING_2, bold: true })
      );
      resource.answerKey.forEach((ak) => {
        children.push(
          makeLabeledPara(`Q${ak.questionNumber}`, `${ak.answer} (${ak.markingNote})`, 70)
        );
      });
      if (resource.markingSchemeNotes) {
        children.push(makeLabeledPara('Marking Notes', resource.markingSchemeNotes));
      }
    }
  }

  if (resource.subjectTemplate) {
    const st = resource.subjectTemplate;
    children.push(
      makePara(`Subject Breakdown (${st.domain.replace(/_/g, ' ')})`, {
        heading: HeadingLevel.HEADING_2,
        bold: true,
      })
    );
    if (st.keyFormulaOrRule) children.push(makeLabeledPara('Key Formula / Rule', st.keyFormulaOrRule));
    if (st.unitsAndConditions) children.push(makeLabeledPara('Units & Conditions', st.unitsAndConditions));
    if (st.stagesOrMechanism?.length) {
      children.push(makePara('Stages & Mechanism', { heading: HeadingLevel.HEADING_3, bold: true }));
      st.stagesOrMechanism.forEach((s, i) => children.push(makePara(`${i + 1}. ${s}`, { spacingAfter: 70 })));
    }
    if (st.chronologyOrCauses?.length) {
      children.push(makePara('Chronology & Factors', { heading: HeadingLevel.HEADING_3, bold: true }));
      st.chronologyOrCauses.forEach((c) => children.push(makeLabeledPara(c.label, c.detail, 70)));
    }
    if (st.pseudocodeOrCode) {
      children.push(makeLabeledPara(`Code (${st.pseudocodeOrCode.language})`, st.pseudocodeOrCode.code));
      if (st.pseudocodeOrCode.expectedOutput) {
        children.push(makeLabeledPara('Expected Output', st.pseudocodeOrCode.expectedOutput));
      }
    }
    if (st.workedExample) {
      children.push(makeLabeledPara('Worked Example', st.workedExample.problem));
      st.workedExample.steps.forEach((s, i) => children.push(makePara(`${i + 1}. ${s}`, { spacingAfter: 70 })));
      children.push(makeLabeledPara('Result', st.workedExample.result));
    }
    if (st.realWorldApplication) {
      children.push(makeLabeledPara('Real-World Application', st.realWorldApplication));
    }
    if (st.commonMistakes?.length) {
      children.push(makePara('Common Mistakes', { heading: HeadingLevel.HEADING_3, bold: true }));
      st.commonMistakes.forEach((m) => children.push(makePara(`• ${m}`, { spacingAfter: 70 })));
    }
    if (st.conceptCheck) {
      children.push(makeLabeledPara('Knowledge Check', st.conceptCheck.question, 60));
      children.push(makeLabeledPara('Answer', st.conceptCheck.answer));
    }
  }

  if (resource.visualSpec) {
    const vs = resource.visualSpec;
    children.push(
      makePara(`Visual Learning Guide: ${vs.title}`, { heading: HeadingLevel.HEADING_2, bold: true })
    );
    const diagramImg = await captureVisualDiagramDataUrl(visualContainerEl, vs);
    const pngBytes = diagramImg ? dataUrlToUint8Array(diagramImg.dataUrl) : null;
    if (pngBytes && diagramImg) {
      children.push(
        new Paragraph({
          spacing: { after: 140 },
          children: [
            new ImageRun({
              type: 'png',
              data: pngBytes,
              transformation: {
                width: Math.round(diagramImg.widthPt * 1.1),
                height: Math.round(diagramImg.heightPt * 1.1),
              },
            }),
          ],
        })
      );
    }
    if (vs.summary) children.push(makePara(vs.summary));
    if (vs.comparisonSpec) {
      children.push(makeLabeledPara(vs.comparisonSpec.left.name, vs.comparisonSpec.left.points.join('; '), 70));
      children.push(makeLabeledPara(vs.comparisonSpec.right.name, vs.comparisonSpec.right.points.join('; '), 90));
    }
    if (vs.timelineEvents?.length) {
      children.push(makePara('Timeline Events', { heading: HeadingLevel.HEADING_3, bold: true }));
      vs.timelineEvents.forEach((ev, i) =>
        children.push(makeLabeledPara(`${i + 1}. ${ev.dateOrOrder} (${ev.title})`, ev.detail, 70))
      );
    }
    if (vs.mathPlot?.equations?.length) {
      children.push(makePara('Plotted Equations', { heading: HeadingLevel.HEADING_3, bold: true }));
      vs.mathPlot.equations.forEach((eq) =>
        children.push(makePara(`• ${eq.label ? `${eq.label}: ` : ''}${eq.expr}`, { spacingAfter: 60 }))
      );
    }
    if (vs.chartData?.datasets?.length) {
      children.push(makePara('Chart Summary', { heading: HeadingLevel.HEADING_3, bold: true }));
      vs.chartData.datasets.forEach((ds) =>
        children.push(makeLabeledPara(ds.label, ds.data.join(', '), 60))
      );
    }
    if (vs.components.length > 0) {
      children.push(makePara('Key Components', { heading: HeadingLevel.HEADING_3, bold: true }));
      vs.components.forEach((c) => children.push(makeLabeledPara(c.name, c.role, 70)));
    }
    if (vs.operationSteps.length > 0) {
      children.push(makePara('Step-by-Step Working', { heading: HeadingLevel.HEADING_3, bold: true }));
      vs.operationSteps.forEach((s, i) =>
        children.push(makePara(`${i + 1}. ${s}`, { spacingAfter: 70 }))
      );
    }
    if (vs.keyTakeaway) children.push(makeLabeledPara('Key Takeaway', vs.keyTakeaway));
    if (vs.practiceQuestion) {
      children.push(makeLabeledPara('Practice Question', vs.practiceQuestion.prompt, 60));
      children.push(makeLabeledPara('Answer', vs.practiceQuestion.answer));
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

export async function downloadResourceDocx(
  resource: AcademicResource,
  visualContainerEl?: HTMLElement | null
): Promise<void> {
  const blob = await generateResourceDocxBlob(resource, visualContainerEl);
  triggerBlobDownload(blob, buildSafeExportFilename(resource.title, 'docx'));
}
