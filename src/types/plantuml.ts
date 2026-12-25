export type DiagramKind =
  | 'sequence'
  | 'activity'
  | 'class'
  | 'component'
  | 'usecase'
  | 'state'
  | 'mindmap'
  | 'unknown';

export type DiagramThemeId =
  | 'clean'
  | 'classic'
  | 'blueprint'
  | 'monochrome'
  | 'dark';

export interface DiagramDiagnostic {
  level: 'warning' | 'error';
  line: number;
  message: string;
}

export interface SequenceParticipant {
  id: string;
  label: string;
  kind:
    | 'participant'
    | 'actor'
    | 'boundary'
    | 'control'
    | 'entity'
    | 'database'
    | 'collections'
    | 'queue';
  color?: string;
}

export type SequenceItem =
  | {
      type: 'message';
      line: number;
      from: string;
      to: string;
      label: string;
      dashed: boolean;
      arrowStyle: 'solid' | 'open' | 'lost' | 'async';
      color?: string;
      number?: number;
      activateTarget?: boolean;
      deactivateSource?: boolean;
    }
  | {
      type: 'note';
      line: number;
      position: 'left' | 'right' | 'over';
      targets: string[];
      text: string;
      color?: string;
    }
  | {
      type: 'divider';
      line: number;
      text: string;
    }
  | {
      type: 'delay';
      line: number;
      text: string;
    }
  | {
      type: 'activate';
      line: number;
      target: string;
    }
  | {
      type: 'deactivate';
      line: number;
      target: string;
    }
  | {
      type: 'blockStart';
      line: number;
      keyword: 'alt' | 'opt' | 'loop' | 'par' | 'break' | 'critical' | 'group' | 'ref';
      label: string;
    }
  | {
      type: 'blockElse';
      line: number;
      label: string;
    }
  | {
      type: 'blockEnd';
      line: number;
    };

export interface SequenceAst {
  kind: 'sequence';
  title?: string;
  header?: string;
  footer?: string;
  autonumber: boolean;
  participants: SequenceParticipant[];
  items: SequenceItem[];
}

export type ActivityNode =
  | { type: 'start'; line: number }
  | { type: 'stop'; line: number }
  | { type: 'end'; line: number }
  | { type: 'action'; line: number; label: string; color?: string; note?: string }
  | {
      type: 'if';
      line: number;
      condition: string;
      thenLabel: string;
      thenBranch: ActivityNode[];
      elseIfs: { condition: string; label: string; branch: ActivityNode[]; line: number }[];
      elseLabel?: string;
      elseBranch: ActivityNode[];
    }
  | {
      type: 'while';
      line: number;
      condition: string;
      isLabel: string;
      endLabel?: string;
      body: ActivityNode[];
    }
  | {
      type: 'repeat';
      line: number;
      body: ActivityNode[];
      condition: string;
    }
  | {
      type: 'fork';
      line: number;
      branches: ActivityNode[][];
    }
  | {
      type: 'partition';
      line: number;
      name: string;
      body: ActivityNode[];
    };

export interface ActivityAst {
  kind: 'activity';
  title?: string;
  header?: string;
  footer?: string;
  nodes: ActivityNode[];
}

export interface ClassMember {
  visibility?: '+' | '-' | '#' | '~';
  text: string;
  isMethod: boolean;
  isStatic?: boolean;
  isAbstract?: boolean;
}

export interface ClassEntity {
  id: string;
  label: string;
  kind: 'class' | 'abstract' | 'interface' | 'enum' | 'entity';
  stereotype?: string;
  packageName?: string;
  members: ClassMember[];
  color?: string;
  line: number;
}

export interface ClassRelation {
  line: number;
  from: string;
  to: string;
  arrow: string;
  leftCard?: string;
  rightCard?: string;
  label?: string;
  dashed: boolean;
}

export interface ClassAst {
  kind: 'class';
  title?: string;
  header?: string;
  footer?: string;
  entities: ClassEntity[];
  relations: ClassRelation[];
}

export interface GraphNode {
  id: string;
  label: string;
  shape:
    | 'component'
    | 'node'
    | 'cloud'
    | 'database'
    | 'folder'
    | 'frame'
    | 'package'
    | 'rectangle'
    | 'actor'
    | 'interface'
    | 'usecase'
    | 'queue'
    | 'storage'
    | 'state'
    | 'start'
    | 'end';
  group?: string;
  stereotype?: string;
  description?: string[];
  color?: string;
  line: number;
}

export interface GraphEdge {
  line: number;
  from: string;
  to: string;
  label?: string;
  dashed: boolean;
  bidirectional?: boolean;
  hasArrow: boolean;
  arrowStyle?: string;
}

export interface GenericGraphAst {
  kind: 'component' | 'usecase' | 'state';
  title?: string;
  header?: string;
  footer?: string;
  nodes: GraphNode[];
  edges: GraphEdge[];
  groups: string[];
}

export interface MindMapNode {
  id: string;
  label: string;
  depth: number;
  side: 'root' | 'right' | 'left';
  children: MindMapNode[];
  line: number;
}

export interface MindMapAst {
  kind: 'mindmap';
  title?: string;
  header?: string;
  footer?: string;
  root: MindMapNode | null;
}

export interface UnknownAst {
  kind: 'unknown';
  title?: string;
  header?: string;
  footer?: string;
}

export type DiagramAst =
  | SequenceAst
  | ActivityAst
  | ClassAst
  | GenericGraphAst
  | MindMapAst
  | UnknownAst;

export interface ParsedDiagram {
  ast: DiagramAst;
  diagnostics: DiagramDiagnostic[];
  lineCount: number;
}

export interface RenderResult {
  svg: string;
  width: number;
  height: number;
  kind: DiagramKind;
  elementCount: number;
  diagnostics: DiagramDiagnostic[];
  title?: string;
}

export interface WorkspaceFile {
  id: string;
  name: string;
  path: string;
  content: string;
  savedContent: string;
  updatedAt: number;
  source: 'workspace' | 'local-folder' | 'local-file';
  collectionId?: string | null;
}

export interface DiagramCollection {
  id: string;
  name: string;
  collapsed: boolean;
  createdAt: number;
  source?: 'workspace' | 'local-folder' | 'imported';
}

export interface ExportedCollectionItem {
  name: string;
  files: {
    name: string;
    content: string;
    updatedAt?: number;
  }[];
}

export interface CollectionExportBundle {
  format: 'puml-studio-collection';
  version: 1;
  exportedAt: string;
  collections: ExportedCollectionItem[];
}

export interface DiagramTheme {
  id: DiagramThemeId;
  name: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  border: string;
  text: string;
  mutedText: string;
  line: string;
  noteBg: string;
  noteBorder: string;
  noteText: string;
  groupBg: string;
  groupBorder: string;
  groupHeaderBg: string;
  lifeline: string;
  activationBg: string;
  activationBorder: string;
  success: string;
  danger: string;
}
