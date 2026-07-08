"""Validation logic.

Reads a flat JSON array of category records and returns a typed
`ValidationResult` describing structural issues. Hierarchy is built
EXCLUSIVELY from `id_uppercat`; slashes inside `cat_id` are part of an
opaque name, not a path.

Checks:
  - duplicate cat_id
  - duplicate category_company_id (across distinct cat_ids)
  - orphans (id_uppercat references non-existent cat_id and not a root marker)
  - is_pagelist=true nodes that have children
  - cycles via id_uppercat
  - URL duplicates across distinct cat_ids (exact match, no normalization)
"""

from __future__ import annotations

import json
from collections import defaultdict
from typing import Any

from .models import (
    NONE_MARKER,
    RECORDS_ADAPTER,
    CategoryRecord,
    ValidationResult,
)


def load_records(path: str) -> list[CategoryRecord]:
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, list):
        raise ValueError(
            f"Expected a JSON array at top level, got {type(data).__name__}"
        )
    return RECORDS_ADAPTER.validate_python(data)


def _is_domainish(s: Any) -> bool:
    return isinstance(s, str) and ("." in s) and ("/" not in s)


def _marker_key(m: str | None) -> str:
    return NONE_MARKER if m is None else m


def validate(records: list[CategoryRecord]) -> ValidationResult:
    # First pass: count cat_id and category_company_id occurrences across
    # the whole dump (not just first-seen); keep first record per cat_id.
    seen: dict[str, CategoryRecord] = {}
    count_by_cat: dict[str, int] = defaultdict(int)
    ccid_to_cats: dict[str, list[str]] = defaultdict(list)
    for rec in records:
        cid = rec.cat_id
        if cid is None:
            continue
        count_by_cat[cid] += 1
        if cid not in seen:
            seen[cid] = rec
        if rec.category_company_id is not None:
            ccid_to_cats[rec.category_company_id].append(cid)

    cat_id_duplicates = {cid: c for cid, c in count_by_cat.items() if c > 1}
    ccid_duplicates: dict[str, list[str]] = {
        ccid: sorted(set(cats))
        for ccid, cats in ccid_to_cats.items()
        if len(set(cats)) > 1
    }

    # Children map keyed by parent. Parent is either a cat_id or a site
    # marker; we normalize None → NONE_MARKER so the model is JSON-clean.
    raw_children: dict[str | None, list[str]] = defaultdict(list)
    for cid, rec in seen.items():
        raw_children[rec.id_uppercat].append(cid)

    all_cat_ids = set(seen.keys())
    parents_used = {rec.id_uppercat for rec in seen.values()}
    raw_markers: set[str | None] = {p for p in parents_used if p not in all_cat_ids}

    # Canonical-marker resolution. See CLAUDE.md for the full rationale:
    #   - None is always canonical (no-parent / root convention).
    #   - If any domain-ish marker exists, ONLY domain markers + None are
    #     canonical (H&M typo case).
    #   - Otherwise ALL markers are canonical (atmoshpera flat-forest).
    orphans_set: set[str] = set()
    if raw_markers:
        domain_markers = {m for m in raw_markers if _is_domainish(m)}
        if domain_markers:
            canonical: set[str | None] = (
                domain_markers | {m for m in raw_markers if m is None}
            )
        else:
            canonical = set(raw_markers)
        for marker in raw_markers:
            if marker in canonical:
                continue
            for cid in raw_children.get(marker, []):
                orphans_set.add(cid)
        raw_markers = canonical

    # Roots: direct children of canonical markers.
    roots = sorted(
        cid for cid, rec in seen.items() if rec.id_uppercat in raw_markers
    )

    # Pagelist with children
    pagelist_with_children_set: set[str] = {
        cid
        for cid, rec in seen.items()
        if rec.is_pagelist and raw_children.get(cid)
    }

    # Cycle detection: walk up id_uppercat from each node with a path-set.
    cycles: list[list[str]] = []
    in_cycle_set: set[str] = set()
    cycle_signatures: set[frozenset[str]] = set()

    for start in seen:
        path: list[str] = []
        path_set: set[str] = set()
        node: str | None = start
        while True:
            if node in path_set:
                idx = path.index(node)
                cyc = path[idx:]
                sig = frozenset(cyc)
                if sig not in cycle_signatures:
                    cycle_signatures.add(sig)
                    cycles.append(cyc)
                in_cycle_set.update(cyc)
                break
            if node not in seen:
                break
            path.append(node)
            path_set.add(node)
            node = seen[node].id_uppercat

    # URL duplicates (exact match)
    url_to_cats: dict[str, list[str]] = defaultdict(list)
    for cid, rec in seen.items():
        if rec.url:
            url_to_cats[rec.url].append(cid)
    url_duplicates = {
        u: sorted(c) for u, c in url_to_cats.items() if len(c) > 1
    }

    # Per-node human-readable issues
    issues_by_node: dict[str, list[str]] = defaultdict(list)
    for cid, n in cat_id_duplicates.items():
        if cid in seen:
            issues_by_node[cid].append(
                f"Duplicate cat_id: appears {n} times in dump"
            )
    for cid in orphans_set:
        parent = seen[cid].id_uppercat
        issues_by_node[cid].append(
            f"Orphan: id_uppercat={parent!r} is not a known cat_id"
        )
    for cid in pagelist_with_children_set:
        n_children = len(raw_children.get(cid, []))
        issues_by_node[cid].append(
            f"Pagelist with children: is_pagelist=true but {n_children} "
            f"node(s) reference it as parent"
        )
    for cyc in cycles:
        msg = "Cycle: " + " → ".join(cyc + [cyc[0]])
        for cid in cyc:
            issues_by_node[cid].append(msg)
    for ccid, cats in ccid_duplicates.items():
        for cid in cats:
            others = [c for c in cats if c != cid]
            issues_by_node[cid].append(
                f"Duplicate category_company_id={ccid!r}: also used by "
                f"{', '.join(others)}"
            )
    for url, cids in url_duplicates.items():
        for cid in cids:
            others = [c for c in cids if c != cid]
            issues_by_node[cid].append(
                f"URL duplicate: same url as {', '.join(others)}"
            )

    # Normalize children_map keys (None → NONE_MARKER) and stable-sort.
    children_map: dict[str, list[str]] = {}
    for parent, kids in raw_children.items():
        children_map[_marker_key(parent)] = sorted(kids)

    site_markers_out = sorted(
        _marker_key(m) for m in raw_markers
    )

    return ValidationResult(
        nodes=seen,
        cat_id_duplicates=cat_id_duplicates,
        ccid_duplicates=ccid_duplicates,
        url_duplicates=url_duplicates,
        orphans=sorted(orphans_set),
        pagelist_with_children=sorted(pagelist_with_children_set),
        cycles=cycles,
        in_cycle=sorted(in_cycle_set),
        roots=roots,
        site_markers=site_markers_out,
        children_map=children_map,
        issues_by_node=dict(issues_by_node),
    )
