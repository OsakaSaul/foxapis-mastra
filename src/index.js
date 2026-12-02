// foxapis-mastra: Mastra tools for FoxAPIs (https://foxapis.com/docs): sourced company, person,
// funding, layoff and executive-change records. MIT.
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

export const DEFAULT_BASE_URL = 'https://api.foxapis.com';
const VERSION = '0.1.0';
const PENDING = new Set(['queued', 'running', 'pending', 'processing']);

export class FoxAPIsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'FoxAPIsError';
  }
}

const ANGLES = [
  'supplier_contract', 'job_offer', 'acquirer', 'acquihire', 'lender_landlord',
  'selling_to', 'investor_partner', 'reseller', 'compete', 'franchise',
];

/**
 * Build the seven FoxAPIs tools.
 * @param {{ apiKey?: string, baseUrl?: string, timeoutMs?: number, pollMs?: number, fetch?: typeof fetch, sleep?: (ms:number)=>Promise<void> }} [options]
 *   apiKey defaults to process.env.FOXAPIS_API_KEY. Keep it on the server.
 * @returns an object to pass as an Agent's `tools`.
 */
export function createFoxAPIsTools(options = {}) {
  const baseUrl = (options.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? 60000;
  const pollMs = options.pollMs ?? 90000;
  const doFetch = options.fetch || globalThis.fetch;
  const sleep = options.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));

  async function request(method, path, { body, query } = {}) {
    const key = options.apiKey || process.env.FOXAPIS_API_KEY;
    if (!key) throw new FoxAPIsError('Set FOXAPIS_API_KEY or pass apiKey. Free starting credits: https://foxapis.com/trial');
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    const url = baseUrl + path + (qs.toString() ? '?' + qs.toString() : '');
    const clean = body ? Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined && v !== null)) : undefined;
    const res = await doFetch(url, {
      method,
      headers: {
        Authorization: 'Bearer ' + key,
        'User-Agent': 'foxapis-mastra/' + VERSION,
        ...(clean ? { 'Content-Type': 'application/json' } : {}),
      },
      body: clean ? JSON.stringify(clean) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    if (res.status >= 400) throw new FoxAPIsError(`FoxAPIs ${res.status}: ${text.slice(0, 200)}`);
    let data = null;
    if (text) {
      try { data = JSON.parse(text); } catch { data = { raw: text }; }
    }
    if (res.status === 202 && data && data.job_id) return waitForJob(String(data.job_id));
    return data;
  }

  async function waitForJob(jobId) {
    const deadline = Date.now() + pollMs;
    let last = null;
    while (Date.now() < deadline) {
      last = await request('GET', '/v1/jobs/' + encodeURIComponent(jobId));
      if (!(last && PENDING.has(last.status))) return last;
      await sleep(3000);
    }
    return last;
  }

  const result = z.object({ result: z.any().describe('The JSON answer of FoxAPIs, with its record links.') });
  const wrap = async (p) => ({ result: await p });

  const foxapisEnrichPerson = createTool({
    id: 'foxapis_enrich_person',
    description: 'Resolve a named person to sourced identity and contact fields. Use when you need who a person is and how to reach them. Do not use it for credit, employment or housing decisions.',
    inputSchema: z.object({
      name: z.string().describe('Full name of the person.'),
      company: z.string().optional().describe('Their company, if known.'),
      title: z.string().optional().describe('Their job title, if known.'),
      linkedin_url: z.string().optional().describe('LinkedIn profile address, if known.'),
      domain: z.string().optional().describe('Company web domain, if known.'),
    }),
    outputSchema: result,
    execute: (i) => wrap(request('POST', '/v1/enrich_person', { body: { ...i, mode: 'light' } })),
  });

  const foxapisFindWorkEmail = createTool({
    id: 'foxapis_find_work_email',
    description: 'Find the best work email for a person at a company website, with its verification status. Charged only when an email is found.',
    inputSchema: z.object({
      website: z.string().describe('Company website or domain, for example example.com.'),
      name: z.string().optional().describe('The full name of the person, when known.'),
    }),
    outputSchema: result,
    execute: (i) => wrap(request('POST', '/v1/find_email', { body: i })),
  });

  const foxapisCompanySnapshot = createTool({
    id: 'foxapis_company_snapshot',
    description: 'Short sourced snapshot of one company, written for one decision. It runs in the background and this tool waits for the result. Free when the company cannot be found.',
    inputSchema: z.object({
      angle: z.enum(ANGLES).describe('The decision the snapshot is for.'),
      name: z.string().optional().describe('Company name.'),
      domain: z.string().optional().describe('Company web domain.'),
    }),
    outputSchema: result,
    execute: (i) => wrap(request('POST', '/v1/get_company_snapshot', { body: i })),
  });

  const foxapisFormDRaises = createTool({
    id: 'foxapis_form_d_raises',
    description: 'List recent private-placement raises filed on Form D, newest first, each with its record link. Each returned record is charged, so keep limit small.',
    inputSchema: z.object({
      state: z.string().optional().describe('Two-letter US state code.'),
      industry: z.string().optional().describe('Industry group text.'),
      amount_min: z.number().int().optional().describe('Smallest offering amount in US dollars.'),
      date_from: z.string().optional().describe('Filed on or after this date (YYYY-MM-DD).'),
      date_to: z.string().optional().describe('Filed on or before this date (YYYY-MM-DD).'),
      limit: z.number().int().min(1).max(100).default(10).describe('Most records to return.'),
    }),
    outputSchema: result,
    execute: (i) => wrap(request('GET', '/v1/raises/form-d/list', { query: i })),
  });

  const foxapisLayoffs = createTool({
    id: 'foxapis_layoffs',
    description: 'List US layoff notices with company, place, headcount and the notice link. Each returned record is charged, so keep limit small.',
    inputSchema: z.object({
      company: z.string().optional().describe('Company name words.'),
      state: z.string().optional().describe('Two-letter US state code.'),
      date_from: z.string().optional().describe('Notices on or after this date (YYYY-MM-DD).'),
      date_to: z.string().optional().describe('Notices on or before this date (YYYY-MM-DD).'),
      min_employees: z.number().int().optional().describe('Smallest number of affected employees.'),
      limit: z.number().int().min(1).max(100).default(10).describe('Most records to return.'),
    }),
    outputSchema: result,
    execute: (i) => wrap(request('GET', '/v1/layoffs/list', { query: i })),
  });

  const foxapisExecutiveChanges = createTool({
    id: 'foxapis_executive_changes',
    description: 'Executive appointments and departures reported in company filings, newest first, with the filing link. Each returned filing is charged, so keep page_size small.',
    inputSchema: z.object({
      company: z.string().optional().describe('Words from the company name.'),
      person: z.string().optional().describe('First and last name of the person.'),
      cik: z.number().int().optional().describe('The company registry number (CIK).'),
      filed_from: z.string().optional().describe('Filed on or after this date (YYYY-MM-DD).'),
      filed_to: z.string().optional().describe('Filed on or before this date (YYYY-MM-DD).'),
      page_size: z.number().int().min(1).max(50).default(10).describe('Most filings to return.'),
    }),
    outputSchema: result,
    execute: (i) => wrap(request('POST', '/v1/executive_changes', { body: i })),
  });

  const foxapisFederalContractAwards = createTool({
    id: 'foxapis_federal_contract_awards',
    description: 'US federal contract awards with recipient, agency, amount, dates and the official record link. Give exactly one of company, recipient_uei or award_id.',
    inputSchema: z.object({
      company: z.string().optional().describe('Words from the company name.'),
      recipient_uei: z.string().optional().describe('The 12-character Unique Entity ID of the recipient.'),
      award_id: z.string().optional().describe('One award id.'),
      page_size: z.number().int().min(1).max(50).default(10).describe('Most records to return.'),
    }),
    outputSchema: result,
    execute: (i) => wrap(request('POST', '/v1/contracts/award', { body: i })),
  });

  return {
    foxapisEnrichPerson,
    foxapisFindWorkEmail,
    foxapisCompanySnapshot,
    foxapisFormDRaises,
    foxapisLayoffs,
    foxapisExecutiveChanges,
    foxapisFederalContractAwards,
  };
}
