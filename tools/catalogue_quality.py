"""Offline data-quality checks for ARTS KE catalogue exports.

Input is a JSON array of public catalogue records. This tool deliberately does
not connect to production or accept credentials; run it on an exported,
redacted QA fixture before publishing catalogue data.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

REQUIRED = {"id", "title", "artist_name", "status"}
PUBLIC_STATUS = "APPROVED"


def validate_catalogue(records: Any) -> list[str]:
    errors: list[str] = []
    if not isinstance(records, list):
        return ["Catalogue must be a JSON array."]
    seen: set[str] = set()
    for index, record in enumerate(records):
        prefix = f"record[{index}]"
        if not isinstance(record, dict):
            errors.append(f"{prefix}: must be an object.")
            continue
        missing = sorted(REQUIRED - record.keys())
        if missing:
            errors.append(f"{prefix}: missing required fields: {', '.join(missing)}.")
            continue
        artwork_id = str(record["id"]).strip()
        if not artwork_id:
            errors.append(f"{prefix}: id cannot be empty.")
        elif artwork_id in seen:
            errors.append(f"{prefix}: duplicate artwork id {artwork_id!r}.")
        seen.add(artwork_id)
        for field in ("title", "artist_name"):
            value = record[field]
            if not isinstance(value, str) or not value.strip():
                errors.append(f"{prefix}: {field} must be a non-empty string.")
        status = record["status"]
        if status != PUBLIC_STATUS:
            errors.append(f"{prefix}: non-approved artwork must not enter the public catalogue.")
        price = record.get("asking_price_minor")
        if price is not None and (not isinstance(price, int) or isinstance(price, bool) or price < 0):
            errors.append(f"{prefix}: asking_price_minor must be a non-negative integer or null.")
        image_url = record.get("image_url")
        if image_url is not None and (
            not isinstance(image_url, str) or not image_url.startswith("https://")
        ):
            errors.append(f"{prefix}: image_url must be HTTPS or null.")
    return errors


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python tools/catalogue_quality.py <catalogue.json>", file=sys.stderr)
        return 2
    path = Path(sys.argv[1])
    try:
        records = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"Cannot read catalogue JSON: {exc}", file=sys.stderr)
        return 2
    errors = validate_catalogue(records)
    if errors:
        print("\n".join(errors), file=sys.stderr)
        return 1
    print(f"Catalogue quality check passed ({len(records)} records).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
