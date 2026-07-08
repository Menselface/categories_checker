"use client";

import { useMemo } from "react";
import type { ValidationResult } from "@/lib/types";
import type { IssueIndex } from "@/lib/issues";
import TreeNode from "./TreeNode";
import styles from "./Tree.module.css";

type Props = {
  result: ValidationResult;
  reachable: Set<string>;
  issueIndex: IssueIndex;
  expansion: Map<string, boolean>;
  onToggle: (cid: string) => void;
  visible: Set<string> | null;
};

/**
 * Renders nodes that can't reach a canonical site marker — orphan-rooted
 * subtrees and cycle members. Mirrors the CLI's "Detached / unreachable"
 * section: cycle members render as their own roots (with parent shown)
 * to make the loop visible without infinite recursion.
 */
export default function Detached({
  result,
  reachable,
  issueIndex,
  expansion,
  onToggle,
  visible,
}: Props) {
  const { detRoots, detChildren } = useMemo(() => {
    const detached = Object.keys(result.nodes).filter(
      (cid) => !reachable.has(cid),
    );
    const detachedSet = new Set(detached);
    const inCycle = new Set(result.in_cycle);

    const childrenByParent: Record<string, string[]> = {};
    const roots: string[] = [];

    for (const cid of detached) {
      const parent = result.nodes[cid].id_uppercat;
      if (inCycle.has(cid) || !parent || !detachedSet.has(parent)) {
        roots.push(cid);
      } else {
        if (!childrenByParent[parent]) childrenByParent[parent] = [];
        childrenByParent[parent].push(cid);
      }
    }
    for (const k of Object.keys(childrenByParent)) {
      childrenByParent[k].sort();
    }
    roots.sort();
    return { detRoots: roots, detChildren: childrenByParent };
  }, [result, reachable]);

  if (detRoots.length === 0) return null;

  return (
    <ul className={styles.tree}>
      {detRoots.map((cid) => (
        <TreeNode
          key={cid}
          cid={cid}
          result={result}
          childrenMap={detChildren}
          issueIndex={issueIndex}
          expansion={expansion}
          onToggle={onToggle}
          visible={visible}
          showParent
        />
      ))}
    </ul>
  );
}
