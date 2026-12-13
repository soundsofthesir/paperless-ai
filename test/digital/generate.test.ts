import { describe, expect, it } from 'vitest';
import { digitalSystemPrompt, parseDigitalAnswer } from '../../src/server/digital/generate.js';

describe('digital version answer', () => {
  it('reads the summary and the document', () => {
    const answer =
      '<summary>\nInvoice from City Power, 76.90 EUR due 30 April.\n</summary>\n<document>\n# Invoice 2024-77\n\n| Item | Amount |\n| --- | --- |\n| Power | 76.90 |\n</document>';
    expect(parseDigitalAnswer(answer)).toEqual({
      summary: 'Invoice from City Power, 76.90 EUR due 30 April.',
      body: '# Invoice 2024-77\n\n| Item | Amount |\n| --- | --- |\n| Power | 76.90 |',
    });
  });

  it('keeps what an answer cut off by the output limit has', () => {
    expect(parseDigitalAnswer('<summary>A letter.</summary>\n<document>\n# Letter\n\nDear Sir,\nwe are wri')).toEqual({
      summary: 'A letter.',
      body: '# Letter\n\nDear Sir,\nwe are wri',
    });
  });

  it('removes a code fence around the Markdown', () => {
    expect(parseDigitalAnswer('<summary>S</summary><document>\n```markdown\n# Title\n```\n</document>').body).toBe('# Title');
  });

  it('gives an empty document for an answer without the tags', () => {
    expect(parseDigitalAnswer('{"title":"x"}')).toEqual({ summary: '', body: '' });
  });
});

describe('digital version prompt', () => {
  it('asks for the summary in the configured language, the rewrite in the document language', () => {
    const prompt = digitalSystemPrompt('English');
    expect(prompt).toContain('summary in English');
    expect(prompt).toContain('Keep the language of the document');
    expect(prompt).toContain('Markdown table');
    expect(digitalSystemPrompt(null)).toContain('summary in the language of the document');
  });
});
