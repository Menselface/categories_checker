"""Pydantic models for the taxonomy validator.

`CategoryRecord` is the input shape (one row from a scraped JSON dump).
`ValidationResult` is the output shape — JSON-serializable, suitable for
both the CLI renderer and an HTTP API response.

`None` parents (kiabi/larsson convention "I am a root") are normalized to
`NONE_MARKER` in `site_markers` and as keys in `children_map`. The
renderer maps it back to `(none)` in the UI.
"""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, TypeAdapter


NONE_MARKER = "__ROOT__"


class CategoryRecord(BaseModel):
    """One row from a scraped taxonomy dump.

    Only the fields the validator reads are typed; everything else is
    preserved (`extra="allow"`) so callers keep access to the original
    record (gpc_brick, nb_prd, qa_*, etc.).
    """

    model_config = ConfigDict(extra="allow", coerce_numbers_to_str=True)

    cat_id: str | None = None
    id_uppercat: str | None = None
    label: str | None = None
    url: str | None = None
    is_pagelist: bool | None = None
    category_company_id: str | None = None


RECORDS_ADAPTER = TypeAdapter(list[CategoryRecord])


class ValidationResult(BaseModel):
    """Typed, JSON-serializable output of `validate()`.

    All collections that were sets in the working state are sorted lists
    here, so the model round-trips through JSON without custom encoders.
    `None` site markers and `children_map` parents are replaced with
    `NONE_MARKER`.
    """

    model_config = ConfigDict(extra="forbid")

    nodes: dict[str, CategoryRecord]
    cat_id_duplicates: dict[str, int]
    ccid_duplicates: dict[str, list[str]]
    url_duplicates: dict[str, list[str]]
    orphans: list[str]
    pagelist_with_children: list[str]
    cycles: list[list[str]]
    in_cycle: list[str]
    roots: list[str]
    site_markers: list[str]
    children_map: dict[str, list[str]]
    issues_by_node: dict[str, list[str]]
