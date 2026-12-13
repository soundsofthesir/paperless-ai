/**
 * Writes the summary and the digital version of a document: the text rewritten as a reflowing,
 * email-style message (Markdown), with tables recreated, instead of a copy of the page layout.
 *
 * A separate request from the analysis: the rewrite is about as long as the document, so it would
 * not fit the analysis answer budget, and it is plain Markdown rather than JSON.
 */
import type { AppContext } from '../context.js';
import type { AppConfig } from '../config/schema.js';
import { contextBudget } from '../ai/factory.js';
import { estimateTokens, normalizeContent, truncateToTokens } from '../ai/tokens.js';
import type { ChatMessage } from '../ai/types.js';
import { wizardLanguage } from '../../shared/promptWizard.js';
import type { NewDigitalVersion } from './digitalRepo.js';

/** Room for the summary and the Markdown overhead (table pipes, headings). */
const ANSWER_OVERHEAD_TOKENS = 600;
const ANSWER_GROWTH = 1.3;
const MIN_ANSWER_TOKENS = 1500;
const MAX_ANSWER_TOKENS = 32_000;
/** Below this many tokens for the document text the request is not worth sending. */
const MIN_INPUT_TOKENS = 200;

export function digitalSystemPrompt(language: string | null): string {
  const summaryLanguage = language ?? 'the language of the document';
  return `You turn the text of a document (often from a scan, with OCR errors and page layout) into a clean digital copy that reads as if the sender had written it as an email.

Rules for the digital copy:
- Rewrite it as reflowing text: paragraphs, headings, lists. Do not reproduce the page layout, columns or line breaks of the paper.
- Keep every piece of information: names, addresses, reference and account numbers, amounts, dates, line items, terms and conditions. Do not add, interpret, shorten or leave out anything.
- Recreate every table as a Markdown table with the same columns, rows and values, exactly as in the document. Totals stay where they are.
- Keep the language of the document. Do not translate.
- Start with the subject as a heading. Put the sender's contact, bank and registration details at the end, compactly, like an email signature.
- Leave out page artefacts: page numbers, headers and footers repeated on every page, "continued overleaf", fold marks, scanner noise.
- Correct an OCR error only when the right word or number is certain from the context.
- Markdown only: no code fences, no HTML, no comments of your own.

Then write a summary in ${summaryLanguage}: one to three sentences on what the document is, who sent it, the key amounts and dates, and anything the recipient has to do.

Answer in exactly this form and nothing else:
<summary>
…
</summary>
<document>
…
</document>`;
}

/** Read the answer; an answer cut off by the output limit keeps what it has. */
export function parseDigitalAnswer(text: string): { summary: string; body: string } {
  const summary = /<summary>([\s\S]*?)(?:<\/summary>|<document>|$)/i.exec(text)?.[1] ?? '';
  const body = /<document>([\s\S]*?)(?:<\/document>|$)/i.exec(text)?.[1] ?? '';
  return { summary: summary.trim(), body: stripFence(body.trim()) };
}

/** Some models wrap Markdown in a code fence despite the rule. */
function stripFence(s: string): string {
  const m = /^```(?:markdown|md)?\n([\s\S]*?)\n```$/i.exec(s);
  return m ? m[1].trim() : s;
}

export interface DigitalOptions {
  documentId: number;
  processing?: AppConfig['processing'];
  model?: string | null;
  signal?: AbortSignal;
}

export async function generateDigitalVersion(
  ctx: AppContext,
  rawContent: string,
  opts: DigitalOptions,
): Promise<NewDigitalVersion | null> {
  const content = normalizeContent(rawContent);
  if (content.length < 10) return null;
  const cfg = ctx.cfg;
  const system = digitalSystemPrompt(wizardLanguage((opts.processing ?? cfg.processing).promptWizard));
  const wrapper = 'Document content:\n"""\n\n"""';
  const contentTokens = estimateTokens(content);
  const maxTokens = Math.min(
    MAX_ANSWER_TOKENS,
    Math.max(MIN_ANSWER_TOKENS, Math.ceil(contentTokens * ANSWER_GROWTH) + ANSWER_OVERHEAD_TOKENS),
  );
  const budget = contextBudget(cfg.ai) - maxTokens - estimateTokens(system) - estimateTokens(wrapper) - 16;
  if (budget < MIN_INPUT_TOKENS) return null;
  const { text, truncated: inputTruncated } = truncateToTokens(content, Math.floor(budget * 0.95));
  const messages: ChatMessage[] = [
    { role: 'system', content: system },
    { role: 'user', content: `Document content:\n"""\n${text}\n"""` },
  ];
  const llm = ctx.llm(opts.model);
  const result = await llm.complete(messages, { temperature: 0, maxTokens, signal: opts.signal });
  ctx.recordUsage('digital', result, opts.documentId);
  const { summary, body } = parseDigitalAnswer(result.text);
  if (!body) throw new Error('The model returned no digital version');
  return { summary, body, truncated: inputTruncated || Boolean(result.truncated), model: result.model };
}
