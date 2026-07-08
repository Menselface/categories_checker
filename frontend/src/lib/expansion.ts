import type { ValidationResult } from "./types";

/**
 * Resolve whether a node should appear expanded right now.
 *
 * Used by both `TreeNode` (for display) and `page.tsx`'s `onToggle`
 * (so the first toggle click flips the actually-visible state, not a
 * stale assumed-collapsed state).
 *
 * Rules, in order:
 *   1. explicit entry in the expansion map wins
 *   2. when a filter is active, force expansion so matches are reachable
 *   3. broken nodes default to expanded so issues are visible
 *   4. everything else defaults to collapsed
 */
export function isExpanded(
  cid: string,
  result: ValidationResult,
  expansion: Map<string, boolean>,
  visible: Set<string> | null,
): boolean {
  const explicit = expansion.get(cid);
  if (explicit !== undefined) return explicit;
  if (visible !== null) return true;
  return cid in result.issues_by_node;
}
