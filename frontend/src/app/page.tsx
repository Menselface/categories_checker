"use client";

import { useCallback, useMemo, useState } from "react";
import Uploader from "@/components/Uploader";
import Stats from "@/components/Stats";
import Tree from "@/components/Tree";
import Detached from "@/components/Detached";
import DuplicatesPanel from "@/components/DuplicatesPanel";
import FixPrompt from "@/components/FixPrompt";
import { postValidate } from "@/lib/api";
import { isExpanded } from "@/lib/expansion";
import { computeVisible } from "@/lib/filter";
import { buildIssueIndex } from "@/lib/issues";
import { NONE_MARKER, type ValidationResult } from "@/lib/types";
import styles from "./page.module.css";

export default function Home() {
  const [result, setResult] = useState<ValidationResult | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [expansion, setExpansion] = useState<Map<string, boolean>>(new Map());

  const onFile = useCallback(async (file: File) => {
    setLoading(true);
    setError(null);
    try {
      const r = await postValidate(file);
      setResult(r);
      setFileName(file.name);
      setFilter("");
      setExpansion(new Map());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const reset = useCallback(() => {
    setResult(null);
    setFileName("");
    setError(null);
    setFilter("");
    setExpansion(new Map());
  }, []);

  const issueIndex = useMemo(
    () => (result ? buildIssueIndex(result) : new Map()),
    [result],
  );
  const visible = useMemo(
    () => (result ? computeVisible(result, filter) : null),
    [result, filter],
  );

  // Reachable set = every cat_id rendered by the main Tree (canonical
  // marker → recursive descent). Used by Detached to know what's left.
  const reachable = useMemo(() => {
    if (!result) return new Set<string>();
    const seen = new Set<string>();
    const queue: string[] = [];
    for (const m of result.site_markers) {
      for (const cid of result.children_map[m] ?? []) queue.push(cid);
    }
    while (queue.length) {
      const cid = queue.shift()!;
      if (seen.has(cid)) continue;
      seen.add(cid);
      for (const k of result.children_map[cid] ?? []) queue.push(k);
    }
    return seen;
  }, [result]);

  const onToggle = useCallback(
    (cid: string) => {
      if (!result) return;
      setExpansion((prev) => {
        const next = new Map(prev);
        // Resolve the currently-displayed state (default rules + any
        // explicit override) so the click flips what the user actually
        // sees, not a stale assumption.
        const current = isExpanded(cid, result, prev, visible);
        next.set(cid, !current);
        return next;
      });
    },
    [result, visible],
  );

  const setAll = useCallback(
    (expanded: boolean) => {
      if (!result) return;
      const next = new Map<string, boolean>();
      for (const cid of Object.keys(result.nodes)) {
        if ((result.children_map[cid] ?? []).length > 0) {
          next.set(cid, expanded);
        }
      }
      setExpansion(next);
    },
    [result],
  );

  const expandOnlyBroken = useCallback(() => {
    if (!result) return;
    const next = new Map<string, boolean>();
    for (const cid of Object.keys(result.nodes)) {
      if ((result.children_map[cid] ?? []).length > 0) {
        next.set(cid, false);
      }
    }
    // Walk ancestors of every broken node, expand them.
    const parentOf = new Map<string, string>();
    for (const [parent, kids] of Object.entries(result.children_map)) {
      if (parent === NONE_MARKER) continue;
      if (!(parent in result.nodes)) continue;
      for (const cid of kids) parentOf.set(cid, parent);
    }
    for (const cid of Object.keys(result.issues_by_node)) {
      next.set(cid, true);
      let p = parentOf.get(cid);
      while (p) {
        next.set(p, true);
        p = parentOf.get(p);
      }
    }
    setExpansion(next);
  }, [result]);

  if (!result) {
    return (
      <div className={styles.empty}>
        <div className={styles.emptyInner}>
          <h1 className={styles.title}>Taxonomy validator</h1>
          <p className={styles.sub}>
            Upload a scraped category JSON dump to see the tree, broken
            nodes, and duplicate URLs / category_company_ids.
          </p>
          <Uploader onFile={onFile} loading={loading} error={error} />
        </div>
      </div>
    );
  }

  const detachedCount = Object.keys(result.nodes).length - reachable.size;

  return (
    <>
      <Stats
        result={result}
        fileName={fileName}
        filter={filter}
        onFilter={setFilter}
        onExpandAll={() => setAll(true)}
        onCollapseAll={() => setAll(false)}
        onExpandBroken={expandOnlyBroken}
        onReset={reset}
      />
      <main className={styles.main}>
        <section className={styles.section}>
          <h2>Tree</h2>
          <Tree
            result={result}
            issueIndex={issueIndex}
            expansion={expansion}
            onToggle={onToggle}
            visible={visible}
          />
        </section>
        {detachedCount > 0 && (
          <section className={styles.section}>
            <h2>Detached / unreachable</h2>
            <p className={styles.detachedHint}>
              Nodes that can&apos;t reach a site root via id_uppercat — usually
              because of orphans or cycles. Shown grouped by their (broken)
              parent.
            </p>
            <Detached
              result={result}
              reachable={reachable}
              issueIndex={issueIndex}
              expansion={expansion}
              onToggle={onToggle}
              visible={visible}
            />
          </section>
        )}
        <div className={styles.section}>
          <DuplicatesPanel result={result} />
        </div>
        <section className={styles.section}>
          <h2>Fix-it prompt</h2>
          <FixPrompt result={result} fileName={fileName} />
        </section>
      </main>
    </>
  );
}
