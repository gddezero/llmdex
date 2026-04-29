import * as React from 'react';
import { useState } from 'react';
import { buildIssueUrl, type FeedbackKind, type FeedbackContext } from '../lib/feedback-url';

interface Props {
  context: Omit<FeedbackContext, 'current_url' | 'kind' | 'notes'>;
  defaultKind: FeedbackKind;
  i18n: {
    open: string;
    title: string;
    kind_label: string;
    kind_data_correction: string;
    kind_recipe_stale: string;
    kind_formula_mismatch: string;
    kind_dead_link: string;
    notes_label: string;
    submit: string;
    cancel: string;
  };
}

const KIND_OPTIONS: FeedbackKind[] = ['data-correction', 'recipe-stale', 'formula-mismatch', 'dead-link'];

export default function FeedbackButton({ context, defaultKind, i18n }: Props): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<FeedbackKind>(defaultKind);
  const [notes, setNotes] = useState('');

  const submit = (): void => {
    const url = buildIssueUrl({
      ...context,
      kind,
      current_url: typeof window !== 'undefined' ? window.location.href : '',
      notes: notes || undefined,
    });
    window.open(url, '_blank', 'noopener');
    setOpen(false);
  };

  const kindLabel = (k: FeedbackKind): string => {
    const map: Record<FeedbackKind, string> = {
      'data-correction': i18n.kind_data_correction,
      'recipe-stale': i18n.kind_recipe_stale,
      'formula-mismatch': i18n.kind_formula_mismatch,
      'dead-link': i18n.kind_dead_link,
    };
    return map[k];
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-xs muted hover:text-[var(--color-accent)] ml-2"
        aria-label={i18n.open}
      >
        🚩
      </button>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setOpen(false)}
        >
          <div className="card p-4 max-w-md w-full mx-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold mb-3">{i18n.title}</h3>
            <label className="block text-xs mb-3">
              <span className="muted block mb-1">{i18n.kind_label}</span>
              <select value={kind} onChange={(e) => setKind(e.target.value as FeedbackKind)} className="card px-2 py-1 w-full">
                {KIND_OPTIONS.map((k) => <option key={k} value={k}>{kindLabel(k)}</option>)}
              </select>
            </label>
            <label className="block text-xs mb-3">
              <span className="muted block mb-1">{i18n.notes_label}</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="card px-2 py-1 w-full text-xs" />
            </label>
            <div className="flex gap-2 justify-end text-sm">
              <button type="button" onClick={() => setOpen(false)} className="muted px-3 py-1">{i18n.cancel}</button>
              <button type="button" onClick={submit} className="px-3 py-1 rounded bg-[var(--color-accent)] text-white">{i18n.submit}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
