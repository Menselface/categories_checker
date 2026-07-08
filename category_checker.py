#!/usr/bin/env python3
"""Backwards-compat shim. Real code lives in `backend/`."""
import sys
from backend.cli import main

if __name__ == "__main__":
    sys.exit(main(sys.argv))
