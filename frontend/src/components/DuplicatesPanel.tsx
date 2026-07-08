"use client";

import type { ValidationResult } from "@/lib/types";
import styles from "./DuplicatesPanel.module.css";

type Props = {
  result: ValidationResult;
};

export default function DuplicatesPanel({ result }: Props) {
  return (
    <>
      <Section
        title="URL duplicates"
        entries={Object.entries(result.url_duplicates).sort(([a], [b]) =>
          a.localeCompare(b),
        )}
        result={result}
        renderKey={(url) => (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.key}
          >
            {url}
          </a>
        )}
      />
      <Section
        title="category_company_id duplicates"
        entries={Object.entries(result.ccid_duplicates).sort(([a], [b]) =>
          a.localeCompare(b),
        )}
        result={result}
        renderKey={(ccid) => <div className={styles.key}>{ccid}</div>}
      />
    </>
  );
}

type SectionProps = {
  title: string;
  entries: [string, string[]][];
  result: ValidationResult;
  renderKey: (key: string) => React.ReactNode;
};

function Section({ title, entries, result, renderKey }: SectionProps) {
  return (
    <section>
      <h2>{title}</h2>
      {entries.length === 0 ? (
        <p className={styles.empty}>None.</p>
      ) : (
        entries.map(([key, cids]) => (
          <div key={key} className={styles.group}>
            {renderKey(key)}
            <ul className={styles.list}>
              {cids.map((cid) => (
                <li key={cid}>
                  {cid}{" "}
                  <span className={styles.label}>
                    — {result.nodes[cid]?.label ?? ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}
