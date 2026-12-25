import { useEffect } from 'react';
import { X } from 'lucide-react';
import { DIAGRAM_TEMPLATES, type DiagramTemplate } from '../utils/plantumlTemplates';

interface SyntaxGuideModalProps {
  open: boolean;
  onClose: () => void;
  onUseTemplate: (tpl: DiagramTemplate) => void;
}

const SNIPPETS = [
  {
    name: 'Sequence Diagram',
    syntax:
      'actor, participant, database, queue · ->, -->, ->> · autonumber · activate/deactivate · alt/else/end · loop/opt/par · note right/left/over · == Divider ==',
  },
  {
    name: 'Activity / Flowchart',
    syntax:
      'start, stop · :Action; · if (Condition?) then (Yes) ... else (No) ... endif · while/endwhile · repeat/repeat while · fork/fork again/end fork · partition "Name" { }',
  },
  {
    name: 'Class & ER Diagram',
    syntax:
      'class, abstract class, interface, enum, entity · + - # ~ field/method() · <|--, *--, o--, -->, ..|>, ||--o{ · "1" *-- "*"',
  },
  {
    name: 'Component / Architecture',
    syntax: '[Component] as id · database, queue, node, cloud, package "Group" { } · -->, ..>, --',
  },
  {
    name: 'Use Case & State',
    syntax: 'actor "User" · usecase "Action" · (Action) · [*] --> Draft · Draft --> Open : Submit',
  },
  {
    name: 'MindMap',
    syntax: '@startmindmap · * Root · ** Branch · *** Sub-branch · @endmindmap',
  },
];

export function SyntaxGuideModal({ open, onClose, onUseTemplate }: SyntaxGuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="syntax-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 py-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="syntax-guide-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Offline Syntax Guide & Templates
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Pure TypeScript engine running 100% in your browser with zero internet or Java required.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6">
          <section>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Supported Syntax
            </h3>
            <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {SNIPPETS.map((item) => (
                <div
                  key={item.name}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4"
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 sm:w-48 shrink-0">
                    {item.name}
                  </span>
                  <code className="text-xs font-mono text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.syntax}
                  </code>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Load Starter Template
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DIAGRAM_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    onUseTemplate(tpl);
                    onClose();
                  }}
                  className="text-left p-3 rounded-md border border-slate-200 dark:border-slate-800 hover:border-teal-600/60 dark:hover:border-teal-400/60 bg-slate-50/60 dark:bg-slate-950/40 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {tpl.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tpl.description}
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="shrink-0 px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>Use Chrome or Edge for direct read/write access to local folders.</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 font-medium rounded-md bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
