import { NONE_MARKER, type ValidationResult } from "./types";

type IssueBlock = { title: string; lines: string[] };

const TAXONOMY_RULES = `## Taxonomy rules (do not break)

1. Hierarchy is built EXCLUSIVELY from \`id_uppercat\`. Slashes inside \`cat_id\` are part of the opaque name, NOT a path. Do not compare \`cat_id\` slug-paths to \`id_uppercat\` — scrapers legitimately skip intermediate levels (e.g. \`beauty/shop-by-product/makeup\` with \`id_uppercat="beauty"\` is correct when the middle node is not a real category).
2. Every record is one row with these required fields:
   - \`cat_id\` — unique string identifier for this category
   - \`id_uppercat\` — \`cat_id\` of the parent, OR a site-marker for root nodes (domain string like \`"www.ikea.fr/fr/"\`), OR \`null\` (no-parent root convention)
   - \`label\` — human-readable name
   - \`url\` — absolute URL to the category page
   - \`is_pagelist\` — boolean; \`true\` means this node is a leaf (must not have children)
   - \`category_company_id\` — unique-per-cat_id identifier (typically \`cat_id + company_id\`)
3. Invariants enforced by the validator (every violation is a bug in the spider):
   - \`cat_id\` is unique across the whole dump
   - \`category_company_id\` is unique across distinct \`cat_id\`s
   - Every \`id_uppercat\` either points to another \`cat_id\` in the same dump or is a canonical site-marker (domain-like string, or \`null\`)
   - No cycle via \`id_uppercat\` (A → B → A forbidden)
   - \`is_pagelist=true\` nodes must NOT be referenced as a parent by any other node
   - \`url\` is unique across distinct \`cat_id\`s (exact match, no normalization)
4. Site-marker rules:
   - \`null\` is always a canonical root marker
   - If any domain-ish marker exists (contains \`.\`, no \`/\`), only domain markers + \`null\` are canonical; other string markers indicate typos and their children become orphans
   - If no domain-ish marker exists, all distinct \`id_uppercat\` values that are not \`cat_id\`s are treated as canonical (flat-forest dumps)
   Pick ONE canonical site-marker convention per spider and stick to it.`;

const CODE_STYLE = `## Code style (mandatory)

- No methods starting with underscore. No \`_protected\` / \`_private\` helpers — everything is a regular method or function.
- No comments. The code must explain itself through naming. If a comment feels needed, rename or restructure instead.
- Readability over cleverness: short methods, descriptive names, no chained one-liners that hide intent.
- No dead code, no commented-out blocks, no \`TODO\` markers in committed code.
- Do not add error handling, fallbacks, or validation for cases that cannot happen in practice. Trust internal calls and framework guarantees; only validate at the spider's input boundary (the HTTP response).`;

const ANTI_HALLUCINATION = `## Anti-hallucination rules (read before writing any code)

- Do NOT invent CSS selectors, XPath, JSON keys, JMESPath expressions, regex patterns, field names, URLs, or HTML structure. If you have not seen the exact shape in a sample I provided, ASK.
- Do NOT assume the page is server-rendered HTML when it could be a JSON API, and vice versa. If unclear, ASK how to fetch the data.
- Do NOT guess the meaning of an existing field in the spider. If you do not understand what \`X\` represents, ASK.
- Do NOT assume the site's structure based on other spiders in the repo. Each site is different.
- Before changing parsing logic, you may ask me to paste any of:
  - \`response.text\` — raw HTML/JSON body
  - \`response.jmespath('@').getall()\` — full JSON tree as seen by the spider
  - \`response.css('selector').getall()\` / \`response.xpath('...').getall()\` — concrete element samples
  - The current spider source file
  - A second dump from a different run for comparison
- When uncertain between two approaches, present both with trade-offs and let me choose. Do not pick silently.
- If a fix would require schema/contract changes (new field, renamed field, changed type), surface that explicitly before writing code.
- Cite which specific records in the attached dump motivated each change.`;

function previewList(cids: string[], result: ValidationResult, limit = 20): string[] {
  const lines: string[] = [];
  for (const cid of cids.slice(0, limit)) {
    const rec = result.nodes[cid];
    const label = rec?.label ?? "";
    const parent = rec?.id_uppercat ?? "(none)";
    const url = rec?.url ?? "";
    lines.push(`  - \`${cid}\` (label: ${JSON.stringify(label)}, id_uppercat: ${JSON.stringify(parent)}, url: ${url})`);
  }
  if (cids.length > limit) {
    lines.push(`  - … and ${cids.length - limit} more`);
  }
  return lines;
}

function buildIssueBlocks(result: ValidationResult): IssueBlock[] {
  const blocks: IssueBlock[] = [];

  const dupCatIds = Object.entries(result.cat_id_duplicates);
  if (dupCatIds.length) {
    const lines = dupCatIds.slice(0, 20).map(
      ([cid, n]) => `  - \`${cid}\` — appears ${n} times`,
    );
    if (dupCatIds.length > 20) lines.push(`  - … and ${dupCatIds.length - 20} more`);
    blocks.push({
      title: `Duplicate cat_id (${dupCatIds.length})`,
      lines: [
        "Each cat_id must appear exactly once. Fix the parsing logic that produces the same cat_id for distinct categories (often: a wrong selector / fallback that collapses to the same slug, or the same record being yielded twice).",
        ...lines,
      ],
    });
  }

  if (result.orphans.length) {
    blocks.push({
      title: `Orphans (${result.orphans.length})`,
      lines: [
        "These nodes' `id_uppercat` points to a value that is neither a known `cat_id` nor a canonical site-marker. Either the parent record is missing from the dump (spider skips it), or the parent string is a typo / inconsistent marker that needs to be normalized to the canonical site-marker convention.",
        ...previewList(result.orphans, result),
      ],
    });
  }

  if (result.pagelist_with_children.length) {
    blocks.push({
      title: `Pagelist with children (${result.pagelist_with_children.length})`,
      lines: [
        "These nodes are marked `is_pagelist=true` (leaf) but other nodes reference them as a parent. Either `is_pagelist` is set incorrectly (the node IS an intermediate category, not a leaf) or the children should not be yielded under this parent.",
        ...previewList(result.pagelist_with_children, result),
      ],
    });
  }

  if (result.cycles.length) {
    const lines = result.cycles.slice(0, 10).map(
      (cyc) => `  - ${cyc.concat(cyc[0]).map((c) => `\`${c}\``).join(" → ")}`,
    );
    if (result.cycles.length > 10) lines.push(`  - … and ${result.cycles.length - 10} more`);
    blocks.push({
      title: `Cycles via id_uppercat (${result.cycles.length})`,
      lines: [
        "Two or more nodes reference each other as ancestors. The spider is assigning `id_uppercat` incorrectly — typically picking the wrong parent from the page context.",
        ...lines,
      ],
    });
  }

  const ccidDups = Object.entries(result.ccid_duplicates);
  if (ccidDups.length) {
    const lines = ccidDups.slice(0, 20).map(
      ([ccid, cids]) => `  - \`${ccid}\` shared by: ${cids.map((c) => `\`${c}\``).join(", ")}`,
    );
    if (ccidDups.length > 20) lines.push(`  - … and ${ccidDups.length - 20} more`);
    blocks.push({
      title: `Duplicate category_company_id (${ccidDups.length})`,
      lines: [
        "`category_company_id` must be unique across distinct `cat_id`s. The construction rule is probably wrong (e.g. truncating, or not including the cat_id part).",
        ...lines,
      ],
    });
  }

  const urlDups = Object.entries(result.url_duplicates);
  if (urlDups.length) {
    const lines = urlDups.slice(0, 20).map(
      ([url, cids]) => `  - ${url} → ${cids.map((c) => `\`${c}\``).join(", ")}`,
    );
    if (urlDups.length > 20) lines.push(`  - … and ${urlDups.length - 20} more`);
    blocks.push({
      title: `Duplicate URLs (${urlDups.length})`,
      lines: [
        "Distinct `cat_id`s point to the same exact URL. Either two categories genuinely share a page (then one should be dropped), or the URL is being computed from the wrong source.",
        ...lines,
      ],
    });
  }

  return blocks;
}

export function buildFixPrompt(result: ValidationResult, fileName: string): string {
  const totalNodes = Object.keys(result.nodes).length;
  const broken = Object.keys(result.issues_by_node).length;
  const markers = result.site_markers
    .map((m) => (m === NONE_MARKER ? "null (no-parent root)" : `"${m}"`))
    .join(", ");
  const blocks = buildIssueBlocks(result);

  const header = `# Fix the spider that produced \`${fileName}\`

I attached the JSON dump produced by a Scrapy spider that scrapes an e-commerce site's category taxonomy. The post-processing validator found ${broken} broken node(s) out of ${totalNodes}. The spider source file (the one that needs fixing) will be sent in a follow-up message — wait for it before proposing code.

Detected root marker(s) in this dump: ${markers || "(none)"}.`;

  const summary = `## Summary of detected problems

${blocks.length === 0 ? "(none — but the user asked you to read this anyway)" : blocks.map((b) => `### ${b.title}\n\n${b.lines.join("\n")}`).join("\n\n")}`;

  const workflow = `## Workflow

1. Read all rules below before asking anything.
2. Inspect the attached dump and confirm you understand which spider/site produced it.
3. Ask me to paste the spider source file.
4. If you cannot infer the fix from the spider source alone, ask for the specific evidence you need (\`response.text\`, \`response.jmespath('@').getall()\`, \`response.css(...).getall()\`, a second dump, etc.). One concrete request at a time.
5. Propose the fix, citing which records in the dump motivated each change. Do not write code until the evidence supports it.`;

  return [header, ANTI_HALLUCINATION, TAXONOMY_RULES, CODE_STYLE, summary, workflow].join("\n\n");
}
