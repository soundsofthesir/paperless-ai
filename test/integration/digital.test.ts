import { afterEach, describe, expect, it } from 'vitest';
import type { DigitalVersion } from '../../src/shared/api.js';
import { analysisJson, createHarness, type Harness, type HarnessOptions } from '../helpers/appHarness.js';

let h: Harness | null = null;
afterEach(async () => {
  await h?.close();
  h = null;
});

const ON: HarnessOptions = { config: { processing: { functions: { digitalVersion: true } } } };
const LETTER =
  'City Power GmbH · Main St 1\nInvoice no. 2024-77\nPower 01-03/2099 76,90 EUR\nPayable until 30.04.2099.\nPage 1 of 1';
const DIGITAL =
  '<summary>Invoice 2024-77 from City Power over 76.90 EUR, due 30 April 2099.</summary>\n<document>\n# Invoice 2024-77\n\n| Item | Amount |\n| --- | --- |\n| Power 01-03/2099 | 76,90 EUR |\n</document>';

async function harness(opts: HarnessOptions) {
  h = await createHarness(opts);
  const cookie = await h.login();
  const process = async () => {
    await h!.inject({ method: 'POST', url: '/api/processing/scan', headers: h!.apiKeyHeaders() });
    await h!.engine.drain(10_000);
  };
  const digital = async (id: number) =>
    (
      await h!.inject({ method: 'GET', url: `/api/documents/${id}/digital`, headers: { cookie } })
    ).json() as DigitalVersion | null;
  return { hh: h, process, digital };
}

describe('summary and digital version', () => {
  it('writes them after the analysis and serves them with the document', async () => {
    const { hh, process, digital } = await harness(ON);
    hh.paperless.addDocument({ id: 5, title: 'scan.pdf', content: LETTER });
    hh.llm.reply((req) => (req.system.includes('clean digital copy') ? DIGITAL : analysisJson({ title: 'Invoice 2024-77' })));
    await process();

    const requests = hh.llm.chatRequests();
    expect(requests).toHaveLength(2);
    expect(JSON.stringify(requests[1].body)).toContain('Invoice no. 2024-77');
    expect(await digital(5)).toMatchObject({
      summary: 'Invoice 2024-77 from City Power over 76.90 EUR, due 30 April 2099.',
      body: expect.stringContaining('| Power 01-03/2099 | 76,90 EUR |'),
      truncated: false,
      model: expect.any(String),
    });
    expect(hh.paperless.docs.get(5)?.title).toBe('Invoice 2024-77');
  });

  it('keeps the analysis when the digital version fails', async () => {
    const { hh, process, digital } = await harness(ON);
    hh.paperless.addDocument({ id: 6, title: 'scan.pdf', content: LETTER });
    hh.llm.reply((req) =>
      req.system.includes('clean digital copy')
        ? { status: 400, error: { message: 'bad request' } }
        : analysisJson({ title: 'Invoice 2024-77' }),
    );
    await process();
    expect(await digital(6)).toBeNull();
    expect(hh.paperless.docs.get(6)?.title).toBe('Invoice 2024-77');
  });

  it('asks for nothing when switched off', async () => {
    const { hh, process, digital } = await harness({});
    hh.paperless.addDocument({ id: 7, content: LETTER });
    hh.llm.reply(analysisJson({ title: 'Invoice' }));
    await process();
    expect(hh.llm.chatRequests()).toHaveLength(1);
    expect(await digital(7)).toBeNull();
  });
});
