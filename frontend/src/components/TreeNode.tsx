"use client";

import { isExpanded } from "@/lib/expansion";
import type { IssueIndex } from "@/lib/issues";
import { ISSUE_LABEL, type ValidationResult } from "@/lib/types";
import styles from "./Tree.module.css";

type Props = {
  cid: string;
  result: ValidationResult;
  childrenMap: Record<string, string[]>;
  issueIndex: IssueIndex;
  expansion: Map<string, boolean>;
  onToggle: (cid: string) => void;
  visible: Set<string> | null;
  showParent?: boolean;
};

export default function TreeNode({
  cid,
  result,
  childrenMap,
  issueIndex,
  expansion,
  onToggle,
  visible,
  showParent = false,
}: Props) {
  if (visible && !visible.has(cid)) return null;

  const rec = result.nodes[cid];
  if (!rec) return null;

  const kids = childrenMap[cid] ?? [];
  const broken = cid in result.issues_by_node;
  const hasChildren = kids.length > 0;
  const expanded = hasChildren && isExpanded(cid, result, expansion, visible);
  const issueTypes = issueIndex.get(cid);

  return (
    <li className={`${styles.node} ${broken ? styles.broken : ""}`}>
      <div className={styles.row}>
        <span
          className={hasChildren ? styles.toggle : styles.toggleEmpty}
          onClick={hasChildren ? () => onToggle(cid) : undefined}
        >
          {hasChildren ? (expanded ? "▾" : "▸") : "•"}
        </span>
        <span className={styles.label}>
          {rec.label || <em>(no label)</em>}
        </span>
        <span className={styles.catId}>{cid}</span>
        {showParent && (
          <span className={styles.parent}>parent={rec.id_uppercat ?? ""}</span>
        )}
        {rec.is_pagelist && (
          <span className={styles.flagPagelist}>pagelist</span>
        )}
        {issueTypes &&
          [...issueTypes].sort().map((t) => (
            <span key={t} className={styles.badge}>
              {ISSUE_LABEL[t]}
            </span>
          ))}
        {broken && <span className={styles.flagBroken}>BROKEN</span>}
        {rec.url && (
          <a
            className={styles.url}
            href={rec.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            ↗
          </a>
        )}
      </div>

      {broken && (
        <div className={styles.issues}>
          <ul>
            {result.issues_by_node[cid].map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {hasChildren && expanded && (
        <ul>
          {kids.map((child) => (
            <TreeNode
              key={child}
              cid={child}
              result={result}
              childrenMap={childrenMap}
              issueIndex={issueIndex}
              expansion={expansion}
              onToggle={onToggle}
              visible={visible}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
