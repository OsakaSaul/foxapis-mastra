import type { Tool } from '@mastra/core/tools';

export const DEFAULT_BASE_URL: string;
export class FoxAPIsError extends Error {}
export interface FoxAPIsOptions {
  /** Defaults to process.env.FOXAPIS_API_KEY. Keep it on the server. */
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  /** How long the company snapshot waits for its background job. */
  pollMs?: number;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}
export interface FoxAPIsTools {
  foxapisEnrichPerson: Tool<any, any>;
  foxapisFindWorkEmail: Tool<any, any>;
  foxapisCompanySnapshot: Tool<any, any>;
  foxapisFormDRaises: Tool<any, any>;
  foxapisLayoffs: Tool<any, any>;
  foxapisExecutiveChanges: Tool<any, any>;
  foxapisFederalContractAwards: Tool<any, any>;
}
export function createFoxAPIsTools(options?: FoxAPIsOptions): FoxAPIsTools;
