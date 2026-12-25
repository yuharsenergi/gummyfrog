import type {
  ActivityAst,
  ActivityNode,
  ClassAst,
  ClassEntity,
  DiagramTheme,
  DiagramThemeId,
  GenericGraphAst,
  GraphNode,
  MindMapAst,
  MindMapNode,
  RenderResult,
  SequenceAst,
  SequenceParticipant,
} from '../types/plantuml';
import { parsePlantUml } from './plantumlParser';
import { DIAGRAM_THEMES } from './plantumlThemes';

export interface RenderOptions {
  themeId?: DiagramThemeId;
  transparent?: boolean;
  padding?: number;
}

const FONT_SANS =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const FONT_MONO =
  '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function estimateTextWidth(text: string, fontSize = 13, bold = false): number {
  let w = 0;
  const factor = bold ? 0.62 : 0.56;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/[A-ZWM]/.test(ch)) w += fontSize * (factor + 0.14);
    else if (/[il.,;:'!|]/.test(ch)) w += fontSize * 0.3;
    else if (ch === ' ') w += fontSize * 0.32;
    else w += fontSize * factor;
  }
  return w;
}

function splitLines(text: string): string[] {
  return text.split('\n').map((s) => s.trimEnd());
}

function maxLineWidth(text: string, fontSize = 13, bold = false): number {
  const lines = splitLines(text);
  return Math.max(0, ...lines.map((l) => estimateTextWidth(l, fontSize, bold)));
}

function renderMultilineText(
  text: string,
  x: number,
  y: number,
  options: {
    fontSize?: number;
    lineHeight?: number;
    fill?: string;
    anchor?: 'start' | 'middle' | 'end';
    weight?: number | string;
    style?: 'normal' | 'italic';
    fontFamily?: string;
  } = {}
): string {
  const {
    fontSize = 13,
    lineHeight = fontSize * 1.35,
    fill = '#0F172A',
    anchor = 'middle',
    weight = 400,
    style = 'normal',
    fontFamily = FONT_SANS,
  } = options;
  const lines = splitLines(text);
  const startY = y - ((lines.length - 1) * lineHeight) / 2;
  return lines
    .map((line, i) => {
      const ly = startY + i * lineHeight;
      return `<text x="${x.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="central" font-family="${escapeXml(fontFamily)}" font-size="${fontSize}" font-weight="${weight}" font-style="${style}" fill="${fill}">${escapeXml(line)}</text>`;
    })
    .join('\n');
}

function renderHeaderFooter(
  title: string | undefined,
  header: string | undefined,
  footer: string | undefined,
  totalWidth: number,
  totalHeight: number,
  theme: DiagramTheme
): { topOffset: number; bottomOffset: number; svg: string } {
  const parts: string[] = [];
  let topOffset = 0;
  let bottomOffset = 0;

  if (header) {
    parts.push(
      `<text x="${(totalWidth - 24).toFixed(1)}" y="20" text-anchor="end" font-family="${escapeXml(FONT_SANS)}" font-size="11" fill="${theme.mutedText}">${escapeXml(header)}</text>`
    );
    topOffset += 22;
  }

  if (title) {
    const titleY = topOffset + 26;
    parts.push(
      `<text x="${(totalWidth / 2).toFixed(1)}" y="${titleY}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="18" font-weight="700" fill="${theme.text}">${escapeXml(title)}</text>`
    );
    topOffset += 46;
  }

  if (footer) {
    parts.push(
      `<text x="${(totalWidth / 2).toFixed(1)}" y="${(totalHeight - 16).toFixed(1)}" text-anchor="middle" font-family="${escapeXml(FONT_SANS)}" font-size="11" fill="${theme.mutedText}">${escapeXml(footer)}</text>`
    );
    bottomOffset = 28;
  }

  return { topOffset, bottomOffset, svg: parts.join('\n') };
}

function wrapSvg(
  width: number,
  height: number,
  content: string,
  defs: string,
  theme: DiagramTheme,
  transparent: boolean
): string {
  const w = Math.max(240, Math.ceil(width));
  const h = Math.max(140, Math.ceil(height));
  const bg = transparent
    ? ''
    : `<rect x="0" y="0" width="${w}" height="${h}" fill="${theme.background}" />`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img">
  <defs>
    ${defs}
  </defs>
  ${bg}
  ${content}
</svg>`;
}

function safeColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  return /^#[0-9a-fA-F]{3,8}$/.test(color) || /^[a-zA-Z]+$/.test(color) ? color : fallback;
}

function renderFoldedNote(
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  theme: DiagramTheme,
  customColor?: string
): string {
  const fill = safeColor(customColor, theme.noteBg);
  const fold = 10;
  const d = `M ${x} ${y} L ${x + w - fold} ${y} L ${x + w} ${y + fold} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
  const foldPath = `M ${x + w - fold} ${y} L ${x + w - fold} ${y + fold} L ${x + w} ${y + fold}`;
  return `<g>
    <path d="${d}" fill="${fill}" stroke="${theme.noteBorder}" stroke-width="1.2" />
    <path d="${foldPath}" fill="none" stroke="${theme.noteBorder}" stroke-width="1.2" />
    ${renderMultilineText(text, x + w / 2, y + h / 2, {
      fontSize: 11.5,
      fill: theme.noteText,
      anchor: 'middle',
    })}
  </g>`;
}

/* -------------------------------------------------------------------------- */
/*                             Sequence Renderer                              */
/* -------------------------------------------------------------------------- */

function renderParticipantHeader(
  p: SequenceParticipant,
  cx: number,
  y: number,
  boxW: number,
  boxH: number,
  theme: DiagramTheme
): string {
  const fill = safeColor(p.color, theme.surface);
  const x = cx - boxW / 2;

  if (p.kind === 'actor') {
    const headY = y + 8;
    return `<g>
      <circle cx="${cx}" cy="${headY}" r="7.5" fill="${fill}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx}" y1="${headY + 7.5}" x2="${cx}" y2="${headY + 23}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx - 11}" y1="${headY + 13}" x2="${cx + 11}" y2="${headY + 13}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx}" y1="${headY + 23}" x2="${cx - 9}" y2="${headY + 35}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx}" y1="${headY + 23}" x2="${cx + 9}" y2="${headY + 35}" stroke="${theme.border}" stroke-width="1.6" />
      ${renderMultilineText(p.label, cx, y + boxH - 11, {
        fontSize: 12.5,
        weight: 600,
        fill: theme.text,
      })}
    </g>`;
  }

  if (p.kind === 'database') {
    const dbW = Math.min(boxW, Math.max(88, maxLineWidth(p.label, 12.5, true) + 28));
    const dbX = cx - dbW / 2;
    const ry = 7;
    const dbTop = y + 6;
    const dbBot = y + boxH - 6;
    const bodyD = `M ${dbX} ${dbTop + ry} L ${dbX} ${dbBot - ry} A ${dbW / 2} ${ry} 0 0 0 ${dbX + dbW} ${dbBot - ry} L ${dbX + dbW} ${dbTop + ry} Z`;
    return `<g>
      <path d="${bodyD}" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      <ellipse cx="${cx}" cy="${dbTop + ry}" rx="${dbW / 2}" ry="${ry}" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      ${renderMultilineText(p.label, cx, (dbTop + ry + dbBot) / 2 + 2, {
        fontSize: 12.5,
        weight: 600,
        fill: theme.text,
      })}
    </g>`;
  }

  if (p.kind === 'queue') {
    const qW = boxW;
    const qH = boxH - 12;
    const qY = y + 6;
    const rx = 8;
    const bodyD = `M ${x + rx} ${qY} L ${x + qW - rx} ${qY} A ${rx} ${qH / 2} 0 0 1 ${x + qW - rx} ${qY + qH} L ${x + rx} ${qY + qH} A ${rx} ${qH / 2} 0 0 1 ${x + rx} ${qY} Z`;
    return `<g>
      <path d="${bodyD}" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      <ellipse cx="${x + qW - rx}" cy="${qY + qH / 2}" rx="${rx}" ry="${qH / 2}" fill="${theme.surfaceAlt}" stroke="${theme.border}" stroke-width="1.5" />
      ${renderMultilineText(p.label, cx - 3, qY + qH / 2, {
        fontSize: 12.5,
        weight: 600,
        fill: theme.text,
      })}
    </g>`;
  }

  if (p.kind === 'collections') {
    return `<g>
      <rect x="${x + 5}" y="${y + 3}" width="${boxW}" height="${boxH - 10}" rx="5" fill="${theme.surfaceAlt}" stroke="${theme.border}" stroke-width="1.3" />
      <rect x="${x}" y="${y + 8}" width="${boxW}" height="${boxH - 10}" rx="5" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      ${renderMultilineText(p.label, cx, y + 8 + (boxH - 10) / 2, {
        fontSize: 12.5,
        weight: 600,
        fill: theme.text,
      })}
    </g>`;
  }

  return `<g>
    <rect x="${x}" y="${y + 6}" width="${boxW}" height="${boxH - 12}" rx="6" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
    ${renderMultilineText(p.label, cx, y + boxH / 2, {
      fontSize: 12.5,
      weight: 600,
      fill: theme.text,
    })}
  </g>`;
}

function renderSequence(
  ast: SequenceAst,
  theme: DiagramTheme,
  transparent: boolean,
  padding: number
): { svg: string; width: number; height: number; elementCount: number } {
  const parts = ast.participants;
  if (parts.length === 0) {
    const svg = wrapSvg(
      420,
      180,
      renderMultilineText('Add a participant or message, e.g.:\nUser -> Server: Request', 210, 90, {
        fill: theme.mutedText,
        fontSize: 13,
      }),
      '',
      theme,
      transparent
    );
    return { svg, width: 420, height: 180, elementCount: 0 };
  }

  const boxH = 58;
  const colWidths = parts.map((p) => Math.max(108, maxLineWidth(p.label, 12.5, true) + 34));

  // Compute centers ensuring enough gap for message labels
  const centers: number[] = [];
  const baseGap = 56;
  const minCenterGap = 152;
  const pIndex = new Map<string, number>();
  parts.forEach((p, i) => pIndex.set(p.id, i));

  // First pass: base positions
  let cursor = 0;
  for (let i = 0; i < parts.length; i++) {
    if (i === 0) {
      cursor = colWidths[i] / 2;
    } else {
      const needed = Math.max(minCenterGap, colWidths[i - 1] / 2 + colWidths[i] / 2 + baseGap);
      cursor += needed;
    }
    centers.push(cursor);
  }

  // Expand adjacent gaps if direct messages have long labels
  for (const item of ast.items) {
    if (item.type !== 'message') continue;
    const fi = pIndex.get(item.from);
    const ti = pIndex.get(item.to);
    if (fi === undefined || ti === undefined || fi === ti) continue;
    const lo = Math.min(fi, ti);
    const hi = Math.max(fi, ti);
    const labelText = item.number ? `${item.number}. ${item.label}` : item.label;
    const neededSpan = maxLineWidth(labelText, 12) + 42;
    const currentSpan = centers[hi] - centers[lo];
    if (neededSpan > currentSpan) {
      const extra = (neededSpan - currentSpan) / (hi - lo);
      for (let k = lo + 1; k < parts.length; k++) {
        centers[k] += extra * Math.min(k - lo, hi - lo);
      }
    }
  }

  // Compute vertical timeline
  const topHeaderGap = (ast.header ? 22 : 0) + (ast.title ? 46 : 0);
  const footerGap = ast.footer ? 28 : 0;
  const startX = padding + 32;
  const shiftedCenters = centers.map((c) => c + startX);
  const lastRight = shiftedCenters[parts.length - 1] + colWidths[parts.length - 1] / 2;

  const headerY = padding + topHeaderGap;
  let y = headerY + boxH + 28;

  const activationStacks = new Map<string, number[]>();
  const activationRects: { pId: string; yStart: number; yEnd: number; depth: number }[] = [];
  const blockStack: {
    keyword: string;
    label: string;
    yStart: number;
    minX: number;
    maxX: number;
    elseYs: { y: number; label: string }[];
  }[] = [];
  const finishedBlocks: typeof blockStack = [];
  const bodySvg: string[] = [];
  const blockSvg: string[] = [];

  let extraRight = 0;

  for (const item of ast.items) {
    if (item.type === 'activate') {
      const stack = activationStacks.get(item.target) ?? [];
      stack.push(y - 6);
      activationStacks.set(item.target, stack);
      continue;
    }
    if (item.type === 'deactivate') {
      const stack = activationStacks.get(item.target) ?? [];
      const yStart = stack.pop();
      if (yStart !== undefined) {
        activationRects.push({
          pId: item.target,
          yStart,
          yEnd: Math.max(yStart + 16, y),
          depth: stack.length,
        });
      }
      continue;
    }
    if (item.type === 'blockStart') {
      const pad = 16 + blockStack.length * 8;
      blockStack.push({
        keyword: item.keyword,
        label: item.label,
        yStart: y,
        minX: startX - pad,
        maxX: lastRight + pad - 14,
        elseYs: [],
      });
      y += 32;
      continue;
    }
    if (item.type === 'blockElse') {
      const top = blockStack[blockStack.length - 1];
      if (top) {
        top.elseYs.push({ y, label: item.label });
        y += 28;
      }
      continue;
    }
    if (item.type === 'blockEnd') {
      const top = blockStack.pop();
      if (top) {
        finishedBlocks.push(top);
        // Save end y by appending to SVG right away
        const bHeight = Math.max(40, y - top.yStart + 8);
        const bw = top.maxX - top.minX;
        const tabText = top.keyword;
        const tabW = Math.max(48, estimateTextWidth(tabText, 11, true) + 20);
        const tabH = 21;
        const tabPath = `M ${top.minX} ${top.yStart} L ${top.minX + tabW} ${top.yStart} L ${top.minX + tabW} ${top.yStart + tabH - 6} L ${top.minX + tabW - 6} ${top.yStart + tabH} L ${top.minX} ${top.yStart + tabH} Z`;
        let s = `<g>
          <rect x="${top.minX}" y="${top.yStart}" width="${bw}" height="${bHeight}" rx="3" fill="${theme.groupBg}" fill-opacity="0.45" stroke="${theme.groupBorder}" stroke-width="1.3" />
          <path d="${tabPath}" fill="${theme.groupHeaderBg}" stroke="${theme.groupBorder}" stroke-width="1.2" />
          <text x="${top.minX + tabW / 2 - 1}" y="${top.yStart + tabH / 2}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11" font-weight="700" fill="${theme.text}">${escapeXml(tabText)}</text>`;
        if (top.label) {
          s += `<text x="${top.minX + tabW + 10}" y="${top.yStart + tabH / 2}" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11.5" font-weight="600" fill="${theme.mutedText}">[${escapeXml(top.label)}]</text>`;
        }
        for (const el of top.elseYs) {
          s += `<line x1="${top.minX}" y1="${el.y}" x2="${top.maxX}" y2="${el.y}" stroke="${theme.groupBorder}" stroke-width="1.1" stroke-dasharray="6,4" />`;
          if (el.label) {
            s += `<text x="${top.minX + 10}" y="${el.y + 13}" font-family="${escapeXml(FONT_SANS)}" font-size="11" font-weight="600" fill="${theme.mutedText}">[${escapeXml(el.label)}]</text>`;
          }
        }
        s += `</g>`;
        blockSvg.push(s);
        y += 22;
      }
      continue;
    }

    if (item.type === 'divider') {
      const divX1 = startX - 18;
      const divX2 = lastRight + 18;
      const midY = y + 10;
      const txtW = estimateTextWidth(item.text, 12, true) + 28;
      const cx = (divX1 + divX2) / 2;
      bodySvg.push(`<g>
        <line x1="${divX1}" y1="${midY - 2}" x2="${divX2}" y2="${midY - 2}" stroke="${theme.groupBorder}" stroke-width="1.2" />
        <line x1="${divX1}" y1="${midY + 2}" x2="${divX2}" y2="${midY + 2}" stroke="${theme.groupBorder}" stroke-width="1.2" />
        <rect x="${cx - txtW / 2}" y="${midY - 13}" width="${txtW}" height="26" rx="4" fill="${theme.groupHeaderBg}" stroke="${theme.groupBorder}" stroke-width="1.2" />
        <text x="${cx}" y="${midY}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="12" font-weight="700" fill="${theme.text}">${escapeXml(item.text)}</text>
      </g>`);
      y += 42;
      continue;
    }

    if (item.type === 'delay') {
      const cx = (shiftedCenters[0] + shiftedCenters[parts.length - 1]) / 2;
      const tw = estimateTextWidth(item.text || '...', 11.5) + 20;
      bodySvg.push(`<g>
        <rect x="${cx - tw / 2}" y="${y - 4}" width="${tw}" height="22" fill="${theme.background}" />
        <text x="${cx}" y="${y + 7}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11.5" font-style="italic" fill="${theme.mutedText}">${escapeXml(item.text || '...')}</text>
      </g>`);
      y += 30;
      continue;
    }

    if (item.type === 'note') {
      const noteLines = splitLines(item.text);
      const nw = Math.max(96, maxLineWidth(item.text, 11.5) + 28);
      const nh = Math.max(30, noteLines.length * 16 + 16);
      const firstIdx = pIndex.get(item.targets[0]) ?? 0;
      const lastIdx = pIndex.get(item.targets[item.targets.length - 1]) ?? firstIdx;
      let nx = shiftedCenters[firstIdx] - nw / 2;
      if (item.position === 'left') {
        nx = shiftedCenters[firstIdx] - nw - 16;
      } else if (item.position === 'right') {
        nx = shiftedCenters[firstIdx] + 16;
        extraRight = Math.max(extraRight, nx + nw - lastRight);
      } else if (item.targets.length > 1) {
        const spanW = Math.abs(shiftedCenters[lastIdx] - shiftedCenters[firstIdx]) + 60;
        const finalW = Math.max(nw, spanW);
        const midX = (shiftedCenters[firstIdx] + shiftedCenters[lastIdx]) / 2;
        bodySvg.push(renderFoldedNote(midX - finalW / 2, y, finalW, nh, item.text, theme, item.color));
        y += nh + 18;
        continue;
      }
      bodySvg.push(renderFoldedNote(nx, y, nw, nh, item.text, theme, item.color));
      y += nh + 18;
      continue;
    }

    if (item.type === 'message') {
      const fi = pIndex.get(item.from) ?? 0;
      const ti = pIndex.get(item.to) ?? 0;
      const x1 = shiftedCenters[fi];
      const x2 = shiftedCenters[ti];
      const strokeColor = safeColor(item.color, theme.line);
      const dash = item.dashed ? 'stroke-dasharray="6,4"' : '';
      const labelLines = splitLines(item.label);
      const labelH = Math.max(16, labelLines.length * 15);
      const msgY = y + labelH + 4;

      if (fi === ti) {
        // Self message
        const loopW = 46;
        const loopH = 26;
        const pathD = `M ${x1} ${msgY} L ${x1 + loopW} ${msgY} L ${x1 + loopW} ${msgY + loopH} L ${x1 + 3} ${msgY + loopH}`;
        const labelX = x1 + 8;
        const numBadge = item.number
          ? `<tspan font-weight="700" fill="${theme.accent}">${item.number}. </tspan>`
          : '';
        bodySvg.push(`<g>
          <path d="${pathD}" fill="none" stroke="${strokeColor}" stroke-width="1.5" ${dash} marker-end="url(#seq-arrow)" />
          <text x="${labelX}" y="${msgY - 7}" text-anchor="start" font-family="${escapeXml(FONT_SANS)}" font-size="12" fill="${theme.text}">${numBadge}${escapeXml(item.label)}</text>
        </g>`);
        extraRight = Math.max(
          extraRight,
          x1 + Math.max(loopW, estimateTextWidth(item.label, 12) + 20) - lastRight
        );
        y += labelH + loopH + 22;
      } else {
        const goingRight = x2 > x1;
        const adjX1 = goingRight ? x1 + 3 : x1 - 3;
        const adjX2 = goingRight ? x2 - 4 : x2 + 4;
        const marker =
          item.arrowStyle === 'open'
            ? 'url(#seq-open)'
            : item.arrowStyle === 'async'
            ? 'url(#seq-open)'
            : item.arrowStyle === 'lost'
            ? ''
            : 'url(#seq-arrow)';
        const midX = (x1 + x2) / 2;
        const numText = item.number ? `${item.number}. ` : '';
        const textW = maxLineWidth(numText + item.label, 12) + 12;

        let lineEl = `<line x1="${adjX1}" y1="${msgY}" x2="${adjX2}" y2="${msgY}" stroke="${strokeColor}" stroke-width="1.5" ${dash} ${marker ? `marker-end="${marker}"` : ''} />`;
        if (item.arrowStyle === 'lost') {
          lineEl += `<path d="M ${adjX2 - 5} ${msgY - 5} L ${adjX2 + 5} ${msgY + 5} M ${adjX2 + 5} ${msgY - 5} L ${adjX2 - 5} ${msgY + 5}" stroke="${theme.danger}" stroke-width="2" />`;
        }

        const labelMarkup = item.label
          ? `<rect x="${(midX - textW / 2).toFixed(1)}" y="${(msgY - labelH - 4).toFixed(1)}" width="${textW.toFixed(1)}" height="${labelH}" rx="3" fill="${theme.background}" fill-opacity="0.9" />
             <text x="${midX.toFixed(1)}" y="${(msgY - labelH / 2 - 4).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="12" fill="${theme.text}">${item.number ? `<tspan font-weight="700" fill="${theme.accent}">${item.number}. </tspan>` : ''}${escapeXml(labelLines[0])}</text>`
          : '';

        bodySvg.push(`<g>${lineEl}${labelMarkup}</g>`);
        y += labelH + 26;
      }

      if (item.activateTarget) {
        const stack = activationStacks.get(item.to) ?? [];
        stack.push(msgY);
        activationStacks.set(item.to, stack);
      }
      if (item.deactivateSource) {
        const stack = activationStacks.get(item.from) ?? [];
        const yStart = stack.pop();
        if (yStart !== undefined) {
          activationRects.push({
            pId: item.from,
            yStart,
            yEnd: msgY,
            depth: stack.length,
          });
        }
      }
    }
  }

  // Close remaining activations
  for (const [pId, stack] of activationStacks.entries()) {
    while (stack.length > 0) {
      const yStart = stack.pop()!;
      activationRects.push({ pId, yStart, yEnd: y - 10, depth: stack.length });
    }
  }

  const bottomHeaderY = y + 12;
  const totalWidth = lastRight + padding + 32 + Math.max(0, extraRight);
  const totalHeight = bottomHeaderY + boxH + padding + footerGap;

  const lifelinesSvg = parts
    .map((p, i) => {
      const cx = shiftedCenters[i];
      const topStart = p.kind === 'actor' ? headerY + boxH + 4 : headerY + boxH;
      const botEnd = p.kind === 'actor' ? bottomHeaderY - 4 : bottomHeaderY;
      return `<line x1="${cx}" y1="${topStart}" x2="${cx}" y2="${botEnd}" stroke="${theme.lifeline}" stroke-width="1.3" stroke-dasharray="5,5" />`;
    })
    .join('\n');

  const activationsSvg = activationRects
    .map((r) => {
      const idx = pIndex.get(r.pId);
      if (idx === undefined) return '';
      const x = shiftedCenters[idx] - 5 + r.depth * 5;
      return `<rect x="${x}" y="${r.yStart}" width="10" height="${Math.max(12, r.yEnd - r.yStart)}" rx="2" fill="${theme.activationBg}" stroke="${theme.activationBorder}" stroke-width="1.2" />`;
    })
    .join('\n');

  const topHeaders = parts
    .map((p, i) => renderParticipantHeader(p, shiftedCenters[i], headerY, colWidths[i], boxH, theme))
    .join('\n');
  const bottomHeaders = parts
    .map((p, i) => renderParticipantHeader(p, shiftedCenters[i], bottomHeaderY, colWidths[i], boxH, theme))
    .join('\n');

  const hf = renderHeaderFooter(ast.title, ast.header, ast.footer, totalWidth, totalHeight, theme);

  const defs = `
    <marker id="seq-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${theme.line}" />
    </marker>
    <marker id="seq-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="${theme.line}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
    </marker>`;

  const content = [hf.svg, lifelinesSvg, blockSvg.join('\n'), activationsSvg, bodySvg.join('\n'), topHeaders, bottomHeaders].join('\n');
  return {
    svg: wrapSvg(totalWidth, totalHeight, content, defs, theme, transparent),
    width: Math.ceil(totalWidth),
    height: Math.ceil(totalHeight),
    elementCount: parts.length + ast.items.length,
  };
}

/* -------------------------------------------------------------------------- */
/*                             Activity Renderer                              */
/* -------------------------------------------------------------------------- */

interface ActivityLayoutBox {
  width: number;
  height: number;
  svg: (cx: number, topY: number) => string;
  entryY?: number;
}

function renderActivity(
  ast: ActivityAst,
  theme: DiagramTheme,
  transparent: boolean,
  padding: number
): { svg: string; width: number; height: number; elementCount: number } {
  let count = 0;

  function arrowDown(x: number, y1: number, y2: number, label?: string): string {
    if (y2 <= y1) return '';
    let s = `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y2 - 2}" stroke="${theme.line}" stroke-width="1.5" marker-end="url(#act-arrow)" />`;
    if (label) {
      const lw = estimateTextWidth(label, 11) + 10;
      const midY = (y1 + y2) / 2;
      s += `<rect x="${x - lw / 2}" y="${midY - 8}" width="${lw}" height="16" rx="3" fill="${theme.background}" />`;
      s += `<text x="${x}" y="${midY}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11" font-weight="600" fill="${theme.mutedText}">${escapeXml(label)}</text>`;
    }
    return s;
  }

  function layoutNode(node: ActivityNode): ActivityLayoutBox {
    count++;
    if (node.type === 'start') {
      return {
        width: 30,
        height: 26,
        svg: (cx, y) =>
          `<circle cx="${cx}" cy="${y + 13}" r="11" fill="${theme.accent}" stroke="${theme.border}" stroke-width="1.2" />`,
      };
    }
    if (node.type === 'stop' || node.type === 'end') {
      return {
        width: 32,
        height: 28,
        svg: (cx, y) => `<g>
          <circle cx="${cx}" cy="${y + 14}" r="12" fill="${theme.surface}" stroke="${theme.border}" stroke-width="2" />
          <circle cx="${cx}" cy="${y + 14}" r="6.5" fill="${theme.border}" />
        </g>`,
      };
    }
    if (node.type === 'action') {
      const lines = splitLines(node.label);
      const w = Math.max(132, maxLineWidth(node.label, 12.5) + 34);
      const h = Math.max(40, lines.length * 17 + 20);
      const noteW = node.note ? Math.max(100, maxLineWidth(node.note, 11) + 24) : 0;
      const noteGap = node.note ? 26 : 0;
      return {
        width: w + (node.note ? (noteW + noteGap) * 2 : 0),
        height: h,
        svg: (cx, y) => {
          const fill = safeColor(node.color, theme.surface);
          let out = `<g>
            <rect x="${cx - w / 2}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
            ${renderMultilineText(node.label, cx, y + h / 2, {
              fontSize: 12.5,
              weight: 500,
              fill: theme.text,
            })}
          </g>`;
          if (node.note) {
            const nx = cx + w / 2 + noteGap;
            out += `<line x1="${cx + w / 2}" y1="${y + h / 2}" x2="${nx}" y2="${y + h / 2}" stroke="${theme.noteBorder}" stroke-width="1.1" stroke-dasharray="4,3" />`;
            out += renderFoldedNote(nx, y, noteW, h, node.note, theme);
          }
          return out;
        },
      };
    }
    if (node.type === 'if') {
      const dw = Math.max(136, maxLineWidth(node.condition, 12, true) + 46);
      const dh = Math.max(52, splitLines(node.condition).length * 16 + 32);
      const thenBox = layoutList(node.thenBranch);
      const elseBox = layoutList(node.elseBranch);
      const hasElse = node.elseBranch.length > 0;
      const colGap = 48;
      const leftW = Math.max(100, thenBox.width);
      const rightW = hasElse ? Math.max(100, elseBox.width) : 70;
      const totalW = Math.max(dw + 40, leftW + colGap + rightW);
      const branchesH = Math.max(thenBox.height, elseBox.height, 44);
      const topGap = 30;
      const botGap = 32;
      const totalH = dh + topGap + branchesH + botGap;

      return {
        width: totalW,
        height: totalH,
        svg: (cx, y) => {
          const dTop = y;
          const dMidY = dTop + dh / 2;
          const dBot = dTop + dh;
          const branchTopY = dBot + topGap;
          const mergeY = branchTopY + branchesH + botGap - 6;

          const leftCx = cx - totalW / 2 + leftW / 2;
          const rightCx = cx + totalW / 2 - rightW / 2;

          const diamond = `<polygon points="${cx},${dTop} ${cx + dw / 2},${dMidY} ${cx},${dBot} ${cx - dw / 2},${dMidY}" fill="${theme.accentSoft}" stroke="${theme.accent}" stroke-width="1.6" />`;
          const condTxt = renderMultilineText(node.condition, cx, dMidY, {
            fontSize: 11.5,
            weight: 600,
            fill: theme.text,
          });

          const leftConn = `<path d="M ${cx - dw / 2} ${dMidY} L ${leftCx} ${dMidY} L ${leftCx} ${branchTopY - 2}" fill="none" stroke="${theme.line}" stroke-width="1.5" marker-end="url(#act-arrow)" />`;
          const rightConn = `<path d="M ${cx + dw / 2} ${dMidY} L ${rightCx} ${dMidY} L ${rightCx} ${branchTopY - 2}" fill="none" stroke="${theme.line}" stroke-width="1.5" marker-end="url(#act-arrow)" />`;

          const lblThenX = (cx - dw / 2 + leftCx) / 2;
          const lblElseX = (cx + dw / 2 + rightCx) / 2;
          const lblThen = `<rect x="${lblThenX - 18}" y="${dMidY - 18}" width="36" height="15" rx="3" fill="${theme.background}" /><text x="${lblThenX}" y="${dMidY - 10}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11" font-weight="600" fill="${theme.success}">${escapeXml(node.thenLabel)}</text>`;
          const lblElse = `<rect x="${lblElseX - 20}" y="${dMidY - 18}" width="40" height="15" rx="3" fill="${theme.background}" /><text x="${lblElseX}" y="${dMidY - 10}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11" font-weight="600" fill="${theme.danger}">${escapeXml(node.elseLabel || 'No')}</text>`;

          const leftSvg = thenBox.svg(leftCx, branchTopY);
          const rightSvg = hasElse ? elseBox.svg(rightCx, branchTopY) : '';

          const leftEndsStop =
            node.thenBranch.length > 0 &&
            (node.thenBranch[node.thenBranch.length - 1].type === 'stop' ||
              node.thenBranch[node.thenBranch.length - 1].type === 'end');
          const rightEndsStop =
            node.elseBranch.length > 0 &&
            (node.elseBranch[node.elseBranch.length - 1].type === 'stop' ||
              node.elseBranch[node.elseBranch.length - 1].type === 'end');

          let mergeSvg = '';
          if (!leftEndsStop) {
            mergeSvg += `<path d="M ${leftCx} ${branchTopY + thenBox.height} L ${leftCx} ${mergeY} L ${cx} ${mergeY}" fill="none" stroke="${theme.line}" stroke-width="1.5" />`;
          }
          if (!rightEndsStop) {
            mergeSvg += `<path d="M ${rightCx} ${branchTopY + (hasElse ? elseBox.height : 0)} L ${rightCx} ${mergeY} L ${cx} ${mergeY}" fill="none" stroke="${theme.line}" stroke-width="1.5" />`;
          }
          if (!leftEndsStop || !rightEndsStop) {
            mergeSvg += `<polygon points="${cx},${mergeY - 8} ${cx + 9},${mergeY} ${cx},${mergeY + 8} ${cx - 9},${mergeY}" fill="${theme.surface}" stroke="${theme.border}" stroke-width="1.3" />`;
          }

          return [leftConn, rightConn, mergeSvg, diamond, condTxt, lblThen, lblElse, leftSvg, rightSvg].join('\n');
        },
      };
    }

    if (node.type === 'while') {
      const dw = Math.max(130, maxLineWidth(node.condition, 12, true) + 42);
      const dh = 50;
      const bodyBox = layoutList(node.body);
      const totalW = Math.max(dw, bodyBox.width) + 84;
      const gap = 28;
      const totalH = dh + gap + bodyBox.height + 26;
      return {
        width: totalW,
        height: totalH,
        svg: (cx, y) => {
          const dMidY = y + dh / 2;
          const bodyTopY = y + dh + gap;
          const loopBackX = cx + Math.max(dw / 2, bodyBox.width / 2) + 28;
          const botY = bodyTopY + bodyBox.height + 10;
          return `<g>
            ${arrowDown(cx, y + dh, bodyTopY, node.isLabel)}
            ${bodyBox.svg(cx, bodyTopY)}
            <path d="M ${cx} ${bodyTopY + bodyBox.height} L ${cx} ${botY} L ${loopBackX} ${botY} L ${loopBackX} ${dMidY} L ${cx + dw / 2 + 2} ${dMidY}" fill="none" stroke="${theme.line}" stroke-width="1.4" marker-end="url(#act-arrow)" />
            <polygon points="${cx},${y} ${cx + dw / 2},${dMidY} ${cx},${y + dh} ${cx - dw / 2},${dMidY}" fill="${theme.accentSoft}" stroke="${theme.accent}" stroke-width="1.5" />
            ${renderMultilineText(node.condition, cx, dMidY, { fontSize: 11.5, weight: 600, fill: theme.text })}
          </g>`;
        },
      };
    }

    if (node.type === 'repeat') {
      const bodyBox = layoutList(node.body);
      const dw = Math.max(130, maxLineWidth(node.condition, 11.5, true) + 44);
      const dh = 46;
      const totalW = Math.max(dw, bodyBox.width) + 84;
      const gap = 26;
      const totalH = bodyBox.height + gap + dh;
      return {
        width: totalW,
        height: totalH,
        svg: (cx, y) => {
          const dTopY = y + bodyBox.height + gap;
          const dMidY = dTopY + dh / 2;
          const loopX = cx + Math.max(dw / 2, bodyBox.width / 2) + 26;
          return `<g>
            ${bodyBox.svg(cx, y)}
            ${arrowDown(cx, y + bodyBox.height, dTopY)}
            <path d="M ${cx + dw / 2} ${dMidY} L ${loopX} ${dMidY} L ${loopX} ${y + 18} L ${cx + bodyBox.width / 2 + 2} ${y + 18}" fill="none" stroke="${theme.line}" stroke-width="1.4" marker-end="url(#act-arrow)" />
            <polygon points="${cx},${dTopY} ${cx + dw / 2},${dMidY} ${cx},${dTopY + dh} ${cx - dw / 2},${dMidY}" fill="${theme.accentSoft}" stroke="${theme.accent}" stroke-width="1.5" />
            ${renderMultilineText(node.condition, cx, dMidY, { fontSize: 11.5, weight: 600, fill: theme.text })}
          </g>`;
        },
      };
    }

    if (node.type === 'fork') {
      const boxes = node.branches.map((b) => layoutList(b));
      const gap = 34;
      const totalW = boxes.reduce((acc, b) => acc + Math.max(80, b.width), 0) + gap * Math.max(0, boxes.length - 1);
      const maxH = Math.max(40, ...boxes.map((b) => b.height));
      const totalH = 12 + 26 + maxH + 26 + 12;
      return {
        width: totalW,
        height: totalH,
        svg: (cx, y) => {
          const barTopY = y;
          const barBotY = y + totalH - 6;
          const branchTopY = y + 32;
          let curX = cx - totalW / 2;
          const inner: string[] = [
            `<rect x="${cx - totalW / 2}" y="${barTopY}" width="${totalW}" height="6" rx="3" fill="${theme.border}" />`,
            `<rect x="${cx - totalW / 2}" y="${barBotY}" width="${totalW}" height="6" rx="3" fill="${theme.border}" />`,
          ];
          boxes.forEach((b) => {
            const bw = Math.max(80, b.width);
            const bcx = curX + bw / 2;
            inner.push(arrowDown(bcx, barTopY + 6, branchTopY));
            inner.push(b.svg(bcx, branchTopY));
            inner.push(arrowDown(bcx, branchTopY + b.height, barBotY));
            curX += bw + gap;
          });
          return inner.join('\n');
        },
      };
    }

    // Partition
    const inner = layoutList(node.body);
    const padX = 24;
    const headerH = 26;
    const padBot = 20;
    return {
      width: Math.max(160, inner.width + padX * 2),
      height: inner.height + headerH + padBot,
      svg: (cx, y) => {
        const w = Math.max(160, inner.width + padX * 2);
        const h = inner.height + headerH + padBot;
        return `<g>
          <rect x="${cx - w / 2}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.groupBg}" fill-opacity="0.6" stroke="${theme.groupBorder}" stroke-width="1.4" stroke-dasharray="6,4" />
          <text x="${cx - w / 2 + 12}" y="${y + 15}" font-family="${escapeXml(FONT_SANS)}" font-size="11.5" font-weight="700" fill="${theme.mutedText}">${escapeXml(node.name)}</text>
          ${inner.svg(cx, y + headerH)}
        </g>`;
      },
    };
  }

  function layoutList(list: ActivityNode[]): ActivityLayoutBox {
    if (list.length === 0) {
      return { width: 40, height: 10, svg: () => '' };
    }
    const boxes = list.map((n) => ({ node: n, box: layoutNode(n) }));
    const gap = 28;
    const width = Math.max(...boxes.map((b) => b.box.width));
    const height = boxes.reduce((acc, b) => acc + b.box.height, 0) + gap * (boxes.length - 1);
    return {
      width,
      height,
      svg: (cx, topY) => {
        let curY = topY;
        const out: string[] = [];
        boxes.forEach((b, i) => {
          out.push(b.box.svg(cx, curY));
          if (i < boxes.length - 1) {
            const stops = b.node.type === 'stop' || b.node.type === 'end';
            if (!stops) {
              out.push(arrowDown(cx, curY + b.box.height, curY + b.box.height + gap));
            }
          }
          curY += b.box.height + gap;
        });
        return out.join('\n');
      },
    };
  }

  const root = layoutList(ast.nodes);
  const topHeaderGap = (ast.header ? 22 : 0) + (ast.title ? 46 : 0);
  const footerGap = ast.footer ? 28 : 0;
  const totalW = Math.max(360, root.width + padding * 2 + 40);
  const totalH = root.height + topHeaderGap + footerGap + padding * 2 + 12;
  const hf = renderHeaderFooter(ast.title, ast.header, ast.footer, totalW, totalH, theme);
  const defs = `
    <marker id="act-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${theme.line}" />
    </marker>`;
  const body = root.svg(totalW / 2, padding + topHeaderGap + 6);
  return {
    svg: wrapSvg(totalW, totalH, hf.svg + '\n' + body, defs, theme, transparent),
    width: Math.ceil(totalW),
    height: Math.ceil(totalH),
    elementCount: count,
  };
}

/* -------------------------------------------------------------------------- */
/*                           Class / ER Renderer                              */
/* -------------------------------------------------------------------------- */

function layoutLayeredGraph(
  nodeIds: string[],
  edges: { from: string; to: string }[]
): Map<string, { rank: number; order: number }> {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  nodeIds.forEach((id) => {
    inDegree.set(id, 0);
    adj.set(id, []);
  });
  edges.forEach((e) => {
    if (e.from === e.to) return;
    if (!adj.has(e.from) || !adj.has(e.to)) return;
    adj.get(e.from)!.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  });

  const rank = new Map<string, number>();
  const queue: string[] = [];
  nodeIds.forEach((id) => {
    if ((inDegree.get(id) ?? 0) === 0) {
      rank.set(id, 0);
      queue.push(id);
    }
  });

  let guard = 0;
  while (queue.length > 0 && guard < nodeIds.length * nodeIds.length + 10) {
    guard++;
    const u = queue.shift()!;
    const ur = rank.get(u) ?? 0;
    for (const v of adj.get(u) ?? []) {
      const nextR = Math.min(ur + 1, nodeIds.length);
      if ((rank.get(v) ?? -1) < nextR) {
        rank.set(v, nextR);
        queue.push(v);
      }
    }
  }

  // Assign any cycle nodes
  nodeIds.forEach((id) => {
    if (!rank.has(id)) rank.set(id, 0);
  });

  // Order within each rank
  const byRank = new Map<number, string[]>();
  nodeIds.forEach((id) => {
    const r = rank.get(id) ?? 0;
    const arr = byRank.get(r) ?? [];
    arr.push(id);
    byRank.set(r, arr);
  });

  const result = new Map<string, { rank: number; order: number }>();
  for (const [r, arr] of byRank.entries()) {
    arr.forEach((id, idx) => result.set(id, { rank: r, order: idx }));
  }
  return result;
}

function renderClassDiagram(
  ast: ClassAst,
  theme: DiagramTheme,
  transparent: boolean,
  padding: number
): { svg: string; width: number; height: number; elementCount: number } {
  if (ast.entities.length === 0) {
    const svg = wrapSvg(
      420,
      160,
      renderMultilineText('Add a class or entity definition, e.g.:\nclass User {\n  +name: string\n}', 210, 80, {
        fill: theme.mutedText,
      }),
      '',
      theme,
      transparent
    );
    return { svg, width: 420, height: 160, elementCount: 0 };
  }

  const measureEntity = (e: ClassEntity) => {
    const fields = e.members.filter((m) => !m.isMethod);
    const methods = e.members.filter((m) => m.isMethod);
    const titleW = estimateTextWidth(e.label, 13.5, true) + 64;
    const stereoW = e.stereotype ? estimateTextWidth(`<<${e.stereotype}>>`, 10.5) + 36 : 0;
    // Use fixed monospace char width (~0.64 * fontSize) so text never overflows box borders
    const memberWs = e.members.map((m) => {
      const full = `${m.visibility ? m.visibility + ' ' : ''}${m.text}`;
      return full.length * 11.5 * 0.65 + 32;
    });
    const w = Math.max(168, Math.ceil(Math.max(titleW, stereoW, ...memberWs)));
    const headerH = e.stereotype ? 48 : 36;
    const fieldH = fields.length > 0 ? fields.length * 21 + 14 : e.members.length === 0 ? 18 : 8;
    const methodH = methods.length > 0 ? methods.length * 21 + 14 : 0;
    const h = headerH + fieldH + methodH;
    return { w, h, headerH, fieldH, methodH, fields, methods };
  };

  const dims = new Map<string, ReturnType<typeof measureEntity>>();
  ast.entities.forEach((e) => dims.set(e.id, measureEntity(e)));

  const layered = layoutLayeredGraph(
    ast.entities.map((e) => e.id),
    ast.relations.map((r) => ({ from: r.from, to: r.to }))
  );

  // Group into rows by rank
  const rows = new Map<number, ClassEntity[]>();
  ast.entities.forEach((e) => {
    const r = layered.get(e.id)?.rank ?? 0;
    const list = rows.get(r) ?? [];
    list.push(e);
    rows.set(r, list);
  });

  const sortedRanks = [...rows.keys()].sort((a, b) => a - b);
  const colGap = 68;
  const rowGap = 92;
  const topHeaderGap = (ast.header ? 22 : 0) + (ast.title ? 46 : 0);
  const footerGap = ast.footer ? 28 : 0;

  let maxRowW = 0;
  const rowWidths = new Map<number, number>();
  const rowHeights = new Map<number, number>();

  for (const r of sortedRanks) {
    const ents = rows.get(r)!;
    const rw = ents.reduce((acc, e) => acc + dims.get(e.id)!.w, 0) + colGap * (ents.length - 1);
    const rh = Math.max(...ents.map((e) => dims.get(e.id)!.h));
    rowWidths.set(r, rw);
    rowHeights.set(r, rh);
    maxRowW = Math.max(maxRowW, rw);
  }

  const totalW = Math.max(400, maxRowW + padding * 2 + 40);
  const coords = new Map<string, { x: number; y: number; w: number; h: number }>();
  let curY = padding + topHeaderGap + 12;

  for (const r of sortedRanks) {
    const ents = rows.get(r)!;
    const rw = rowWidths.get(r)!;
    let curX = (totalW - rw) / 2;
    for (const e of ents) {
      const d = dims.get(e.id)!;
      coords.set(e.id, { x: curX, y: curY, w: d.w, h: d.h });
      curX += d.w + colGap;
    }
    curY += rowHeights.get(r)! + rowGap;
  }

  const totalH = curY - rowGap + padding + footerGap + 18;
  const hf = renderHeaderFooter(ast.title, ast.header, ast.footer, totalW, totalH, theme);

  // Relations
  const relSvg = ast.relations
    .map((rel) => {
      const a = coords.get(rel.from);
      const b = coords.get(rel.to);
      if (!a || !b) return '';
      const acx = a.x + a.w / 2;
      const acy = a.y + a.h / 2;
      const bcx = b.x + b.w / 2;
      const bcy = b.y + b.h / 2;

      const clip = (box: typeof a, tx: number, ty: number) => {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        const dx = tx - cx;
        const dy = ty - cy;
        if (dx === 0 && dy === 0) return { x: cx, y: cy };
        const scale = Math.min(
          Math.abs(dx) > 0 ? box.w / 2 / Math.abs(dx) : Infinity,
          Math.abs(dy) > 0 ? box.h / 2 / Math.abs(dy) : Infinity
        );
        return { x: cx + dx * scale, y: cy + dy * scale };
      };

      const p1 = clip(a, bcx, bcy);
      const p2 = clip(b, acx, acy);
      const dash = rel.dashed ? 'stroke-dasharray="6,4"' : '';

      let markerEnd = '';
      let markerStart = '';
      if (rel.arrow.includes('--|>') || rel.arrow.includes('..|>')) markerEnd = 'url(#cls-inherit)';
      else if (rel.arrow.includes('<|--') || rel.arrow.includes('<|..')) markerStart = 'url(#cls-inherit)';
      else if (rel.arrow.includes('*--')) markerStart = 'url(#cls-comp)';
      else if (rel.arrow.includes('--*')) markerEnd = 'url(#cls-comp)';
      else if (rel.arrow.includes('o--')) markerStart = 'url(#cls-agg)';
      else if (rel.arrow.includes('--o')) markerEnd = 'url(#cls-agg)';
      else if (rel.arrow.includes('-->') || rel.arrow.includes('..>')) markerEnd = 'url(#cls-arrow)';
      else if (rel.arrow.includes('<--') || rel.arrow.includes('<..')) markerStart = 'url(#cls-arrow)';
      else if (rel.arrow.includes('o{')) markerEnd = 'url(#er-many)';
      else if (rel.arrow.startsWith('}o')) markerStart = 'url(#er-many)';

      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;

      let out = `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${theme.line}" stroke-width="1.5" ${dash} ${markerStart ? `marker-start="${markerStart}"` : ''} ${markerEnd ? `marker-end="${markerEnd}"` : ''} />`;

      if (rel.label) {
        const lw = estimateTextWidth(rel.label, 11) + 12;
        out += `<rect x="${(midX - lw / 2).toFixed(1)}" y="${(midY - 9).toFixed(1)}" width="${lw.toFixed(1)}" height="18" rx="3" fill="${theme.background}" fill-opacity="0.92" />`;
        out += `<text x="${midX.toFixed(1)}" y="${midY.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11" fill="${theme.mutedText}">${escapeXml(rel.label)}</text>`;
      }
      if (rel.leftCard) {
        out += `<text x="${(p1.x + (p2.x - p1.x) * 0.14 + 6).toFixed(1)}" y="${(p1.y + (p2.y - p1.y) * 0.14 - 6).toFixed(1)}" font-family="${escapeXml(FONT_MONO)}" font-size="10.5" fill="${theme.text}">${escapeXml(rel.leftCard)}</text>`;
      }
      if (rel.rightCard) {
        out += `<text x="${(p2.x + (p1.x - p2.x) * 0.14 - 14).toFixed(1)}" y="${(p2.y + (p1.y - p2.y) * 0.14 - 6).toFixed(1)}" font-family="${escapeXml(FONT_MONO)}" font-size="10.5" fill="${theme.text}">${escapeXml(rel.rightCard)}</text>`;
      }
      return out;
    })
    .join('\n');

  // Entities
  const badgeColor: Record<ClassEntity['kind'], { bg: string; letter: string }> = {
    class: { bg: '#0F766E', letter: 'C' },
    abstract: { bg: '#0369A1', letter: 'A' },
    interface: { bg: '#7C3AED', letter: 'I' },
    enum: { bg: '#B45309', letter: 'E' },
    entity: { bg: '#047857', letter: 'T' },
  };

  const entitiesSvg = ast.entities
    .map((e) => {
      const c = coords.get(e.id)!;
      const d = dims.get(e.id)!;
      const b = badgeColor[e.kind];
      const fill = safeColor(e.color, theme.surface);
      let s = `<g>
        <rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="6" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
        <rect x="${c.x}" y="${c.y}" width="${c.w}" height="${d.headerH}" rx="6" fill="${theme.surfaceAlt}" />
        <rect x="${c.x}" y="${c.y + d.headerH - 6}" width="${c.w}" height="6" fill="${theme.surfaceAlt}" />
        <line x1="${c.x}" y1="${c.y + d.headerH}" x2="${c.x + c.w}" y2="${c.y + d.headerH}" stroke="${theme.border}" stroke-width="1.2" />
        <circle cx="${c.x + 17}" cy="${c.y + d.headerH / 2}" r="9" fill="${b.bg}" />
        <text x="${c.x + 17}" y="${c.y + d.headerH / 2}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_MONO)}" font-size="10.5" font-weight="700" fill="#FFFFFF">${b.letter}</text>`;

      if (e.stereotype) {
        s += `<text x="${c.x + c.w / 2 + 6}" y="${c.y + 13}" text-anchor="middle" font-family="${escapeXml(FONT_SANS)}" font-size="10" font-style="italic" fill="${theme.mutedText}">&lt;&lt;${escapeXml(e.stereotype)}&gt;&gt;</text>`;
        s += `<text x="${c.x + c.w / 2 + 6}" y="${c.y + 30}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="13" font-weight="700" fill="${theme.text}">${escapeXml(e.label)}</text>`;
      } else {
        s += `<text x="${c.x + 32}" y="${c.y + d.headerH / 2}" text-anchor="start" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="13" font-weight="700" font-style="${e.kind === 'abstract' ? 'italic' : 'normal'}" fill="${theme.text}">${escapeXml(e.label)}</text>`;
      }

      let my = c.y + d.headerH + 16;
      for (const m of d.fields) {
        const vis = m.visibility ? m.visibility + ' ' : '';
        s += `<text x="${c.x + 12}" y="${my}" dominant-baseline="central" font-family="${escapeXml(FONT_MONO)}" font-size="11.5" fill="${theme.text}"><tspan fill="${theme.accent}" font-weight="600">${escapeXml(vis)}</tspan>${escapeXml(m.text)}</text>`;
        my += 21;
      }

      if (d.methods.length > 0) {
        const divY = c.y + d.headerH + d.fieldH;
        s += `<line x1="${c.x}" y1="${divY}" x2="${c.x + c.w}" y2="${divY}" stroke="${theme.border}" stroke-width="1" opacity="0.6" />`;
        let metY = divY + 16;
        for (const m of d.methods) {
          const vis = m.visibility ? m.visibility + ' ' : '';
          s += `<text x="${c.x + 12}" y="${metY}" dominant-baseline="central" font-family="${escapeXml(FONT_MONO)}" font-size="11.5" font-style="${m.isAbstract ? 'italic' : 'normal'}" fill="${theme.text}"><tspan fill="${theme.accent}" font-weight="600">${escapeXml(vis)}</tspan>${escapeXml(m.text)}</text>`;
          metY += 21;
        }
      }
      s += `</g>`;
      return s;
    })
    .join('\n');

  const defs = `
    <marker id="cls-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="${theme.line}" stroke-width="1.6" />
    </marker>
    <marker id="cls-inherit" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
      <path d="M 1 1 L 11 6 L 1 11 z" fill="${theme.background}" stroke="${theme.line}" stroke-width="1.5" />
    </marker>
    <marker id="cls-comp" viewBox="0 0 14 10" refX="2" refY="5" markerWidth="11" markerHeight="8" orient="auto-start-reverse">
      <path d="M 1 5 L 7 1 L 13 5 L 7 9 z" fill="${theme.line}" stroke="${theme.line}" stroke-width="1.2" />
    </marker>
    <marker id="cls-agg" viewBox="0 0 14 10" refX="2" refY="5" markerWidth="11" markerHeight="8" orient="auto-start-reverse">
      <path d="M 1 5 L 7 1 L 13 5 L 7 9 z" fill="${theme.background}" stroke="${theme.line}" stroke-width="1.4" />
    </marker>
    <marker id="er-many" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
      <path d="M 1 6 L 11 1 M 1 6 L 11 6 M 1 6 L 11 11" fill="none" stroke="${theme.line}" stroke-width="1.5" />
    </marker>`;

  return {
    svg: wrapSvg(totalW, totalH, [hf.svg, relSvg, entitiesSvg].join('\n'), defs, theme, transparent),
    width: Math.ceil(totalW),
    height: Math.ceil(totalH),
    elementCount: ast.entities.length + ast.relations.length,
  };
}

/* -------------------------------------------------------------------------- */
/*                  Component / UseCase / State Renderer                      */
/* -------------------------------------------------------------------------- */

function renderGraphNode(
  n: GraphNode,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: DiagramTheme
): string {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const fill = safeColor(n.color, theme.surface);

  if (n.shape === 'start') {
    return `<circle cx="${cx}" cy="${cy}" r="11" fill="${theme.accent}" stroke="${theme.border}" stroke-width="1.2" />`;
  }
  if (n.shape === 'end') {
    return `<g>
      <circle cx="${cx}" cy="${cy}" r="12" fill="${theme.surface}" stroke="${theme.border}" stroke-width="2" />
      <circle cx="${cx}" cy="${cy}" r="6.5" fill="${theme.border}" />
    </g>`;
  }
  if (n.shape === 'actor') {
    return `<g>
      <circle cx="${cx}" cy="${y + 12}" r="8" fill="${fill}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx}" y1="${y + 20}" x2="${cx}" y2="${y + 38}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx - 12}" y1="${y + 26}" x2="${cx + 12}" y2="${y + 26}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx}" y1="${y + 38}" x2="${cx - 10}" y2="${y + 50}" stroke="${theme.border}" stroke-width="1.6" />
      <line x1="${cx}" y1="${y + 38}" x2="${cx + 10}" y2="${y + 50}" stroke="${theme.border}" stroke-width="1.6" />
      ${renderMultilineText(n.label, cx, y + h - 8, { fontSize: 12.5, weight: 600, fill: theme.text })}
    </g>`;
  }
  if (n.shape === 'usecase') {
    return `<g>
      <ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      ${renderMultilineText(n.label, cx, cy, { fontSize: 12.5, weight: 500, fill: theme.text })}
    </g>`;
  }
  if (n.shape === 'database') {
    const ry = 8;
    const bodyD = `M ${x} ${y + ry} L ${x} ${y + h - ry} A ${w / 2} ${ry} 0 0 0 ${x + w} ${y + h - ry} L ${x + w} ${y + ry} Z`;
    return `<g>
      <path d="${bodyD}" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      <ellipse cx="${cx}" cy="${y + ry}" rx="${w / 2}" ry="${ry}" fill="${theme.surfaceAlt}" stroke="${theme.border}" stroke-width="1.5" />
      ${renderMultilineText(n.label, cx, cy + 4, { fontSize: 12.5, weight: 600, fill: theme.text })}
    </g>`;
  }
  if (n.shape === 'queue') {
    const rx = 9;
    const d = `M ${x + rx} ${y} L ${x + w - rx} ${y} A ${rx} ${h / 2} 0 0 1 ${x + w - rx} ${y + h} L ${x + rx} ${y + h} A ${rx} ${h / 2} 0 0 1 ${x + rx} ${y} Z`;
    return `<g>
      <path d="${d}" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      <ellipse cx="${x + w - rx}" cy="${cy}" rx="${rx}" ry="${h / 2}" fill="${theme.surfaceAlt}" stroke="${theme.border}" stroke-width="1.5" />
      ${renderMultilineText(n.label, cx - 4, cy, { fontSize: 12.5, weight: 600, fill: theme.text })}
    </g>`;
  }
  if (n.shape === 'component') {
    return `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
      <rect x="${x + w - 21}" y="${y + 6}" width="12" height="14" rx="1.5" fill="${theme.surfaceAlt}" stroke="${theme.border}" stroke-width="1.1" />
      <rect x="${x + w - 24}" y="${y + 9}" width="6" height="3" fill="${fill}" stroke="${theme.border}" stroke-width="1" />
      <rect x="${x + w - 24}" y="${y + 14}" width="6" height="3" fill="${fill}" stroke="${theme.border}" stroke-width="1" />
      ${renderMultilineText(n.label, cx - 9, cy + 2, { fontSize: 12.5, weight: 600, fill: theme.text })}
    </g>`;
  }
  if (n.shape === 'state') {
    const hasDesc = n.description && n.description.length > 0;
    let s = `<g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />`;
    if (hasDesc) {
      s += `<line x1="${x}" y1="${y + 30}" x2="${x + w}" y2="${y + 30}" stroke="${theme.border}" stroke-width="1.1" />`;
      s += renderMultilineText(n.label, cx, y + 16, { fontSize: 12.5, weight: 700, fill: theme.text });
      s += renderMultilineText(n.description!.join('\n'), x + 12, y + 30 + (h - 30) / 2, {
        fontSize: 11,
        fill: theme.mutedText,
        anchor: 'start',
      });
    } else {
      s += renderMultilineText(n.label, cx, cy, { fontSize: 12.5, weight: 600, fill: theme.text });
    }
    s += `</g>`;
    return s;
  }

  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${theme.border}" stroke-width="1.5" />
    ${renderMultilineText(n.label, cx, cy, { fontSize: 12.5, weight: 600, fill: theme.text })}
  </g>`;
}

function renderGraphDiagram(
  ast: GenericGraphAst,
  theme: DiagramTheme,
  transparent: boolean,
  padding: number
): { svg: string; width: number; height: number; elementCount: number } {
  if (ast.nodes.length === 0) {
    const svg = wrapSvg(
      420,
      160,
      renderMultilineText('Add nodes and relations, e.g.:\n[Web] --> [API] : HTTP', 210, 80, {
        fill: theme.mutedText,
      }),
      '',
      theme,
      transparent
    );
    return { svg, width: 420, height: 160, elementCount: 0 };
  }

  const dims = new Map<string, { w: number; h: number }>();
  ast.nodes.forEach((n) => {
    if (n.shape === 'start' || n.shape === 'end') {
      dims.set(n.id, { w: 28, h: 28 });
    } else if (n.shape === 'actor') {
      dims.set(n.id, { w: Math.max(76, maxLineWidth(n.label, 12.5, true) + 20), h: 72 });
    } else if (n.shape === 'usecase') {
      dims.set(n.id, {
        w: Math.max(126, maxLineWidth(n.label, 12.5) + 46),
        h: Math.max(46, splitLines(n.label).length * 16 + 28),
      });
    } else if (n.shape === 'database') {
      dims.set(n.id, { w: Math.max(116, maxLineWidth(n.label, 12.5, true) + 32), h: 58 });
    } else if (n.shape === 'state' && n.description?.length) {
      const descW = maxLineWidth(n.description.join('\n'), 11) + 28;
      dims.set(n.id, {
        w: Math.max(140, maxLineWidth(n.label, 12.5, true) + 32, descW),
        h: 34 + n.description.length * 17 + 12,
      });
    } else {
      dims.set(n.id, {
        w: Math.max(138, maxLineWidth(n.label, 12.5, true) + (n.shape === 'component' ? 58 : 44)),
        h: Math.max(46, splitLines(n.label).length * 16 + 26),
      });
    }
  });

  const layered = layoutLayeredGraph(
    ast.nodes.map((n) => n.id),
    ast.edges.map((e) => ({ from: e.from, to: e.to }))
  );

  // Separate package/group ranks so dashed group bounding boxes never overlap!
  if (ast.groups.length > 0) {
    const groupOrder = new Map<string, number>();
    ast.groups.forEach((g, idx) => groupOrder.set(g, idx));

    const maxLocalRankByGroup = new Map<string, number>();
    ast.nodes.forEach((n) => {
      if (!n.group) return;
      const lr = layered.get(n.id)?.rank ?? 0;
      maxLocalRankByGroup.set(n.group, Math.max(maxLocalRankByGroup.get(n.group) ?? 0, lr));
    });

    // Compute contiguous rank bands for each group in declaration order
    const groupBaseRank = new Map<string, number>();
    const ungroupedNodes = ast.nodes.filter((n) => !n.group);
    let nextBase = ungroupedNodes.length > 0 ? 1 : 0;
    for (const g of ast.groups) {
      const localRanks = new Set<number>();
      ast.nodes.filter((n) => n.group === g).forEach((n) => localRanks.add(layered.get(n.id)?.rank ?? 0));
      const sortedLocal = [...localRanks].sort((a, b) => a - b);
      const compactMap = new Map<number, number>();
      sortedLocal.forEach((lr, idx) => compactMap.set(lr, idx));
      groupBaseRank.set(g, nextBase);
      ast.nodes
        .filter((n) => n.group === g)
        .forEach((n) => {
          const old = layered.get(n.id) ?? { rank: 0, order: 0 };
          layered.set(n.id, { rank: nextBase + (compactMap.get(old.rank) ?? 0), order: old.order });
        });
      nextBase += Math.max(1, sortedLocal.length);
    }
  }

  const rows = new Map<number, GraphNode[]>();
  ast.nodes.forEach((n) => {
    const r = layered.get(n.id)?.rank ?? 0;
    const list = rows.get(r) ?? [];
    list.push(n);
    rows.set(r, list);
  });

  const sortedRanks = [...rows.keys()].sort((a, b) => a - b);
  const colGap = 56;
  const rowGap = 66;
  const interGroupGap = 44;
  const topHeaderGap = (ast.header ? 22 : 0) + (ast.title ? 46 : 0);
  const footerGap = ast.footer ? 28 : 0;

  let maxRowW = 0;
  const rowWidths = new Map<number, number>();
  const rowHeights = new Map<number, number>();
  const rowGroup = new Map<number, string | undefined>();
  for (const r of sortedRanks) {
    const list = rows.get(r)!;
    const rw = list.reduce((acc, n) => acc + dims.get(n.id)!.w, 0) + colGap * (list.length - 1);
    const rh = Math.max(...list.map((n) => dims.get(n.id)!.h));
    rowWidths.set(r, rw);
    rowHeights.set(r, rh);
    rowGroup.set(r, list[0]?.group);
    maxRowW = Math.max(maxRowW, rw);
  }

  const totalW = Math.max(440, maxRowW + padding * 2 + 96);
  const coords = new Map<string, { x: number; y: number; w: number; h: number }>();
  let curY = padding + topHeaderGap + 34;

  sortedRanks.forEach((r, idx) => {
    if (idx > 0 && rowGroup.get(r) !== rowGroup.get(sortedRanks[idx - 1])) {
      curY += interGroupGap;
    }
    const list = rows.get(r)!;
    const rw = rowWidths.get(r)!;
    let curX = (totalW - rw) / 2;
    const rh = rowHeights.get(r)!;
    for (const n of list) {
      const d = dims.get(n.id)!;
      coords.set(n.id, { x: curX, y: curY + (rh - d.h) / 2, w: d.w, h: d.h });
      curX += d.w + colGap;
    }
    curY += rh + rowGap;
  });

  const totalH = curY - rowGap + padding + footerGap + 30;
  const hf = renderHeaderFooter(ast.title, ast.header, ast.footer, totalW, totalH, theme);

  // Group bounding boxes
  const groupsSvg = ast.groups
    .map((gName) => {
      const members = ast.nodes.filter((n) => n.group === gName);
      if (members.length === 0) return '';
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      members.forEach((m) => {
        const c = coords.get(m.id)!;
        minX = Math.min(minX, c.x);
        minY = Math.min(minY, c.y);
        maxX = Math.max(maxX, c.x + c.w);
        maxY = Math.max(maxY, c.y + c.h);
      });
      const pad = 18;
      return `<g>
        <rect x="${minX - pad}" y="${minY - pad - 18}" width="${maxX - minX + pad * 2}" height="${maxY - minY + pad * 2 + 18}" rx="8" fill="${theme.groupBg}" fill-opacity="0.65" stroke="${theme.groupBorder}" stroke-width="1.4" stroke-dasharray="6,4" />
        <text x="${minX - pad + 12}" y="${minY - pad - 2}" font-family="${escapeXml(FONT_SANS)}" font-size="11.5" font-weight="700" fill="${theme.mutedText}">${escapeXml(gName)}</text>
      </g>`;
    })
    .join('\n');

  const edgesSvg = ast.edges
    .map((e) => {
      const a = coords.get(e.from);
      const b = coords.get(e.to);
      if (!a || !b) return '';
      const clip = (box: typeof a, tx: number, ty: number) => {
        const cx = box.x + box.w / 2;
        const cy = box.y + box.h / 2;
        const dx = tx - cx;
        const dy = ty - cy;
        if (dx === 0 && dy === 0) return { x: cx, y: cy };
        const scale = Math.min(
          Math.abs(dx) > 0 ? box.w / 2 / Math.abs(dx) : Infinity,
          Math.abs(dy) > 0 ? box.h / 2 / Math.abs(dy) : Infinity
        );
        return { x: cx + dx * scale, y: cy + dy * scale };
      };
      const p1 = clip(a, b.x + b.w / 2, b.y + b.h / 2);
      const p2 = clip(b, a.x + a.w / 2, a.y + a.h / 2);
      const dash = e.dashed ? 'stroke-dasharray="5,4"' : '';

      // Avoid straight vertical lines colliding with an intermediate node on the same column
      const acx = a.x + a.w / 2;
      const bcx = b.x + b.w / 2;
      const minY = Math.min(a.y + a.h, b.y + b.h);
      const maxY = Math.max(a.y, b.y);
      const blockedByNode =
        Math.abs(acx - bcx) < 20 &&
        ast.nodes.some((other) => {
          if (other.id === e.from || other.id === e.to) return false;
          const oc = coords.get(other.id);
          if (!oc) return false;
          return oc.y >= minY - 4 && oc.y + oc.h <= maxY + 4 && Math.abs(oc.x + oc.w / 2 - acx) < oc.w / 2 + 10;
        });

      let pathSvg: string;
      let midX: number;
      let midY: number;

      if (blockedByNode) {
        const startX = a.x + a.w;
        const startY = a.y + a.h / 2;
        const endX = b.x + b.w;
        const endY = b.y + b.h / 2;
        const ctrlX = Math.max(startX, endX) + 56;
        midX = (startX + ctrlX) / 2 + 16;
        midY = (startY + endY) / 2;
        pathSvg = `<path d="M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${ctrlX.toFixed(1)} ${startY.toFixed(1)}, ${ctrlX.toFixed(1)} ${endY.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}" fill="none" stroke="${theme.line}" stroke-width="1.5" ${dash} ${e.bidirectional ? 'marker-start="url(#grp-arrow)"' : ''} ${e.hasArrow ? 'marker-end="url(#grp-arrow)"' : ''} />`;
      } else {
        midX = (p1.x + p2.x) / 2;
        midY = (p1.y + p2.y) / 2;
        pathSvg = `<line x1="${p1.x.toFixed(1)}" y1="${p1.y.toFixed(1)}" x2="${p2.x.toFixed(1)}" y2="${p2.y.toFixed(1)}" stroke="${theme.line}" stroke-width="1.5" ${dash} ${e.bidirectional ? 'marker-start="url(#grp-arrow)"' : ''} ${e.hasArrow ? 'marker-end="url(#grp-arrow)"' : ''} />`;
      }

      let out = pathSvg;
      if (e.label) {
        const lw = estimateTextWidth(e.label, 11) + 12;
        out += `<rect x="${(midX - lw / 2).toFixed(1)}" y="${(midY - 9).toFixed(1)}" width="${lw.toFixed(1)}" height="18" rx="3" fill="${theme.background}" fill-opacity="0.92" />`;
        out += `<text x="${midX.toFixed(1)}" y="${midY.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="11" fill="${theme.mutedText}">${escapeXml(e.label)}</text>`;
      }
      return out;
    })
    .join('\n');

  const nodesSvg = ast.nodes
    .map((n) => {
      const c = coords.get(n.id)!;
      return renderGraphNode(n, c.x, c.y, c.w, c.h, theme);
    })
    .join('\n');

  const defs = `
    <marker id="grp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${theme.line}" />
    </marker>`;

  return {
    svg: wrapSvg(totalW, totalH, [hf.svg, groupsSvg, edgesSvg, nodesSvg].join('\n'), defs, theme, transparent),
    width: Math.ceil(totalW),
    height: Math.ceil(totalH),
    elementCount: ast.nodes.length + ast.edges.length,
  };
}

/* -------------------------------------------------------------------------- */
/*                              MindMap Renderer                              */
/* -------------------------------------------------------------------------- */

function renderMindMap(
  ast: MindMapAst,
  theme: DiagramTheme,
  transparent: boolean,
  padding: number
): { svg: string; width: number; height: number; elementCount: number } {
  if (!ast.root) {
    const svg = wrapSvg(
      420,
      160,
      renderMultilineText('Add MindMap nodes, e.g.:\n* Main Idea\n** Branch 1', 210, 80, {
        fill: theme.mutedText,
      }),
      '',
      theme,
      transparent
    );
    return { svg, width: 420, height: 160, elementCount: 0 };
  }

  let count = 0;
  const nodeH = 34;
  const vGap = 14;
  const hGap = 46;

  function nodeWidth(n: MindMapNode): number {
    return Math.max(88, estimateTextWidth(n.label, n.depth === 1 ? 14 : 12.5, n.depth <= 2) + 28);
  }

  function subtreeHeight(n: MindMapNode): number {
    if (n.children.length === 0) return nodeH;
    const sum = n.children.reduce((acc, c) => acc + subtreeHeight(c), 0) + vGap * (n.children.length - 1);
    return Math.max(nodeH, sum);
  }

  function maxDepthSpan(n: MindMapNode): number {
    if (n.children.length === 0) return nodeWidth(n);
    return nodeWidth(n) + hGap + Math.max(...n.children.map(maxDepthSpan));
  }

  const linesSvg: string[] = [];
  const boxesSvg: string[] = [];

  function drawNode(n: MindMapNode, x: number, yCenter: number) {
    count++;
    const w = nodeWidth(n);
    const fill =
      n.depth === 1 ? theme.accent : n.depth === 2 ? theme.accentSoft : theme.surface;
    const txtFill = n.depth === 1 ? theme.accentText : theme.text;
    const stroke = n.depth === 1 ? theme.accent : theme.border;
    boxesSvg.push(`<g>
      <rect x="${x}" y="${yCenter - nodeH / 2}" width="${w}" height="${nodeH}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${n.depth === 1 ? 1.8 : 1.3}" />
      <text x="${x + w / 2}" y="${yCenter}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(FONT_SANS)}" font-size="${n.depth === 1 ? 13.5 : 12}" font-weight="${n.depth <= 2 ? 600 : 500}" fill="${txtFill}">${escapeXml(n.label)}</text>
    </g>`);

    if (n.children.length === 0) return;
    const totalChildH =
      n.children.reduce((acc, c) => acc + subtreeHeight(c), 0) + vGap * (n.children.length - 1);
    let cy = yCenter - totalChildH / 2;
    const childX = x + w + hGap;

    for (const c of n.children) {
      const sh = subtreeHeight(c);
      const childCenterY = cy + sh / 2;
      const sx = x + w;
      const midX = (sx + childX) / 2;
      linesSvg.push(
        `<path d="M ${sx} ${yCenter} C ${midX} ${yCenter}, ${midX} ${childCenterY}, ${childX} ${childCenterY}" fill="none" stroke="${theme.line}" stroke-width="1.5" opacity="0.7" />`
      );
      drawNode(c, childX, childCenterY);
      cy += sh + vGap;
    }
  }

  const topHeaderGap = (ast.header ? 22 : 0) + (ast.title ? 46 : 0);
  const footerGap = ast.footer ? 28 : 0;
  const treeW = maxDepthSpan(ast.root);
  const treeH = subtreeHeight(ast.root);
  const totalW = Math.max(420, treeW + padding * 2 + 24);
  const totalH = Math.max(200, treeH + padding * 2 + topHeaderGap + footerGap + 12);
  const hf = renderHeaderFooter(ast.title, ast.header, ast.footer, totalW, totalH, theme);

  drawNode(ast.root, padding + 12, padding + topHeaderGap + treeH / 2 + 6);

  return {
    svg: wrapSvg(totalW, totalH, [hf.svg, linesSvg.join('\n'), boxesSvg.join('\n')].join('\n'), '', theme, transparent),
    width: Math.ceil(totalW),
    height: Math.ceil(totalH),
    elementCount: count,
  };
}

/* -------------------------------------------------------------------------- */
/*                               Main Renderer                                */
/* -------------------------------------------------------------------------- */

export function renderPlantUml(source: string, options: RenderOptions = {}): RenderResult {
  const themeId = options.themeId ?? 'clean';
  const theme = DIAGRAM_THEMES[themeId] ?? DIAGRAM_THEMES.clean;
  const transparent = options.transparent ?? false;
  const padding = options.padding ?? 28;

  const parsed = parsePlantUml(source);
  const { ast, diagnostics } = parsed;

  let res: { svg: string; width: number; height: number; elementCount: number };

  switch (ast.kind) {
    case 'sequence':
      res = renderSequence(ast, theme, transparent, padding);
      break;
    case 'activity':
      res = renderActivity(ast, theme, transparent, padding);
      break;
    case 'class':
      res = renderClassDiagram(ast, theme, transparent, padding);
      break;
    case 'component':
    case 'usecase':
    case 'state':
      res = renderGraphDiagram(ast, theme, transparent, padding);
      break;
    case 'mindmap':
      res = renderMindMap(ast, theme, transparent, padding);
      break;
    default: {
      const msg =
        source.trim().length === 0
          ? 'Type PlantUML code in the editor or pick a template from the toolbar.'
          : 'Unrecognized diagram syntax.\nUse Sequence, Activity, Class/ER, Component, Use Case, State, or MindMap.';
      const svg = wrapSvg(
        480,
        180,
        renderMultilineText(msg, 240, 90, { fill: theme.mutedText, fontSize: 13 }),
        '',
        theme,
        transparent
      );
      res = { svg, width: 480, height: 180, elementCount: 0 };
      break;
    }
  }

  return {
    ...res,
    kind: ast.kind,
    diagnostics,
    title: ast.title,
  };
}
