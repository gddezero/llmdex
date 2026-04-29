import { t, type Locale } from './i18n';

export interface FeedbackI18nProps {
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
}

export function getFeedbackI18n(locale: Locale): FeedbackI18nProps {
  return {
    open: t(locale, 'feedback_open_button'),
    title: t(locale, 'feedback_modal_title'),
    kind_label: t(locale, 'feedback_kind_label'),
    kind_data_correction: t(locale, 'feedback_kind_data_correction'),
    kind_recipe_stale: t(locale, 'feedback_kind_recipe_stale'),
    kind_formula_mismatch: t(locale, 'feedback_kind_formula_mismatch'),
    kind_dead_link: t(locale, 'feedback_kind_dead_link'),
    notes_label: t(locale, 'feedback_notes_label'),
    submit: t(locale, 'feedback_submit'),
    cancel: t(locale, 'feedback_cancel'),
  };
}
