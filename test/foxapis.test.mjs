import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFoxAPIsTools, FoxAPIsError } from '../src/index.js';

const DEMO_KEY = 'fxp_live_DEMO00000000000000000000000';

function fakeFetch(answers, calls) {
  return async (url, init) => {
    calls.push({ url, init });
    const a = answers.shift();
    return { status: a.status ?? 200, text: async () => (typeof a.body === 'string' ? a.body : JSON.stringify(a.body ?? {})) };
  };
}
const ctx = {};

test('seven tools with the ids a directory expects', () => {
  const tools = createFoxAPIsTools({ apiKey: DEMO_KEY, fetch: async () => ({}) });
  const ids = Object.values(tools).map((t) => t.id).sort();
  assert.deepEqual(ids, [
    'foxapis_company_snapshot', 'foxapis_enrich_person', 'foxapis_executive_changes', 'foxapis_federal_contract_awards',
    'foxapis_find_work_email', 'foxapis_form_d_raises', 'foxapis_layoffs',
  ]);
  for (const t of Object.values(tools)) assert.ok(t.description.length > 20);
});

test('POST tool sends the bearer key and drops empty fields', async () => {
  const calls = [];
  const tools = createFoxAPIsTools({ apiKey: DEMO_KEY, fetch: fakeFetch([{ body: { email: null } }], calls) });
  const out = await tools.foxapisFindWorkEmail.execute({ website: 'example.com' }, ctx);
  assert.equal(calls[0].url, 'https://api.foxapis.com/v1/find_email');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer ' + DEMO_KEY);
  assert.deepEqual(JSON.parse(calls[0].init.body), { website: 'example.com' });
  assert.deepEqual(out, { result: { email: null } });
});

test('GET tool sends query parameters and no body', async () => {
  const calls = [];
  const tools = createFoxAPIsTools({ apiKey: DEMO_KEY, fetch: fakeFetch([{ body: { rows: [] } }], calls) });
  await tools.foxapisLayoffs.execute({ company: 'Example', state: 'CA', limit: 3 }, ctx);
  assert.equal(calls[0].url, 'https://api.foxapis.com/v1/layoffs/list?company=Example&state=CA&limit=3');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.body, undefined);
});

test('company snapshot waits for the background job', async () => {
  const calls = [];
  const answers = [
    { status: 202, body: { job_id: 'j1' } },
    { body: { status: 'running' } },
    { body: { status: 'done', result: { name: 'Example' } } },
  ];
  const tools = createFoxAPIsTools({ apiKey: DEMO_KEY, fetch: fakeFetch(answers, calls), sleep: async () => {} });
  const out = await tools.foxapisCompanySnapshot.execute({ angle: 'supplier_contract', name: 'Example' }, ctx);
  assert.deepEqual(calls.map((c) => c.url), [
    'https://api.foxapis.com/v1/get_company_snapshot',
    'https://api.foxapis.com/v1/jobs/j1',
    'https://api.foxapis.com/v1/jobs/j1',
  ]);
  assert.equal(out.result.status, 'done');
});

test('an HTTP error becomes a FoxAPIsError that names the status', async () => {
  const tools = createFoxAPIsTools({ apiKey: DEMO_KEY, fetch: fakeFetch([{ status: 401, body: '{"detail":"bad key"}' }], []) });
  await assert.rejects(() => tools.foxapisEnrichPerson.execute({ name: 'Jane Example' }, ctx), (e) => e instanceof FoxAPIsError && /401/.test(e.message));
});

test('no key gives a plain message', async () => {
  const saved = process.env.FOXAPIS_API_KEY;
  delete process.env.FOXAPIS_API_KEY;
  try {
    const tools = createFoxAPIsTools({ fetch: async () => ({}) });
    await assert.rejects(() => tools.foxapisLayoffs.execute({ company: 'Example', limit: 1 }, ctx), /FOXAPIS_API_KEY/);
  } finally {
    if (saved !== undefined) process.env.FOXAPIS_API_KEY = saved;
  }
});

test('the key never appears in a tool definition', () => {
  const tools = createFoxAPIsTools({ apiKey: DEMO_KEY, fetch: async () => ({}) });
  for (const t of Object.values(tools)) assert.ok(!JSON.stringify({ id: t.id, d: t.description }).includes(DEMO_KEY));
});
