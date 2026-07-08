"""FastAPI app exposing the taxonomy validator over HTTP.

Run from the repo root:
    .venv/bin/uvicorn backend.app.main:app --reload

Endpoints:
    GET  /api/health   — liveness probe
    POST /api/validate — multipart upload of a JSON dump, returns
                         ValidationResult JSON

Configuration (env vars):
    MAX_UPLOAD_MB       upload size cap, default 10
    ALLOWED_ORIGINS     CSV of CORS origins, default http://localhost:3000
"""

from __future__ import annotations

import json
import os

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError

from .models import RECORDS_ADAPTER, ValidationResult
from .validator import validate


MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "10"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if o.strip()
]

# Soft content-type allowlist. Browsers sometimes send octet-stream for
# .json files, so we accept that too. Real protection is the size cap.
_ACCEPTED_CONTENT_TYPES = {
    "application/json",
    "text/plain",
    "application/octet-stream",
    "",  # missing/empty header
}


app = FastAPI(
    title="Taxonomy validator",
    version="0.1.0",
    description=(
        "Validates scraped category JSON dumps. POST a flat JSON array "
        "of records to /api/validate; get back the same ValidationResult "
        "the CLI uses to render its HTML report."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    allow_credentials=False,
)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/validate", response_model=ValidationResult)
async def validate_upload(file: UploadFile = File(...)) -> ValidationResult:
    ctype = (file.content_type or "").lower().split(";")[0].strip()
    if ctype not in _ACCEPTED_CONTENT_TYPES:
        raise HTTPException(
            status_code=415,
            detail=(
                f"Unsupported content-type {ctype!r}. Expected JSON "
                "(application/json, text/plain, or application/octet-stream)."
            ),
        )

    body = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(body) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds {MAX_UPLOAD_MB} MB limit.",
        )
    if not body:
        raise HTTPException(status_code=400, detail="Empty file.")

    try:
        data = json.loads(body)
    except json.JSONDecodeError as e:
        raise HTTPException(
            status_code=400, detail=f"Invalid JSON: {e}"
        ) from e
    if not isinstance(data, list):
        raise HTTPException(
            status_code=400,
            detail=(
                "Expected a JSON array at top level, got "
                f"{type(data).__name__}."
            ),
        )

    try:
        records = RECORDS_ADAPTER.validate_python(data)
    except ValidationError as e:
        raise HTTPException(
            status_code=422,
            detail=f"Record validation failed: {e.errors(include_url=False)}",
        ) from e

    return validate(records)
