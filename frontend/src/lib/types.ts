import type { components } from "@/types/api.gen";

export type ValidationResult = components["schemas"]["ValidationResult"];
export type CategoryRecord = components["schemas"]["CategoryRecord"];

// Mirror of NONE_MARKER in backend/app/models.py.
export const NONE_MARKER = "__ROOT__";

export type IssueType =
  | "duplicate_cat_id"
  | "orphan"
  | "pagelist_with_children"
  | "cycle"
  | "duplicate_ccid"
  | "duplicate_url";

export const ISSUE_LABEL: Record<IssueType, string> = {
  duplicate_cat_id: "dup-cat-id",
  orphan: "orphan",
  pagelist_with_children: "pagelist+children",
  cycle: "cycle",
  duplicate_ccid: "dup-ccid",
  duplicate_url: "dup-url",
};
