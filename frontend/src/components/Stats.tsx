"use client";

import { NONE_MARKER, type ValidationResult } from "@/lib/types";
import styles from "./Stats.module.css";

type Props = {
  result: ValidationResult;
  fileName: string;
  filter: string;
  onFilter: (q: string) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
  onExpandBroken: () => void;
  onReset: () => void;
};

export default function Stats({
  result,
  fileName,
  filter,
  onFilter,
  onExpandAll,
  onCollapseAll,
  onExpandBroken,
  onReset,
}: Props) {
  const totalNodes = Object.keys(result.nodes).length;
  const brokenCount = Object.keys(result.issues_by_node).length;
  const markerLabels = result.site_markers
    .map((m) => (m === NONE_MARKER ? "(none)" : m))
    .sort();

  return (
    <header className={styles.header}>
      <h1 className={styles.title}>Taxonomy validation — {fileName}</h1>
      <div className={styles.row}>
        <b>{totalNodes}</b> nodes ·{" "}
        <span className={brokenCount ? styles.bad : ""}>
          <b>{brokenCount}</b> broken
        </span>{" "}
        · duplicates: <b>{Object.keys(result.cat_id_duplicates).length}</b> ·
        orphans: <b>{result.orphans.length}</b> · pagelist+children:{" "}
        <b>{result.pagelist_with_children.length}</b> · cycles:{" "}
        <b>{result.cycles.length}</b> · URL duplicates:{" "}
        <b>{Object.keys(result.url_duplicates).length}</b> · ccid duplicates:{" "}
        <b>{Object.keys(result.ccid_duplicates).length}</b>
        {markerLabels.length > 0 && (
          <span className={styles.markers}>
            · root marker(s): <b>{markerLabels.join(", ")}</b>
          </span>
        )}
      </div>
      <div className={styles.controls}>
        <button onClick={onExpandAll}>Expand all</button>
        <button onClick={onCollapseAll}>Collapse all</button>
        <button onClick={onExpandBroken}>Expand only broken</button>
        <input
          type="text"
          value={filter}
          onChange={(e) => onFilter(e.target.value)}
          placeholder="Filter by cat_id or label…"
        />
        <span className={styles.spacer} />
        <button onClick={onReset}>Upload another</button>
      </div>
    </header>
  );
}
