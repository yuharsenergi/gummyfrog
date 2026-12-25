export type TokenKind =
  | 'plain'
  | 'comment'
  | 'directive'
  | 'keyword'
  | 'string'
  | 'arrow'
  | 'color'
  | 'action'
  | 'punctuation';

export interface HighlightToken {
  kind: TokenKind;
  text: string;
}

const DIRECTIVE_RE = /^@(startuml|enduml|startmindmap|endmindmap|startwbs|endwbs|startgantt|endgantt|startjson|endjson)/i;
const KEYWORDS = new Set([
  'actor',
  'participant',
  'boundary',
  'control',
  'entity',
  'database',
  'collections',
  'queue',
  'class',
  'abstract',
  'interface',
  'enum',
  'package',
  'namespace',
  'component',
  'node',
  'cloud',
  'folder',
  'frame',
  'rectangle',
  'storage',
  'usecase',
  'state',
  'as',
  'title',
  'header',
  'footer',
  'caption',
  'autonumber',
  'activate',
  'deactivate',
  'destroy',
  'create',
  'return',
  'note',
  'end',
  'left',
  'right',
  'over',
  'of',
  'alt',
  'opt',
  'loop',
  'par',
  'break',
  'critical',
  'group',
  'ref',
  'else',
  'elseif',
  'if',
  'then',
  'endif',
  'while',
  'is',
  'endwhile',
  'repeat',
  'fork',
  'again',
  'partition',
  'start',
  'stop',
  'skinparam',
  'hide',
  'show',
  'side',
  'legend',
  'box',
]);

const ARROW_RE =
  /^(<\|--|\|\|--o\{|\}o--\|\||\|\|--\|\||\|\|--\|{|\}\|-\|\||--\|>|<--\||<\|--|\*--|--\*|o--|--o|<\|\.\.|\.\.\|>|-->|<--|-\>>|<<-|->|<-|\.\.>|<\.\.|--|\.\.|==)/;

export function tokenizePlantUmlLine(line: string): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  let i = 0;

  // Leading whitespace
  const wsMatch = line.match(/^\s+/);
  if (wsMatch) {
    tokens.push({ kind: 'plain', text: wsMatch[0] });
    i = wsMatch[0].length;
  }

  const rest = line.slice(i);

  // Single-line comment starting with '
  if (rest.startsWith("'")) {
    tokens.push({ kind: 'comment', text: rest });
    return tokens;
  }

  // Divider == ... ==
  if (rest.startsWith('==') && rest.endsWith('==') && rest.length >= 4) {
    tokens.push({ kind: 'directive', text: rest });
    return tokens;
  }

  // Directive @startuml, @enduml, etc.
  const dirMatch = rest.match(DIRECTIVE_RE);
  if (dirMatch) {
    tokens.push({ kind: 'directive', text: dirMatch[0] });
    if (dirMatch[0].length < rest.length) {
      tokens.push({ kind: 'plain', text: rest.slice(dirMatch[0].length) });
    }
    return tokens;
  }

  // Activity action line :Do something;
  if (rest.startsWith(':') && rest.includes(';')) {
    const semiIdx = rest.indexOf(';');
    tokens.push({ kind: 'action', text: rest.slice(0, semiIdx + 1) });
    if (semiIdx + 1 < rest.length) {
      tokens.push({ kind: 'plain', text: rest.slice(semiIdx + 1) });
    }
    return tokens;
  }

  // Mindmap bullets at start
  const mmMatch = rest.match(/^(\*+|[+-]+)\s/);
  if (mmMatch) {
    tokens.push({ kind: 'directive', text: mmMatch[1] });
    tokens.push({ kind: 'plain', text: rest.slice(mmMatch[1].length) });
    return tokens;
  }

  while (i < line.length) {
    const slice = line.slice(i);

    // Inline comment
    if (slice.startsWith("'") && (i === 0 || /\s/.test(line[i - 1]))) {
      tokens.push({ kind: 'comment', text: slice });
      break;
    }

    // String literal "..."
    if (slice[0] === '"') {
      let end = 1;
      while (end < slice.length && slice[end] !== '"') {
        if (slice[end] === '\\' && end + 1 < slice.length) end++;
        end++;
      }
      if (end < slice.length) end++;
      tokens.push({ kind: 'string', text: slice.slice(0, end) });
      i += end;
      continue;
    }

    // Color literal #RRGGBB or #word
    const colorMatch = slice.match(/^#(?:[0-9a-fA-F]{3,8}|[a-zA-Z]+)/);
    if (colorMatch && (i === 0 || /[\s:;,[]/.test(line[i - 1]))) {
      tokens.push({ kind: 'color', text: colorMatch[0] });
      i += colorMatch[0].length;
      continue;
    }

    // Arrow token
    const arrowMatch = slice.match(ARROW_RE);
    if (arrowMatch) {
      tokens.push({ kind: 'arrow', text: arrowMatch[0] });
      i += arrowMatch[0].length;
      continue;
    }

    // Word / keyword
    const wordMatch = slice.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (wordMatch) {
      const w = wordMatch[0];
      tokens.push({
        kind: KEYWORDS.has(w.toLowerCase()) ? 'keyword' : 'plain',
        text: w,
      });
      i += w.length;
      continue;
    }

    // Punctuation
    if (/[{}()[\]:;,|]/.test(slice[0])) {
      tokens.push({ kind: 'punctuation', text: slice[0] });
      i += 1;
      continue;
    }

    // Consume until next interesting char
    let j = 1;
    while (
      j < slice.length &&
      !/["'#{}()[\]:;,|A-Za-z_\-<>.=*o\\]/.test(slice[j])
    ) {
      j++;
    }
    tokens.push({ kind: 'plain', text: slice.slice(0, j) });
    i += j;
  }

  return tokens;
}
