import { useEffect, useState } from 'react';
import { History, MessageSquare, ShieldCheck, X } from 'lucide-react';
import { APP_META, FAQ_ITEMS, RELEASE_NOTES } from '../config/appMeta';

interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

type InfoPanel = 'none' | 'release' | 'faq';

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

export function AboutModal({ open, onClose }: AboutModalProps) {
  const [panel, setPanel] = useState<InfoPanel>('none');

  useEffect(() => {
    if (!open) {
      setPanel('none');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const togglePanel = (next: InfoPanel) => {
    setPanel((cur) => (cur === next ? 'none' : next));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="shrink-0 px-6 py-4 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
          <h2
            id="about-modal-title"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            About {APP_META.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about dialog"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-7 flex flex-col items-center text-center">
          {/* App Monogram Mark */}
          <div
            aria-hidden="true"
            className="w-16 h-16 rounded-2xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 flex items-center justify-center text-3xl font-extrabold tracking-tight shadow-sm select-none"
          >
            {APP_META.monogram}
          </div>

          <h3 className="mt-4 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {APP_META.name}
          </h3>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            Version {APP_META.version} · {APP_META.badge}
          </p>

          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {APP_META.description}
          </p>

          {/* 2x2 Action Button Grid */}
          <div className="mt-6 w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={APP_META.githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
            >
              <GitHubIcon className="w-4 h-4 shrink-0" />
              <span>GitHub Repository</span>
            </a>

            <a
              href={APP_META.licenseUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600 transition-colors"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{APP_META.licenseName}</span>
            </a>

            <button
              type="button"
              onClick={() => togglePanel('release')}
              aria-expanded={panel === 'release'}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                panel === 'release'
                  ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <History className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{panel === 'release' ? 'Hide Release Notes' : 'Show Release Notes'}</span>
            </button>

            <button
              type="button"
              onClick={() => togglePanel('faq')}
              aria-expanded={panel === 'faq'}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                panel === 'faq'
                  ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
              }`}
            >
              <MessageSquare className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>FAQ</span>
            </button>
          </div>

          {/* Expandable Release Notes */}
          {panel === 'release' && (
            <div className="mt-4 w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
              {RELEASE_NOTES.map((entry) => (
                <div key={entry.version}>
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <span>Version {entry.version}</span>
                    <span className="text-slate-500 dark:text-slate-400 font-normal tabular-nums">
                      {entry.date}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4 leading-relaxed">
                    {entry.highlights.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {/* Expandable FAQ */}
          {panel === 'faq' && (
            <div className="mt-4 w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3">
              {FAQ_ITEMS.map((faq, i) => (
                <div key={i}>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {faq.question}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Developer Attribution */}
          <p className="mt-6 text-xs text-slate-500 dark:text-slate-400">
            Developed and maintained by{' '}
            <a
              href={APP_META.developerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-sky-600 dark:text-teal-400 hover:underline"
            >
              {APP_META.developerName}
            </a>
            .
          </p>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
