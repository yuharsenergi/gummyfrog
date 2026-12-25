import type {
  ActivityAst,
  ActivityNode,
  ClassAst,
  ClassEntity,
  ClassMember,
  ClassRelation,
  DiagramAst,
  DiagramDiagnostic,
  DiagramKind,
  GenericGraphAst,
  GraphEdge,
  GraphNode,
  MindMapAst,
  MindMapNode,
  ParsedDiagram,
  SequenceAst,
  SequenceItem,
  SequenceParticipant,
} from '../types/plantuml';

interface RawLine {
  lineNo: number;
  raw: string;
  trimmed: string;
}

function preprocessLines(source: string): {
  lines: RawLine[];
  title?: string;
  header?: string;
  footer?: string;
  startKind: 'uml' | 'mindmap' | 'none';
  diagnostics: DiagramDiagnostic[];
} {
  const diagnostics: DiagramDiagnostic[] = [];
  const rawLines = source.replace(/\r\n/g, '\n').split('\n');
  const lines: RawLine[] = [];
  let inBlockComment = false;
  let hasStart = false;
  let hasEnd = false;
  let startKind: 'uml' | 'mindmap' | 'none' = 'none';
  let title: string | undefined;
  let header: string | undefined;
  let footer: string | undefined;
  let inMultiTitle = false;
  const titleBuf: string[] = [];

  for (let idx = 0; idx < rawLines.length; idx++) {
    const lineNo = idx + 1;
    const raw = rawLines[idx];
    const trimmed = raw.trim();

    if (inBlockComment) {
      if (trimmed.includes("'/")) {
        inBlockComment = false;
      }
      continue;
    }

    if (trimmed.startsWith("/'")) {
      if (!trimmed.includes("'/")) {
        inBlockComment = true;
      }
      continue;
    }

    if (trimmed === '' || trimmed.startsWith("'")) {
      continue;
    }

    if (inMultiTitle) {
      if (/^end\s+title$/i.test(trimmed)) {
        inMultiTitle = false;
        title = titleBuf.join(' ');
        titleBuf.length = 0;
      } else {
        titleBuf.push(trimmed);
      }
      continue;
    }

    if (/^@startmindmap\b/i.test(trimmed)) {
      hasStart = true;
      startKind = 'mindmap';
      continue;
    }
    if (/^@endmindmap\b/i.test(trimmed)) {
      hasEnd = true;
      continue;
    }
    if (/^@startuml\b/i.test(trimmed)) {
      hasStart = true;
      startKind = 'uml';
      continue;
    }
    if (/^@enduml\b/i.test(trimmed)) {
      hasEnd = true;
      continue;
    }

    // Ignore unsupported styling pragmas gracefully
    if (/^(skinparam|hide|show|scale|left to right direction|top to bottom direction)\b/i.test(trimmed)) {
      continue;
    }

    const titleMatch = trimmed.match(/^title\s+(.+)$/i);
    if (titleMatch) {
      title = stripQuotes(titleMatch[1]);
      continue;
    }
    if (/^title$/i.test(trimmed)) {
      inMultiTitle = true;
      continue;
    }

    const headerMatch = trimmed.match(/^header\s+(.+)$/i);
    if (headerMatch) {
      header = stripQuotes(headerMatch[1]);
      continue;
    }

    const footerMatch = trimmed.match(/^footer\s+(.+)$/i);
    if (footerMatch) {
      footer = stripQuotes(footerMatch[1]);
      continue;
    }

    lines.push({ lineNo, raw, trimmed });
  }

  if (inBlockComment) {
    diagnostics.push({
      level: 'warning',
      line: rawLines.length,
      message: "Unclosed block comment /' (missing closing '/).",
    });
  }

  if (hasStart && !hasEnd) {
    diagnostics.push({
      level: 'warning',
      line: rawLines.length,
      message:
        startKind === 'mindmap'
          ? 'Missing closing @endmindmap directive.'
          : 'Missing closing @enduml directive.',
    });
  }

  return { lines, title, header, footer, startKind, diagnostics };
}

function stripQuotes(value: string): string {
  const s = value.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

function slugId(label: string): string {
  return label
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_]/g, '') || 'node';
}

function normalizeText(text: string): string {
  return text.replace(/\\n/g, '\n').trim();
}

export function detectDiagramKind(
  lines: RawLine[],
  startKind: 'uml' | 'mindmap' | 'none'
): DiagramKind {
  if (startKind === 'mindmap') return 'mindmap';
  if (lines.length === 0) return 'unknown';

  const joined = lines.map((l) => l.trimmed).join('\n');

  // Activity diagram indicators
  if (
    lines.some((l) => /^(start|stop|fork|repeat|endwhile|endif)\b/i.test(l.trimmed)) ||
    lines.some((l) => /^:[^;]+;\s*$/.test(l.trimmed)) ||
    lines.some((l) => /^if\s*\(.+\)\s*then\b/i.test(l.trimmed))
  ) {
    return 'activity';
  }

  // State diagram indicators
  if (
    lines.some((l) => /\[\*\]\s*-+>|<-+\s*\[\*\]/.test(l.trimmed)) ||
    lines.some((l) => /^state\s+/i.test(l.trimmed))
  ) {
    return 'state';
  }

  // Class / ER diagram indicators
  if (
    lines.some((l) => /^(abstract\s+class|class|interface|enum|entity)\s+["A-Za-z_]/i.test(l.trimmed)) ||
    lines.some((l) =>
      /(\|\|--o\{|\}o--\|\||\|\|--\|\||\|\|--\|\{|\}\|-\|\||<\|--|--\|>|<--\||\*--|--\*|o--|--o|<\|\.\.|\.\.\|>)/.test(
        l.trimmed
      )
    )
  ) {
    // Distinguish usecase if explicit usecase keyword present without class keywords
    if (!/\b(class|entity|enum|abstract)\b/i.test(joined) && /\busecase\b/i.test(joined)) {
      return 'usecase';
    }
    return 'class';
  }

  // Mindmap heuristic fallback (when @startmindmap was omitted)
  if (lines.some((l) => /^\*+\s+/.test(l.trimmed))) {
    return 'mindmap';
  }

  // Use case diagram indicators
  if (
    lines.some((l) => /^usecase\b/i.test(l.trimmed)) ||
    lines.some((l) => /^\([^)]+\)\s*(as\s+\w+)?$/i.test(l.trimmed)) ||
    lines.some((l) => /^:[^:]+:\s*(as\s+\w+)?$/i.test(l.trimmed))
  ) {
    return 'usecase';
  }

  // Component / Architecture indicators
  if (
    lines.some((l) => /^\[[^\]]+\](\s+as\s+\w+)?/.test(l.trimmed)) ||
    lines.some((l) => /^(component|node|cloud|folder|frame|storage|rectangle)\s+/i.test(l.trimmed))
  ) {
    return 'component';
  }

  // Sequence diagram indicators
  if (
    lines.some((l) =>
      /^(actor|participant|boundary|control|entity|database|collections|queue|autonumber|activate|deactivate|alt|opt|loop|par|note\s+(left|right|over)|==.+==)\b/i.test(
        l.trimmed
      )
    ) ||
    lines.some((l) => /->|-->|<-|<--|-\>>/.test(l.trimmed))
  ) {
    return 'sequence';
  }

  return 'unknown';
}

/* -------------------------------------------------------------------------- */
/*                               Sequence Parser                              */
/* -------------------------------------------------------------------------- */

function parseSequence(
  lines: RawLine[],
  meta: { title?: string; header?: string; footer?: string },
  diagnostics: DiagramDiagnostic[]
): SequenceAst {
  const participants: SequenceParticipant[] = [];
  const participantMap = new Map<string, SequenceParticipant>();
  const items: SequenceItem[] = [];
  let autonumber = false;
  let counter = 1;
  const blockStack: { keyword: string; line: number }[] = [];

  const ensureParticipant = (
    rawIdOrLabel: string,
    kind: SequenceParticipant['kind'] = 'participant',
    explicitLabel?: string,
    color?: string
  ): SequenceParticipant => {
    const cleanId = stripQuotes(rawIdOrLabel);
    const existing = participantMap.get(cleanId);
    if (existing) {
      if (explicitLabel) existing.label = normalizeText(explicitLabel);
      if (kind !== 'participant' && existing.kind === 'participant') {
        existing.kind = kind;
      }
      if (color) existing.color = color;
      return existing;
    }
    const p: SequenceParticipant = {
      id: cleanId,
      label: normalizeText(explicitLabel ?? cleanId),
      kind,
      color,
    };
    participants.push(p);
    participantMap.set(cleanId, p);
    return p;
  };

  for (const { lineNo, trimmed } of lines) {
    if (/^autonumber\b/i.test(trimmed)) {
      autonumber = true;
      const startMatch = trimmed.match(/^autonumber\s+(\d+)/i);
      if (startMatch) counter = parseInt(startMatch[1], 10);
      continue;
    }

    if (/^(box|end\s+box)\b/i.test(trimmed)) {
      continue;
    }

    // Divider == text ==
    const divMatch = trimmed.match(/^==\s*(.*?)\s*==$/);
    if (divMatch) {
      items.push({ type: 'divider', line: lineNo, text: divMatch[1] || '' });
      continue;
    }

    // Delay ... text ...
    const delayMatch = trimmed.match(/^\.\.\.\s*(.*?)\s*\.\.\.$/);
    if (delayMatch) {
      items.push({ type: 'delay', line: lineNo, text: delayMatch[1] || '' });
      continue;
    }

    // Participant declaration
    const partMatch = trimmed.match(
      /^(actor|participant|boundary|control|entity|database|collections|queue)\s+("[^"]+"|\S+)(?:\s+as\s+("[^"]+"|\S+))?(?:\s+(#[A-Za-z0-9]+))?/i
    );
    if (partMatch) {
      const kind = partMatch[1].toLowerCase() as SequenceParticipant['kind'];
      const first = stripQuotes(partMatch[2]);
      const second = partMatch[3] ? stripQuotes(partMatch[3]) : undefined;
      const color = partMatch[4];
      if (second) {
        ensureParticipant(second, kind, first, color);
      } else {
        ensureParticipant(first, kind, first, color);
      }
      continue;
    }

    // Activate / deactivate
    const actMatch = trimmed.match(/^(activate|deactivate|destroy)\s+("[^"]+"|\S+)/i);
    if (actMatch) {
      const cmd = actMatch[1].toLowerCase();
      const target = stripQuotes(actMatch[2]);
      ensureParticipant(target);
      if (cmd === 'activate') {
        items.push({ type: 'activate', line: lineNo, target });
      } else {
        items.push({ type: 'deactivate', line: lineNo, target });
      }
      continue;
    }

    // Note left/right/over
    const noteMatch = trimmed.match(
      /^note\s+(left|right|over)(?:\s+of)?\s+([^:#]+?)(?:\s+(#[A-Za-z0-9]+))?\s*:\s*(.*)$/i
    );
    if (noteMatch) {
      const pos = noteMatch[1].toLowerCase() as 'left' | 'right' | 'over';
      const targetStr = noteMatch[2].trim();
      const targets = targetStr.split(',').map((t) => {
        const clean = stripQuotes(t);
        ensureParticipant(clean);
        return clean;
      });
      items.push({
        type: 'note',
        line: lineNo,
        position: pos,
        targets,
        text: normalizeText(noteMatch[4]),
        color: noteMatch[3],
      });
      continue;
    }

    // Block starts: alt, opt, loop, par, break, critical, group, ref
    const blockStartMatch = trimmed.match(
      /^(alt|opt|loop|par|break|critical|group|ref)(?:\s+(.*))?$/i
    );
    if (blockStartMatch) {
      const keyword = blockStartMatch[1].toLowerCase() as
        | 'alt'
        | 'opt'
        | 'loop'
        | 'par'
        | 'break'
        | 'critical'
        | 'group'
        | 'ref';
      blockStack.push({ keyword, line: lineNo });
      items.push({
        type: 'blockStart',
        line: lineNo,
        keyword,
        label: blockStartMatch[2]?.trim() || '',
      });
      continue;
    }

    const elseMatch = trimmed.match(/^else(?:\s+(.*))?$/i);
    if (elseMatch) {
      if (blockStack.length === 0) {
        diagnostics.push({
          level: 'warning',
          line: lineNo,
          message: "'else' without an open alt/par/loop block.",
        });
      }
      items.push({ type: 'blockElse', line: lineNo, label: elseMatch[1]?.trim() || '' });
      continue;
    }

    if (/^end$/i.test(trimmed)) {
      if (blockStack.length === 0) {
        diagnostics.push({
          level: 'warning',
          line: lineNo,
          message: "Unexpected 'end' without an open block.",
        });
      } else {
        blockStack.pop();
      }
      items.push({ type: 'blockEnd', line: lineNo });
      continue;
    }

    // Return shortcut
    const returnMatch = trimmed.match(/^return\s+(.*)$/i);
    if (returnMatch) {
      // Find last message to reverse direction
      const lastMsg = [...items].reverse().find((it) => it.type === 'message');
      if (lastMsg && lastMsg.type === 'message') {
        items.push({
          type: 'message',
          line: lineNo,
          from: lastMsg.to,
          to: lastMsg.from,
          label: normalizeText(returnMatch[1]),
          dashed: true,
          arrowStyle: 'solid',
          number: autonumber ? counter++ : undefined,
        });
      }
      continue;
    }

    // Message arrow: A -> B : label
    const msgMatch = trimmed.match(
      /^("[^"]+"|[^\s:<>-]+)\s*(<--|<->|<<-|-->>|-->|-\>>|->x|->|<-|-\\\\|-\/|\\-|\/-)(?:\[(#[A-Za-z0-9]+)\])?\s*("[^"]+"|[^\s:]+)(?:\s+(\+\+|--))?\s*(?::\s*(.*))?$/
    );
    if (msgMatch) {
      let from = stripQuotes(msgMatch[1]);
      let arrow = msgMatch[2];
      let color = msgMatch[3];
      let to = stripQuotes(msgMatch[4]);
      const modifier = msgMatch[5];
      const label = msgMatch[6] ? normalizeText(msgMatch[6]) : '';

      // Reverse arrows normalize direction
      if (arrow === '<-' || arrow === '<--' || arrow === '<<-') {
        const tmp = from;
        from = to;
        to = tmp;
        arrow = arrow === '<--' ? '-->' : arrow === '<<-' ? '->>' : '->';
      }

      const dashed = arrow.startsWith('--');
      let arrowStyle: 'solid' | 'open' | 'lost' | 'async' = 'solid';
      if (arrow === '->>' || arrow === '-->>') arrowStyle = 'open';
      else if (arrow === '->x') arrowStyle = 'lost';
      else if (arrow === '-/' || arrow === '-\\\\') arrowStyle = 'async';

      ensureParticipant(from);
      ensureParticipant(to);

      items.push({
        type: 'message',
        line: lineNo,
        from,
        to,
        label,
        dashed,
        arrowStyle,
        color,
        number: autonumber ? counter++ : undefined,
        activateTarget: modifier === '++',
        deactivateSource: modifier === '--',
      });
      continue;
    }

    diagnostics.push({
      level: 'warning',
      line: lineNo,
      message: `Unrecognized line in Sequence Diagram: "${trimmed}"`,
    });
  }

  for (const unclosed of blockStack) {
    diagnostics.push({
      level: 'warning',
      line: unclosed.line,
      message: `Block '${unclosed.keyword}' is missing closing 'end'.`,
    });
  }

  return {
    kind: 'sequence',
    ...meta,
    autonumber,
    participants,
    items,
  };
}

/* -------------------------------------------------------------------------- */
/*                               Activity Parser                              */
/* -------------------------------------------------------------------------- */

function parseActivity(
  lines: RawLine[],
  meta: { title?: string; header?: string; footer?: string },
  diagnostics: DiagramDiagnostic[]
): ActivityAst {
  let pos = 0;

  function parseBlock(stopTokens: Set<string>): ActivityNode[] {
    const nodes: ActivityNode[] = [];

    while (pos < lines.length) {
      const { lineNo, trimmed } = lines[pos];
      const lower = trimmed.toLowerCase();

      if (stopTokens.has(lower)) {
        break;
      }
      if (
        (stopTokens.has('elseif') && /^elseif\b/i.test(trimmed)) ||
        (stopTokens.has('else') && /^else\b/i.test(trimmed)) ||
        (stopTokens.has('endif') && /^endif\b/i.test(trimmed)) ||
        (stopTokens.has('endwhile') && /^endwhile\b/i.test(trimmed)) ||
        (stopTokens.has('repeat while') && /^repeat\s+while\b/i.test(trimmed)) ||
        (stopTokens.has('fork again') && /^fork\s+again\b/i.test(trimmed)) ||
        (stopTokens.has('end fork') && /^(end\s+fork|end\s+merge)\b/i.test(trimmed)) ||
        (stopTokens.has('}') && trimmed === '}')
      ) {
        break;
      }

      if (/^start$/i.test(trimmed)) {
        nodes.push({ type: 'start', line: lineNo });
        pos++;
        continue;
      }
      if (/^stop$/i.test(trimmed)) {
        nodes.push({ type: 'stop', line: lineNo });
        pos++;
        continue;
      }
      if (/^end$/i.test(trimmed)) {
        nodes.push({ type: 'end', line: lineNo });
        pos++;
        continue;
      }

      // Note attached to previous action
      const noteMatch = trimmed.match(/^note\s+(?:left|right)\s*:\s*(.*)$/i);
      if (noteMatch) {
        const last = nodes[nodes.length - 1];
        if (last && last.type === 'action') {
          last.note = normalizeText(noteMatch[1]);
        }
        pos++;
        continue;
      }

      // Action :text;
      const actionMatch = trimmed.match(/^(#[A-Za-z0-9]+)?:(.+);\s*$/);
      if (actionMatch) {
        nodes.push({
          type: 'action',
          line: lineNo,
          label: normalizeText(actionMatch[2]),
          color: actionMatch[1],
        });
        pos++;
        continue;
      }

      // if (cond) then (label)
      const ifMatch = trimmed.match(/^if\s*\(([^)]*)\)\s*(?:then\s*(?:\(([^)]*)\))?)?/i);
      if (ifMatch) {
        pos++;
        const thenBranch = parseBlock(new Set(['elseif', 'else', 'endif']));
        const elseIfs: { condition: string; label: string; branch: ActivityNode[]; line: number }[] = [];
        let elseLabel: string | undefined;
        let elseBranch: ActivityNode[] = [];

        while (pos < lines.length && /^elseif\b/i.test(lines[pos].trimmed)) {
          const eiLine = lines[pos];
          const eiMatch = eiLine.trimmed.match(
            /^elseif\s*\(([^)]*)\)\s*(?:then\s*(?:\(([^)]*)\))?)?/i
          );
          pos++;
          const branch = parseBlock(new Set(['elseif', 'else', 'endif']));
          elseIfs.push({
            condition: eiMatch?.[1]?.trim() || '',
            label: eiMatch?.[2]?.trim() || 'Yes',
            branch,
            line: eiLine.lineNo,
          });
        }

        if (pos < lines.length && /^else\b/i.test(lines[pos].trimmed)) {
          const elMatch = lines[pos].trimmed.match(/^else\s*(?:\(([^)]*)\))?/i);
          elseLabel = elMatch?.[1]?.trim() || 'No';
          pos++;
          elseBranch = parseBlock(new Set(['endif']));
        }

        if (pos < lines.length && /^endif\b/i.test(lines[pos].trimmed)) {
          pos++;
        } else {
          diagnostics.push({
            level: 'warning',
            line: lineNo,
            message: "Unclosed 'if' block (missing 'endif').",
          });
        }

        nodes.push({
          type: 'if',
          line: lineNo,
          condition: ifMatch[1].trim(),
          thenLabel: ifMatch[2]?.trim() || 'Yes',
          thenBranch,
          elseIfs,
          elseLabel,
          elseBranch,
        });
        continue;
      }

      // while (cond) is (label)
      const whileMatch = trimmed.match(/^while\s*\(([^)]*)\)\s*(?:is\s*\(([^)]*)\))?/i);
      if (whileMatch) {
        pos++;
        const body = parseBlock(new Set(['endwhile']));
        let endLabel: string | undefined;
        if (pos < lines.length && /^endwhile\b/i.test(lines[pos].trimmed)) {
          const ewMatch = lines[pos].trimmed.match(/^endwhile\s*(?:\(([^)]*)\))?/i);
          endLabel = ewMatch?.[1]?.trim();
          pos++;
        } else {
          diagnostics.push({
            level: 'warning',
            line: lineNo,
            message: "Unclosed 'while' block (missing 'endwhile').",
          });
        }
        nodes.push({
          type: 'while',
          line: lineNo,
          condition: whileMatch[1].trim(),
          isLabel: whileMatch[2]?.trim() || 'Yes',
          endLabel,
          body,
        });
        continue;
      }

      // repeat ... repeat while (cond)
      if (/^repeat$/i.test(trimmed)) {
        pos++;
        const body = parseBlock(new Set(['repeat while']));
        let condition = 'repeat?';
        if (pos < lines.length && /^repeat\s+while\b/i.test(lines[pos].trimmed)) {
          const rwMatch = lines[pos].trimmed.match(/^repeat\s+while\s*\(([^)]*)\)/i);
          condition = rwMatch?.[1]?.trim() || 'repeat?';
          pos++;
        } else {
          diagnostics.push({
            level: 'warning',
            line: lineNo,
            message: "Unclosed 'repeat' block (missing 'repeat while (...)').",
          });
        }
        nodes.push({ type: 'repeat', line: lineNo, body, condition });
        continue;
      }

      // fork ... fork again ... end fork
      if (/^fork$/i.test(trimmed)) {
        pos++;
        const branches: ActivityNode[][] = [];
        branches.push(parseBlock(new Set(['fork again', 'end fork'])));
        while (pos < lines.length && /^fork\s+again\b/i.test(lines[pos].trimmed)) {
          pos++;
          branches.push(parseBlock(new Set(['fork again', 'end fork'])));
        }
        if (pos < lines.length && /^(end\s+fork|end\s+merge)\b/i.test(lines[pos].trimmed)) {
          pos++;
        } else {
          diagnostics.push({
            level: 'warning',
            line: lineNo,
            message: "Unclosed 'fork' block (missing 'end fork').",
          });
        }
        nodes.push({ type: 'fork', line: lineNo, branches });
        continue;
      }

      // partition "Name" { ... }
      const partMatch = trimmed.match(/^partition\s+("[^"]+"|\S+)\s*\{?$/i);
      if (partMatch) {
        pos++;
        const body = parseBlock(new Set(['}']));
        if (pos < lines.length && lines[pos].trimmed === '}') {
          pos++;
        }
        nodes.push({
          type: 'partition',
          line: lineNo,
          name: stripQuotes(partMatch[1]),
          body,
        });
        continue;
      }

      diagnostics.push({
        level: 'warning',
        line: lineNo,
        message: `Unrecognized line in Activity Diagram: "${trimmed}"`,
      });
      pos++;
    }

    return nodes;
  }

  return {
    kind: 'activity',
    ...meta,
    nodes: parseBlock(new Set()),
  };
}

/* -------------------------------------------------------------------------- */
/*                             Class / ER Parser                              */
/* -------------------------------------------------------------------------- */

function parseClassMember(line: string): ClassMember {
  let s = line.trim();
  let isStatic = false;
  let isAbstract = false;
  if (s.includes('{static}')) {
    isStatic = true;
    s = s.replace('{static}', '').trim();
  }
  if (s.includes('{abstract}')) {
    isAbstract = true;
    s = s.replace('{abstract}', '').trim();
  }
  let visibility: ClassMember['visibility'];
  if (/^[+\-#~]/.test(s)) {
    visibility = s[0] as ClassMember['visibility'];
    s = s.slice(1).trim();
  }
  const isMethod = s.includes('(') && s.includes(')');
  return { visibility, text: s, isMethod, isStatic, isAbstract };
}

function parseClassDiagram(
  lines: RawLine[],
  meta: { title?: string; header?: string; footer?: string },
  diagnostics: DiagramDiagnostic[]
): ClassAst {
  const entities: ClassEntity[] = [];
  const entityMap = new Map<string, ClassEntity>();
  const relations: ClassRelation[] = [];
  let currentPackage: string | undefined;
  let activeEntity: ClassEntity | null = null;

  const ensureEntity = (
    rawName: string,
    kind: ClassEntity['kind'] = 'class',
    lineNo = 0,
    stereotype?: string,
    color?: string,
    label?: string
  ): ClassEntity => {
    const clean = stripQuotes(rawName);
    const existing = entityMap.get(clean);
    if (existing) {
      if (kind !== 'class' && existing.kind === 'class') existing.kind = kind;
      if (stereotype) existing.stereotype = stereotype;
      if (color) existing.color = color;
      if (label) existing.label = label;
      if (currentPackage && !existing.packageName) existing.packageName = currentPackage;
      return existing;
    }
    const entity: ClassEntity = {
      id: clean,
      label: label ?? clean,
      kind,
      stereotype,
      packageName: currentPackage,
      members: [],
      color,
      line: lineNo,
    };
    entities.push(entity);
    entityMap.set(clean, entity);
    return entity;
  };

  for (const { lineNo, trimmed } of lines) {
    if (activeEntity) {
      if (trimmed === '}') {
        activeEntity = null;
        continue;
      }
      if (/^(--|==|\.\.)$/.test(trimmed)) {
        continue;
      }
      activeEntity.members.push(parseClassMember(trimmed));
      continue;
    }

    if (trimmed === '}') {
      currentPackage = undefined;
      continue;
    }

    const pkgMatch = trimmed.match(/^(?:package|namespace)\s+("[^"]+"|\S+)\s*\{?$/i);
    if (pkgMatch) {
      currentPackage = stripQuotes(pkgMatch[1]);
      continue;
    }

    // Class / interface / enum / entity / abstract class declaration
    const declMatch = trimmed.match(
      /^(abstract\s+class|class|interface|enum|entity)\s+("[^"]+"|\S+)(?:\s+as\s+("[^"]+"|\S+))?(?:\s+<<([^>]+)>>)?(?:\s+(#[A-Za-z0-9]+))?\s*(\{)?$/i
    );
    if (declMatch) {
      const rawKind = declMatch[1].toLowerCase();
      const kind: ClassEntity['kind'] = rawKind.startsWith('abstract')
        ? 'abstract'
        : (rawKind as ClassEntity['kind']);
      const name = stripQuotes(declMatch[2]);
      const alias = declMatch[3] ? stripQuotes(declMatch[3]) : undefined;
      const stereo = declMatch[4]?.trim();
      const color = declMatch[5];
      const opensBrace = Boolean(declMatch[6]);
      const entity = ensureEntity(alias ?? name, kind, lineNo, stereo, color, name);
      if (opensBrace) {
        activeEntity = entity;
      }
      continue;
    }

    // Inline member: ClassName : +method()
    const memberLineMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([^<>|]+)$/);
    if (
      memberLineMatch &&
      !trimmed.includes('--') &&
      !trimmed.includes('..') &&
      !trimmed.includes('->')
    ) {
      const ent = ensureEntity(memberLineMatch[1], 'class', lineNo);
      ent.members.push(parseClassMember(memberLineMatch[2]));
      continue;
    }

    // Relation line
    const relMatch = trimmed.match(
      /^("[^"]+"|\S+)(?:\s+"([^"]*)")?\s*(\|\|--o\{|\}o--\|\||\|\|--\|\||\|\|--\|\{|\}\|-\|\||\}o--o\{|\|\|--\|o|o\|--\|\||<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|<\.\.|--|\.\.)(?:\s+"([^"]*)")?\s+("[^"]+"|\S+)(?:\s*:\s*(.*))?$/
    );
    if (relMatch) {
      const from = stripQuotes(relMatch[1]);
      const leftCard = relMatch[2];
      const arrow = relMatch[3];
      const rightCard = relMatch[4];
      const to = stripQuotes(relMatch[5]);
      const label = relMatch[6]?.trim();

      ensureEntity(from, 'class', lineNo);
      ensureEntity(to, 'class', lineNo);

      relations.push({
        line: lineNo,
        from,
        to,
        arrow,
        leftCard,
        rightCard,
        label,
        dashed: arrow.includes('..'),
      });
      continue;
    }

    diagnostics.push({
      level: 'warning',
      line: lineNo,
      message: `Unrecognized line in Class/ER Diagram: "${trimmed}"`,
    });
  }

  if (activeEntity) {
    diagnostics.push({
      level: 'warning',
      line: activeEntity.line,
      message: `Definition '${activeEntity.label}' is missing closing '}'.`,
    });
  }

  return {
    kind: 'class',
    ...meta,
    entities,
    relations,
  };
}

/* -------------------------------------------------------------------------- */
/*                     Component / UseCase / State Parser                     */
/* -------------------------------------------------------------------------- */

function parseGenericToken(raw: string): { id: string; label: string; shape?: GraphNode['shape'] } {
  const s = raw.trim();
  if (s === '[*]') return { id: '__START_END__', label: '', shape: 'start' };
  if (s.startsWith('[') && s.endsWith(']')) {
    const label = s.slice(1, -1).trim();
    return { id: slugId(label), label, shape: 'component' };
  }
  if (s.startsWith('(') && s.endsWith(')')) {
    const label = s.slice(1, -1).trim();
    return { id: slugId(label), label, shape: 'usecase' };
  }
  if (s.startsWith(':') && s.endsWith(':')) {
    const label = s.slice(1, -1).trim();
    return { id: slugId(label), label, shape: 'actor' };
  }
  const clean = stripQuotes(s);
  return { id: clean, label: clean };
}

function parseGraphDiagram(
  kind: 'component' | 'usecase' | 'state',
  lines: RawLine[],
  meta: { title?: string; header?: string; footer?: string },
  diagnostics: DiagramDiagnostic[]
): GenericGraphAst {
  const nodes: GraphNode[] = [];
  const nodeMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];
  const groups: string[] = [];
  const groupStack: string[] = [];
  let startCount = 0;

  const ensureNode = (
    id: string,
    label: string,
    shape: GraphNode['shape'],
    lineNo: number,
    stereotype?: string,
    color?: string
  ): GraphNode => {
    const existing = nodeMap.get(id);
    if (existing) {
      if (label && existing.label === existing.id) existing.label = label;
      if (shape && existing.shape === 'rectangle') existing.shape = shape;
      if (stereotype) existing.stereotype = stereotype;
      if (color) existing.color = color;
      if (groupStack.length > 0 && !existing.group) {
        existing.group = groupStack[groupStack.length - 1];
      }
      return existing;
    }
    const group = groupStack.length > 0 ? groupStack[groupStack.length - 1] : undefined;
    const node: GraphNode = {
      id,
      label: normalizeText(label || id),
      shape,
      group,
      stereotype,
      color,
      line: lineNo,
    };
    nodes.push(node);
    nodeMap.set(id, node);
    return node;
  };

  for (const { lineNo, trimmed } of lines) {
    if (trimmed === '}') {
      if (groupStack.length > 0) groupStack.pop();
      continue;
    }

    // Group opening: package/node/cloud/folder/frame/rectangle "Name" {
    const grpMatch = trimmed.match(
      /^(package|node|cloud|folder|frame|rectangle|state)\s+("[^"]+"|\S+)(?:\s+as\s+("[^"]+"|\S+))?(?:\s+(#[A-Za-z0-9]+))?\s*\{$/i
    );
    if (grpMatch) {
      const name = stripQuotes(grpMatch[2]);
      if (!groups.includes(name)) groups.push(name);
      groupStack.push(name);
      continue;
    }

    // Component bracket [Name] as alias
    const compMatch = trimmed.match(/^\[([^\]]+)\](?:\s+as\s+("[^"]+"|\S+))?(?:\s+(#[A-Za-z0-9]+))?$/i);
    if (compMatch) {
      const label = compMatch[1].trim();
      const id = compMatch[2] ? stripQuotes(compMatch[2]) : slugId(label);
      ensureNode(id, label, 'component', lineNo, undefined, compMatch[3]);
      continue;
    }

    // Usecase paren (Name) as alias
    const ucMatch = trimmed.match(/^\(([^)]+)\)(?:\s+as\s+("[^"]+"|\S+))?(?:\s+(#[A-Za-z0-9]+))?$/i);
    if (ucMatch) {
      const label = ucMatch[1].trim();
      const id = ucMatch[2] ? stripQuotes(ucMatch[2]) : slugId(label);
      ensureNode(id, label, kind === 'usecase' ? 'usecase' : 'interface', lineNo, undefined, ucMatch[3]);
      continue;
    }

    // Actor shorthand :Name: as alias
    const actorShortMatch = trimmed.match(/^:([^:]+):(?:\s+as\s+("[^"]+"|\S+))?$/i);
    if (actorShortMatch) {
      const label = actorShortMatch[1].trim();
      const id = actorShortMatch[2] ? stripQuotes(actorShortMatch[2]) : slugId(label);
      ensureNode(id, label, 'actor', lineNo);
      continue;
    }

    // Keyword declarations
    const declMatch = trimmed.match(
      /^(component|node|cloud|database|folder|frame|package|rectangle|actor|interface|usecase|queue|storage|state)\s+("[^"]+"|\S+)(?:\s+as\s+("[^"]+"|\S+))?(?:\s+<<([^>]+)>>)?(?:\s+(#[A-Za-z0-9]+))?$/i
    );
    if (declMatch) {
      const shape = declMatch[1].toLowerCase() as GraphNode['shape'];
      const label = stripQuotes(declMatch[2]);
      const id = declMatch[3] ? stripQuotes(declMatch[3]) : slugId(label);
      ensureNode(id, label, shape, lineNo, declMatch[4], declMatch[5]);
      continue;
    }

    // Edge: A --> B : label
    const edgeMatch = trimmed.match(
      /^(\[\*\]|\[[^\]]+\]|\([^)]+\)|:[^:]+:|"[^"]+"|\S+)\s*(<-->|-->|<--|<->|->|<-|\.\.>|<\.\.|--|\.\.|-)\s*(\[\*\]|\[[^\]]+\]|\([^)]+\)|:[^:]+:|"[^"]+"|\S+)(?:\s*:\s*(.*))?$/
    );
    if (edgeMatch) {
      const fromTok = parseGenericToken(edgeMatch[1]);
      const arrow = edgeMatch[2];
      const toTok = parseGenericToken(edgeMatch[3]);
      const label = edgeMatch[4]?.trim();

      let fromId = fromTok.id;
      let toId = toTok.id;

      if (fromId === '__START_END__') {
        fromId = `__start_${++startCount}`;
        ensureNode(fromId, '', 'start', lineNo);
      } else {
        ensureNode(
          fromId,
          fromTok.label,
          fromTok.shape ?? (kind === 'state' ? 'state' : kind === 'usecase' ? 'usecase' : 'component'),
          lineNo
        );
      }

      if (toId === '__START_END__') {
        toId = `__end_${++startCount}`;
        ensureNode(toId, '', 'end', lineNo);
      } else {
        ensureNode(
          toId,
          toTok.label,
          toTok.shape ?? (kind === 'state' ? 'state' : kind === 'usecase' ? 'usecase' : 'component'),
          lineNo
        );
      }

      // Normalize left arrows
      if (arrow === '<--' || arrow === '<-' || arrow === '<..') {
        const tmp = fromId;
        fromId = toId;
        toId = tmp;
      }

      edges.push({
        line: lineNo,
        from: fromId,
        to: toId,
        label,
        dashed: arrow.includes('..'),
        bidirectional: arrow === '<-->' || arrow === '<->',
        hasArrow: arrow.includes('>') || arrow.includes('<'),
        arrowStyle: arrow,
      });
      continue;
    }

    // State description line: StateName : entry / do something
    if (kind === 'state') {
      const descMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.+)$/);
      if (descMatch) {
        const n = ensureNode(descMatch[1], descMatch[1], 'state', lineNo);
        n.description = [...(n.description ?? []), normalizeText(descMatch[2])];
        continue;
      }
    }

    diagnostics.push({
      level: 'warning',
      line: lineNo,
      message: `Unrecognized line in ${kind} diagram: "${trimmed}"`,
    });
  }

  if (groupStack.length > 0) {
    diagnostics.push({
      level: 'warning',
      line: lines[lines.length - 1]?.lineNo ?? 1,
      message: `Block '${groupStack[groupStack.length - 1]}' is missing closing '}'.`,
    });
  }

  return {
    kind,
    ...meta,
    nodes,
    edges,
    groups,
  };
}

/* -------------------------------------------------------------------------- */
/*                               MindMap Parser                               */
/* -------------------------------------------------------------------------- */

function parseMindMap(
  lines: RawLine[],
  meta: { title?: string; header?: string; footer?: string }
): MindMapAst {
  let root: MindMapNode | null = null;
  const stack: MindMapNode[] = [];
  let side: 'right' | 'left' = 'right';
  let idCounter = 1;

  for (const { lineNo, trimmed } of lines) {
    if (/^left\s+side$/i.test(trimmed)) {
      side = 'left';
      continue;
    }
    if (/^right\s+side$/i.test(trimmed)) {
      side = 'right';
      continue;
    }

    const m = trimmed.match(/^(\*+|[+-]+)\s+(.+)$/);
    if (!m) continue;

    const depth = m[1].length;
    const nodeSide: MindMapNode['side'] =
      depth === 1 ? 'root' : m[1].startsWith('-') ? 'left' : side;
    const node: MindMapNode = {
      id: `mm_${idCounter++}`,
      label: normalizeText(m[2]),
      depth,
      side: nodeSide,
      children: [],
      line: lineNo,
    };

    if (!root || depth === 1) {
      root = node;
      stack.length = 0;
      stack.push(node);
      continue;
    }

    while (stack.length > 0 && stack[stack.length - 1].depth >= depth) {
      stack.pop();
    }

    const parent = stack[stack.length - 1] ?? root;
    parent.children.push(node);
    stack.push(node);
  }

  return {
    kind: 'mindmap',
    ...meta,
    root,
  };
}

/* -------------------------------------------------------------------------- */
/*                                Entry Point                                 */
/* -------------------------------------------------------------------------- */

export function parsePlantUml(source: string): ParsedDiagram {
  const { lines, title, header, footer, startKind, diagnostics } = preprocessLines(source);
  const meta = { title, header, footer };
  const lineCount = source.replace(/\r\n/g, '\n').split('\n').length;

  const kind = detectDiagramKind(lines, startKind);
  let ast: DiagramAst;

  switch (kind) {
    case 'sequence':
      ast = parseSequence(lines, meta, diagnostics);
      break;
    case 'activity':
      ast = parseActivity(lines, meta, diagnostics);
      break;
    case 'class':
      ast = parseClassDiagram(lines, meta, diagnostics);
      break;
    case 'component':
    case 'usecase':
    case 'state':
      ast = parseGraphDiagram(kind, lines, meta, diagnostics);
      break;
    case 'mindmap':
      ast = parseMindMap(lines, meta);
      break;
    default:
      ast = { kind: 'unknown', ...meta };
      if (lines.length > 0) {
        diagnostics.push({
          level: 'warning',
          line: lines[0].lineNo,
          message:
            'Unrecognized diagram type. Use Sequence, Activity, Class/ER, Component, Use Case, State, or MindMap syntax.',
        });
      }
      break;
  }

  return { ast, diagnostics, lineCount };
}
