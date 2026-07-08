"""CLI entry point for the taxonomy validator.

Run as a module from the repo root:
    .venv/bin/python3 -m backend.cli [input.json] [output.html]

The root-level `category_checker.py` is a thin shim that calls into here
so existing muscle memory (`python3 category_checker.py …`) still works.
"""

from __future__ import annotations

import json
import sys

from .app.renderer import render_report
from .app.validator import load_records, validate


DEFAULT_INPUT = "hm_before_delete.json"
DEFAULT_OUTPUT = "taxonomy_report123.html"


def main(argv: list[str]) -> int:
    input_path = argv[1] if len(argv) > 1 else DEFAULT_INPUT
    output_path = argv[2] if len(argv) > 2 else DEFAULT_OUTPUT

    try:
        records = load_records(input_path)
    except FileNotFoundError:
        print(f"error: input file not found: {input_path}", file=sys.stderr)
        return 2
    except (OSError, json.JSONDecodeError, ValueError) as e:
        print(f"error: failed to read {input_path}: {e}", file=sys.stderr)
        return 2

    result = validate(records)
    html_out = render_report(result, input_path)

    with open(output_path, "w", encoding="utf-8") as f:
        f.write(html_out)

    n = len(result.nodes)
    print(f"Read {len(records)} records → {n} unique nodes")
    print(f"  duplicates:            {len(result.cat_id_duplicates)}")
    print(f"  orphans:               {len(result.orphans)}")
    print(f"  pagelist with kids:    {len(result.pagelist_with_children)}")
    print(f"  cycles:                {len(result.cycles)}")
    print(f"  URL duplicates:        {len(result.url_duplicates)}")
    print(f"  ccid duplicates:       {len(result.ccid_duplicates)}")
    print(f"  total broken nodes:    {len(result.issues_by_node)}")
    print(f"Report written to: {output_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
