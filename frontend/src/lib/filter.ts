import { NONE_MARKER, type ValidationResult } from "./types";

/**
 * Compute the set of cat_ids visible under the current filter.
 *
 * Rules (mirror the original CLI's JS filter):
 *   - empty query → null (caller treats this as "show everything")
 *   - direct match if cat_id or label includes the query (case-insensitive)
 *   - all ancestors of a match are visible (so the match is reachable in
 *     the tree)
 *   - all descendants of a matched branch are visible (so the user can
 *     see what's under the matched node)
 */
export function computeVisible(
  result: ValidationResult,
  rawQuery: string,
): Set<string> | null {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return null;

  // Reverse map: child → parent (excluding marker parents).
  const parentOf = new Map<string, string>();
  for (const [parent, kids] of Object.entries(result.children_map)) {
    if (parent === NONE_MARKER) continue;
    if (!(parent in result.nodes)) continue; // marker, not a node
    for (const cid of kids) parentOf.set(cid, parent);
  }

  const matches = new Set<string>();
  for (const [cid, rec] of Object.entries(result.nodes)) {
    const lbl = (rec.label ?? "").toLowerCase();
    if (cid.toLowerCase().includes(q) || lbl.includes(q)) {
      matches.add(cid);
    }
  }

  const visible = new Set<string>(matches);
  for (const cid of matches) {
    let p = parentOf.get(cid);
    while (p && !visible.has(p)) {
      visible.add(p);
      p = parentOf.get(p);
    }
    // Descendants: BFS from cid through children_map
    const queue = [cid];
    while (queue.length) {
      const node = queue.shift()!;
      const kids = result.children_map[node] ?? [];
      for (const k of kids) {
        if (!visible.has(k)) {
          visible.add(k);
          queue.push(k);
        }
      }
    }
  }
  return visible;
}
