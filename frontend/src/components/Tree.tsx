"use client";

import { useMemo } from "react";
import { NONE_MARKER, type ValidationResult } from "@/lib/types";
import type { IssueIndex } from "@/lib/issues";
import TreeNode from "./TreeNode";
import styles from "./Tree.module.css";

type Props = {
  result: ValidationResult;
  issueIndex: IssueIndex;
  expansion: Map<string, boolean>;
  onToggle: (cid: string) => void;
  visible: Set<string> | null;
};

export default function Tree({
  result,
  issueIndex,
  expansion,
  onToggle,
  visible,
}: Props) {
  // Iterate canonical site markers; NONE_MARKER (rendered as "(none)")
  // last, matching the CLI ordering.
  const markers = useMemo(
    () =>
      [...result.site_markers].sort((a, b) => {
        const an = a === NONE_MARKER;
        const bn = b === NONE_MARKER;
        if (an && !bn) return 1;
        if (!an && bn) return -1;
        return a.localeCompare(b);
      }),
    [result.site_markers],
  );

  if (result.roots.length === 0) {
    return <p className={styles.empty}>No root nodes found.</p>;
  }

  return (
    <ul className={styles.tree}>
      {markers.flatMap((marker) =>
        (result.children_map[marker] ?? []).map((cid) => (
          <TreeNode
            key={cid}
            cid={cid}
            result={result}
            childrenMap={result.children_map}
            issueIndex={issueIndex}
            expansion={expansion}
            onToggle={onToggle}
            visible={visible}
          />
        )),
      )}
    </ul>
  );
}
