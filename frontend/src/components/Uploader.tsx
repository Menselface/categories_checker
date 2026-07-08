"use client";

import { useRef, useState, type DragEvent, type ChangeEvent } from "react";
import styles from "./Uploader.module.css";

type Props = {
  onFile: (file: File) => void | Promise<void>;
  loading: boolean;
  error: string | null;
};

export default function Uploader({ onFile, loading, error }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) void onFile(f);
  };

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) void onFile(f);
    // reset so the same file can be re-uploaded
    e.target.value = "";
  };

  return (
    <>
      <div
        className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
      >
        <p className={styles.title}>Drop a JSON dump here</p>
        <p className={styles.hint}>or click to browse</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="application/json,.json"
        onChange={onChange}
        className={styles.hidden}
      />
      {loading && <div className={styles.loading}>Validating…</div>}
      {error && <div className={styles.error}>{error}</div>}
    </>
  );
}
