import type { ValidationResult } from "./types";

export async function postValidate(file: File): Promise<ValidationResult> {
  const body = new FormData();
  body.append("file", file);

  const res = await fetch("/api/validate", {
    method: "POST",
    body,
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const data = await res.json();
      if (data && typeof data.detail === "string") detail = data.detail;
    } catch {
      // not JSON, keep default detail
    }
    throw new Error(detail);
  }
  return (await res.json()) as ValidationResult;
}
