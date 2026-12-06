# foxapis-mastra

Seven [Mastra](https://mastra.ai) tools over [FoxAPIs](https://foxapis.com/docs?ref=gh-mastra): sourced records about companies and people. Every answer comes back as JSON with its record links.

| Tool id | What it returns |
| --- | --- |
| `foxapis_enrich_person` | Identity and contact fields for a named person |
| `foxapis_find_work_email` | The best work email at a company website, with its verification status |
| `foxapis_company_snapshot` | A short company snapshot written for one decision (runs in the background; the tool waits) |
| `foxapis_form_d_raises` | Recent private-placement raises filed on Form D |
| `foxapis_layoffs` | US layoff notices |
| `foxapis_executive_changes` | Executive appointments and departures from company filings |
| `foxapis_federal_contract_awards` | US federal contract awards |

Credits are spent from the account of your key; what each call costs is listed at https://foxapis.com/pricing?ref=gh-mastra . A call that finds nothing is not charged. A key with free starting credits: https://foxapis.com/trial?ref=gh-mastra

## Install

```bash
npm install foxapis-mastra @mastra/core zod
```

## Use

Set `FOXAPIS_API_KEY` on the server (or pass `apiKey`). Then give the tools to an agent:

```ts
import { Agent } from '@mastra/core/agent';
import { createFoxAPIsTools } from 'foxapis-mastra';

const { foxapisLayoffs, foxapisExecutiveChanges } = createFoxAPIsTools();

export const researchAgent = new Agent({
  id: 'research-agent',
  name: 'Research agent',
  instructions: 'Answer from the records the tools return and quote their links. Say so when nothing is found.',
  model: yourModel,
  tools: { foxapisLayoffs, foxapisExecutiveChanges },
});
```

`createFoxAPIsTools()` returns all seven tools; pick the ones you want. Options: `apiKey`, `baseUrl`, `timeoutMs`, `pollMs` (how long the snapshot waits for its job).

Keep the key in a server-side secret. Never put it in browser code or a URL.

## Not for

Do not use these records to decide on credit, employment, housing or insurance eligibility.

## Develop

```bash
npm install
npm test
```

The tests replace `fetch` and need no key. The REST reference is https://foxapis.com/openapi.json .

## License

MIT

---

Part of the Fox family, made by one developer: [FoxAPIs](https://foxapis.com), [FoxPlug](https://foxplug.com), [GetFoxChat](https://getfoxchat.com) and [MentionFox](https://mentionfox.com). Every product is listed at https://github.com/OsakaSaul/OsakaSaul .
