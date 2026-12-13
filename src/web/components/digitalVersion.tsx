import type { DigitalVersion } from '@shared/api';
import { Markdown } from './Markdown';
import { t } from '../lib/i18n';

/** The AI's email-style rewrite of a document, with its summary on top. */
export function DigitalView({ digital }: { digital: DigitalVersion }) {
  return (
    <div className="h-full overflow-auto bg-surface">
      <article className="mx-auto max-w-[68ch] px-6 py-8 sm:px-10">
        {digital.summary && (
          <section aria-label={t('Summary')} className="mb-8 rounded-xl bg-surface-2 px-5 py-4 ring-1 ring-border">
            <h2 className="mb-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase">{t('Summary')}</h2>
            <p className="text-[0.95rem] leading-relaxed text-fg">{digital.summary}</p>
          </section>
        )}
        <Markdown text={digital.body} className="prose-digital" />
        {digital.truncated && (
          <p className="mt-8 border-t border-border pt-3 text-xs text-muted">
            {t('Covers the first part of the document only.')}
          </p>
        )}
      </article>
    </div>
  );
}
