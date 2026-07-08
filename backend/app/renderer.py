"""HTML report rendering.

Produces a self-contained HTML page (CSS + JS inlined) from a
`ValidationResult`. Used by the CLI; the FastAPI backend (Phase 2.2)
will return the JSON directly and let the Next.js frontend render
its own tree.
"""

from __future__ import annotations

import html
from collections import defaultdict
from typing import Any

from .models import NONE_MARKER, CategoryRecord, ValidationResult


CSS = """
:root {
  --bg: #fafaf9;
  --fg: #1c1917;
  --muted: #78716c;
  --line: #e7e5e4;
  --card: #ffffff;
  --bad: #b91c1c;
  --bad-bg: #fef2f2;
  --bad-border: #fecaca;
  --accent: #0f766e;
  --link: #1d4ed8;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font: 14px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
  color: var(--fg);
  background: var(--bg);
}
header {
  position: sticky; top: 0; z-index: 10;
  background: var(--card);
  border-bottom: 1px solid var(--line);
  padding: 14px 20px;
}
h1 { margin: 0 0 6px; font-size: 18px; font-weight: 600; }
.stats { color: var(--muted); font-size: 13px; }
.stats b { color: var(--fg); }
.stats .bad { color: var(--bad); font-weight: 600; }
.controls {
  margin-top: 10px;
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
}
.controls button {
  font: inherit;
  background: var(--card);
  border: 1px solid var(--line);
  padding: 6px 12px;
  border-radius: 6px;
  cursor: pointer;
}
.controls button:hover { border-color: var(--muted); }
.controls input[type=text] {
  font: inherit;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  min-width: 240px;
}
main { padding: 16px 20px 60px; max-width: 1200px; }
section { margin-top: 24px; }
section > h2 {
  font-size: 15px;
  font-weight: 600;
  margin: 0 0 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--line);
}
ul.tree, ul.tree ul {
  list-style: none;
  padding-left: 18px;
  margin: 0;
}
ul.tree { padding-left: 0; }
li.node { margin: 2px 0; }
li.node > .row {
  display: flex; align-items: baseline; gap: 6px;
  padding: 2px 4px;
  border-radius: 4px;
}
li.node.broken > .row { background: var(--bad-bg); }
.toggle {
  display: inline-block;
  width: 14px;
  text-align: center;
  cursor: pointer;
  user-select: none;
  color: var(--muted);
  font-family: ui-monospace, monospace;
}
.toggle.empty { visibility: hidden; }
.label { font-weight: 500; }
.cat-id {
  font-family: ui-monospace, "SF Mono", Menlo, monospace;
  font-size: 12px;
  color: var(--muted);
}
.flag-pagelist {
  font-size: 11px;
  background: #f1f5f9;
  color: #334155;
  padding: 1px 6px;
  border-radius: 3px;
}
.flag-broken {
  font-size: 11px;
  background: var(--bad);
  color: white;
  padding: 1px 6px;
  border-radius: 3px;
  font-weight: 600;
  letter-spacing: 0.3px;
}
.url {
  color: var(--link);
  text-decoration: none;
  font-size: 12px;
}
.url:hover { text-decoration: underline; }
.issues {
  margin: 4px 0 6px 32px;
  padding: 6px 10px;
  background: var(--bad-bg);
  border: 1px solid var(--bad-border);
  border-radius: 4px;
  font-size: 12px;
  color: var(--bad);
}
.issues ul { margin: 0; padding-left: 18px; }
li.collapsed > ul { display: none; }
li.hidden { display: none; }
.url-dup-group {
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 6px;
  padding: 10px 14px;
  margin-bottom: 10px;
}
.url-dup-group .u {
  font-family: ui-monospace, monospace;
  font-size: 12px;
  word-break: break-all;
  margin-bottom: 6px;
}
.url-dup-group ul { margin: 0; padding-left: 20px; }
.url-dup-group li { font-family: ui-monospace, monospace; font-size: 12px; }
.empty-msg { color: var(--muted); font-style: italic; }
"""

JS = r"""
(function () {
  const tree = document.getElementById('tree');
  const search = document.getElementById('search');

  function setAll(collapsed) {
    tree.querySelectorAll('li.node.has-children').forEach(li => {
      li.classList.toggle('collapsed', collapsed);
    });
  }

  document.getElementById('expand-all').onclick = () => setAll(false);
  document.getElementById('collapse-all').onclick = () => setAll(true);

  document.getElementById('expand-broken').onclick = () => {
    // Collapse everything, then expand ancestors of every broken node.
    setAll(true);
    tree.querySelectorAll('li.node.broken').forEach(li => {
      let p = li.parentElement;
      while (p && p !== tree) {
        if (p.tagName === 'LI') p.classList.remove('collapsed');
        p = p.parentElement;
      }
      li.classList.remove('collapsed');
    });
  };

  // Per-row toggles
  tree.addEventListener('click', e => {
    const t = e.target;
    if (t.classList && t.classList.contains('toggle') && !t.classList.contains('empty')) {
      const li = t.closest('li.node');
      if (li) li.classList.toggle('collapsed');
    }
  });

  // Filter
  function applyFilter() {
    const q = search.value.trim().toLowerCase();
    const allNodes = tree.querySelectorAll('li.node');
    if (!q) {
      allNodes.forEach(li => li.classList.remove('hidden'));
      return;
    }
    // First pass: mark direct matches
    const matchSet = new Set();
    allNodes.forEach(li => {
      const cid = (li.dataset.catid || '').toLowerCase();
      const lbl = (li.dataset.label || '').toLowerCase();
      if (cid.includes(q) || lbl.includes(q)) matchSet.add(li);
    });
    // Expand match set with all ancestors (so the match is visible in tree)
    const visible = new Set();
    matchSet.forEach(li => {
      visible.add(li);
      let p = li.parentElement;
      while (p && p !== tree) {
        if (p.tagName === 'LI') visible.add(p);
        p = p.parentElement;
      }
      // Also keep descendants visible so user sees what's under a matched branch
      li.querySelectorAll('li.node').forEach(d => visible.add(d));
    });
    allNodes.forEach(li => {
      li.classList.toggle('hidden', !visible.has(li));
    });
    // Auto-expand to reveal matches
    visible.forEach(li => li.classList && li.classList.remove('collapsed'));
  }
  search.addEventListener('input', applyFilter);
})();
"""


def esc(s: Any) -> str:
    if s is None:
        return ""
    return html.escape(str(s), quote=True)


def _marker_label(m: str) -> str:
    return "(none)" if m == NONE_MARKER else m


def _marker_sort_key(m: str) -> tuple[bool, str]:
    # Match the original ordering: real markers first (alphabetical),
    # NONE_MARKER (rendered as "(none)") last.
    return (m == NONE_MARKER, m)


def render_report(result: ValidationResult, input_path: str) -> str:
    nodes = result.nodes
    children_map = result.children_map
    issues_by_node = result.issues_by_node
    roots = result.roots
    site_markers = result.site_markers
    url_duplicates = result.url_duplicates
    ccid_duplicates = result.ccid_duplicates

    total_nodes = len(nodes)
    broken_count = len(issues_by_node)
    n_dupes = len(result.cat_id_duplicates)
    n_orphans = len(result.orphans)
    n_pagelist_kids = len(result.pagelist_with_children)
    n_cycles = len(result.cycles)
    n_url_dups = len(url_duplicates)
    n_ccid_dups = len(ccid_duplicates)

    parts: list[str] = []
    parts.append("<!doctype html><html><head><meta charset=\"utf-8\">")
    parts.append("<title>Taxonomy validation report</title>")
    parts.append(f"<style>{CSS}</style></head><body>")

    # Header
    parts.append("<header>")
    parts.append(f"<h1>Taxonomy validation — {esc(input_path)}</h1>")
    parts.append('<div class="stats">')
    parts.append(f"<b>{total_nodes}</b> nodes · ")
    parts.append(
        f'<span class="{"bad" if broken_count else ""}">'
        f"<b>{broken_count}</b> broken</span> · "
    )
    parts.append(
        f"duplicates: <b>{n_dupes}</b> · "
        f"orphans: <b>{n_orphans}</b> · "
        f"pagelist+children: <b>{n_pagelist_kids}</b> · "
        f"cycles: <b>{n_cycles}</b> · "
        f"URL duplicates: <b>{n_url_dups}</b> · "
        f"ccid duplicates: <b>{n_ccid_dups}</b>"
    )
    if site_markers:
        marker_labels = sorted(_marker_label(m) for m in site_markers)
        parts.append(
            f' · root marker(s): <b>{esc(", ".join(marker_labels))}</b>'
        )
    parts.append("</div>")
    parts.append('<div class="controls">')
    parts.append('<button id="expand-all">Expand all</button>')
    parts.append('<button id="collapse-all">Collapse all</button>')
    parts.append('<button id="expand-broken">Expand only broken</button>')
    parts.append(
        '<input type="text" id="search" placeholder="Filter by cat_id or label…">'
    )
    parts.append("</div></header>")

    parts.append("<main>")

    # Tree (only nodes reachable from canonical site markers)
    parts.append('<section><h2>Tree</h2>')
    parts.append('<div id="tree">')
    rendered: set[str] = set()
    if not roots:
        parts.append('<p class="empty-msg">No root nodes found.</p>')
    else:
        out: list[str] = []
        out.append('<ul class="tree">')
        for marker in sorted(site_markers, key=_marker_sort_key):
            for cid in children_map.get(marker, []):
                _render_single(
                    cid, children_map, nodes, issues_by_node, out, rendered
                )
        out.append("</ul>")
        parts.append("".join(out))
    parts.append("</div></section>")

    # Detached: any node not reachable through canonical markers
    # (orphan-rooted subtrees and cycle members). Render them so users
    # still see the broken evidence in tree form.
    detached = [cid for cid in nodes if cid not in rendered]
    if detached:
        parts.append('<section><h2>Detached / unreachable</h2>')
        parts.append(
            '<p class="empty-msg" style="margin-bottom:8px">'
            "Nodes that can't reach a site root via id_uppercat — usually "
            "because of orphans or cycles. Shown grouped by their (broken) "
            "parent."
            "</p>"
        )
        parts.append('<div id="detached-tree">')
        detached_set = set(detached)
        in_cycle = set(result.in_cycle)
        # Build a children map limited to detached nodes, but break edges
        # that are inside cycles so we don't recurse infinitely.
        det_children: dict[str, list[str]] = defaultdict(list)
        det_roots: list[str] = []
        for cid in detached:
            parent = nodes[cid].id_uppercat
            if cid in in_cycle or parent not in detached_set:
                det_roots.append(cid)
            else:
                det_children[parent].append(cid)
        for k in det_children:
            det_children[k].sort()
        det_roots.sort()

        out2: list[str] = ['<ul class="tree">']
        for cid in det_roots:
            _render_single_with_map(
                cid, det_children, nodes, issues_by_node, out2, rendered,
                show_parent=True,
            )
        out2.append("</ul>")
        parts.append("".join(out2))
        parts.append("</div></section>")

    # URL duplicates section
    parts.append('<section><h2>URL duplicates</h2>')
    if not url_duplicates:
        parts.append('<p class="empty-msg">None.</p>')
    else:
        for url in sorted(url_duplicates):
            cids = url_duplicates[url]
            parts.append('<div class="url-dup-group">')
            parts.append(
                f'<div class="u"><a class="url" href="{esc(url)}" '
                f'target="_blank" rel="noopener">{esc(url)}</a></div>'
            )
            parts.append("<ul>")
            for cid in cids:
                node = nodes.get(cid)
                lbl = node.label if node else ""
                parts.append(
                    f"<li>{esc(cid)} <span style='color:#78716c'>— "
                    f"{esc(lbl)}</span></li>"
                )
            parts.append("</ul></div>")
    parts.append("</section>")

    # category_company_id duplicates section
    parts.append('<section><h2>category_company_id duplicates</h2>')
    if not ccid_duplicates:
        parts.append('<p class="empty-msg">None.</p>')
    else:
        for ccid in sorted(ccid_duplicates):
            cids = ccid_duplicates[ccid]
            parts.append('<div class="url-dup-group">')
            parts.append(f'<div class="u">{esc(ccid)}</div>')
            parts.append("<ul>")
            for cid in cids:
                node = nodes.get(cid)
                lbl = node.label if node else ""
                parts.append(
                    f"<li>{esc(cid)} <span style='color:#78716c'>— "
                    f"{esc(lbl)}</span></li>"
                )
            parts.append("</ul></div>")
    parts.append("</section>")

    parts.append("</main>")
    parts.append(f"<script>{JS}</script>")
    parts.append("</body></html>")
    return "".join(parts)


def _render_single(
    cid: str,
    children_map: dict[str, list[str]],
    nodes: dict[str, CategoryRecord],
    issues_by_node: dict[str, list[str]],
    out: list[str],
    rendered: set[str] | None = None,
) -> None:
    """Render one node and its subtree as <li>...</li>."""
    if rendered is not None:
        rendered.add(cid)
    rec = nodes[cid]
    has_children = bool(children_map.get(cid))
    broken = cid in issues_by_node
    classes = ["node"]
    if has_children:
        classes.append("has-children")
    if broken:
        classes.append("broken")
    if has_children and not broken:
        classes.append("collapsed")
    label = rec.label or ""
    url = rec.url or ""
    is_pagelist = rec.is_pagelist
    toggle_cls = "toggle" if has_children else "toggle empty"
    toggle_char = "▸" if has_children else "•"

    out.append(
        f'<li class="{" ".join(classes)}" '
        f'data-catid="{esc(cid)}" data-label="{esc(label)}">'
    )
    out.append('<div class="row">')
    out.append(f'<span class="{toggle_cls}">{toggle_char}</span>')
    out.append(f'<span class="label">{esc(label) or "<em>(no label)</em>"}</span>')
    out.append(f'<span class="cat-id">{esc(cid)}</span>')
    if is_pagelist:
        out.append('<span class="flag-pagelist">pagelist</span>')
    if broken:
        out.append('<span class="flag-broken">BROKEN</span>')
    if url:
        out.append(
            f'<a class="url" href="{esc(url)}" target="_blank" rel="noopener">↗</a>'
        )
    out.append("</div>")

    if broken:
        out.append('<div class="issues"><ul>')
        for msg in issues_by_node[cid]:
            out.append(f"<li>{esc(msg)}</li>")
        out.append("</ul></div>")

    if has_children:
        out.append("<ul>")
        for child in children_map[cid]:
            _render_single(
                child, children_map, nodes, issues_by_node, out, rendered
            )
        out.append("</ul>")
    out.append("</li>")


def _render_single_with_map(
    cid: str,
    det_children: dict[str, list[str]],
    nodes: dict[str, CategoryRecord],
    issues_by_node: dict[str, list[str]],
    out: list[str],
    rendered: set[str],
    show_parent: bool = False,
) -> None:
    """Like `_render_single` but uses a custom children map (for detached
    subtrees). Optionally shows the broken id_uppercat near the row."""
    rendered.add(cid)
    rec = nodes[cid]
    has_children = bool(det_children.get(cid))
    broken = cid in issues_by_node
    classes = ["node"]
    if has_children:
        classes.append("has-children")
    if broken:
        classes.append("broken")
    label = rec.label or ""
    url = rec.url or ""
    is_pagelist = rec.is_pagelist
    toggle_cls = "toggle" if has_children else "toggle empty"
    toggle_char = "▾" if has_children else "•"

    out.append(
        f'<li class="{" ".join(classes)}" '
        f'data-catid="{esc(cid)}" data-label="{esc(label)}">'
    )
    out.append('<div class="row">')
    out.append(f'<span class="{toggle_cls}">{toggle_char}</span>')
    out.append(f'<span class="label">{esc(label) or "<em>(no label)</em>"}</span>')
    out.append(f'<span class="cat-id">{esc(cid)}</span>')
    if show_parent:
        parent = rec.id_uppercat
        out.append(
            f'<span class="cat-id" style="color:#b91c1c">'
            f"parent={esc(parent)}</span>"
        )
    if is_pagelist:
        out.append('<span class="flag-pagelist">pagelist</span>')
    if broken:
        out.append('<span class="flag-broken">BROKEN</span>')
    if url:
        out.append(
            f'<a class="url" href="{esc(url)}" target="_blank" rel="noopener">↗</a>'
        )
    out.append("</div>")

    if broken:
        out.append('<div class="issues"><ul>')
        for msg in issues_by_node[cid]:
            out.append(f"<li>{esc(msg)}</li>")
        out.append("</ul></div>")

    if has_children:
        out.append("<ul>")
        for child in det_children[cid]:
            _render_single_with_map(
                child, det_children, nodes, issues_by_node, out, rendered,
                show_parent=False,
            )
        out.append("</ul>")
    out.append("</li>")
