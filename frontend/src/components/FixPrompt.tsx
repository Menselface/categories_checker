"use client";

import { useMemo, useState } from "react";
import type { ValidationResult } from "@/lib/types";
import { buildFixPrompt } from "@/lib/fixPrompt";
import styles from "./FixPrompt.module.css";

type Props = {
  result: ValidationResult;
  fileName: string;
};

export default function FixPrompt({ result, fileName }: Props) {
  const broken = Object.keys(result.issues_by_node).length;
  const prompt = useMemo(() => buildFixPrompt(result, fileName), [result, fileName]);
  const [copied, setCopied] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  if (broken === 0) {
    return (
      <div className={styles.wrap}>
        <div className={styles.row}>
          <b>No issues detected.</b>
          <span className={styles.hint}>Nothing to fix in this dump.</span>
        </div>
      </div>
    );
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = prompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className={styles.wrap}>
      <div className={styles.row}>
        <button onClick={copy}>Copy fix-it TODO to clipboard</button>
        {copied && <span className={styles.copied}>Copied!</span>}
        <button
          type="button"
          className={styles.toggle}
          onClick={() => setShowPreview((v) => !v)}
        >
          {showPreview ? "Hide preview" : "Show preview"}
        </button>
      </div>
      <p className={styles.hint}>
        Paste this prompt into a new chat together with the spider source file
        and (this) JSON dump. It bundles the taxonomy rules, code-style rules,
        anti-hallucination rules, and the concrete list of {broken} broken
        node(s) detected here.
      </p>
      {showPreview && <pre className={styles.preview}>{prompt}</pre>}
    </div>
  );
}
