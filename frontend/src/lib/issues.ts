import { type IssueType, type ValidationResult } from "./types";

export type IssueIndex = Map<string, Set<IssueType>>;

export function buildIssueIndex(result: ValidationResult): IssueIndex {
  const idx: IssueIndex = new Map();
  const add = (cid: string, t: IssueType) => {
    let s = idx.get(cid);
    if (!s) {
      s = new Set();
      idx.set(cid, s);
    }
    s.add(t);
  };

  for (const cid of Object.keys(result.cat_id_duplicates)) {
    add(cid, "duplicate_cat_id");
  }
  for (const cid of result.orphans) add(cid, "orphan");
  for (const cid of result.pagelist_with_children) {
    add(cid, "pagelist_with_children");
  }
  for (const cid of result.in_cycle) add(cid, "cycle");
  for (const cids of Object.values(result.ccid_duplicates)) {
    for (const cid of cids) add(cid, "duplicate_ccid");
  }
  for (const cids of Object.values(result.url_duplicates)) {
    for (const cid of cids) add(cid, "duplicate_url");
  }
  return idx;
}
