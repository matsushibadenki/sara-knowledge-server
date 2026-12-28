"""Shared source and approval checks for G2 review, model runs and scoring."""
import argparse
from datetime import date
from functools import lru_cache
import gzip
import hashlib
import json
import re
import string
import sys
from pathlib import Path
from urllib.parse import quote, urldefrag

FORMAL_SCHEMA = "sara.g2-independent-approved/1"
LANGUAGES = ("en", "ja", "zh-CN")
LIFECYCLE = {"correction", "withdrawal", "conflict", "temporal", "access"}
ROOT = Path(__file__).resolve().parents[1]
EVIDENCE_STAGES = ("ranked", "edition_evidence", "model_input", "citations")
UNRESERVED = frozenset(string.ascii_letters + string.digits + "-._~")
PERCENT_ESCAPE = re.compile(r"%([0-9a-fA-F]{2})")
PYTHON_REFERENCE_ORIGIN = "https://docs.python.org/"
PYTHON_REFERENCE_LOCALES = ("", "ja/", "zh-cn/")
PYTHON_REFERENCE_PATH = re.compile(r"(?:(?:ja|zh-cn)/)?([0-9]+\.[0-9]+/library/[a-zA-Z0-9_.-]+\.html)")


@lru_cache(maxsize=4096)
def source_url_identity(url):
    # A browser can display a Unicode path while storing the same URL as UTF-8
    # escapes. Keep reserved escapes such as %2F distinct from delimiters.
    encoded = quote(urldefrag(url).url, safe=":/?[]@!$&'()*+,;=%")

    def canonical_escape(match):
        digits = match[1]
        char = chr(int(digits, 16))
        return char if char in UNRESERVED else "%" + digits.upper()

    return PERCENT_ESCAPE.sub(canonical_escape, encoded)


def source_identities(source):
    identities = set()
    if source.get("url"):
        identities.add(("url", source_url_identity(source["url"])))
    if source.get("sha256"):
        identities.add(("sha256", source["sha256"].lower()))
    return identities


def expand_development_sources(identities):
    """Exclude translations of the same versioned Python reference page."""
    expanded = set(identities)
    for kind, value in tuple(expanded):
        if kind != "url" or not value.startswith(PYTHON_REFERENCE_ORIGIN):
            continue
        match = PYTHON_REFERENCE_PATH.fullmatch(value[len(PYTHON_REFERENCE_ORIGIN):])
        if match:
            expanded.update(("url", PYTHON_REFERENCE_ORIGIN + locale + match[1])
                            for locale in PYTHON_REFERENCE_LOCALES)
    return expanded


def case_source_keys(case, sources):
    refs = [case["source_family"]]
    for field in ("expected_sources", "forbidden_sources"):
        refs.extend(ref.get("key") for ref in case.get(field, []))
    return {key for key in refs if key in sources}


def review_fingerprint(case, sources):
    """Preserve the CSV digest format, including all referenced held-out sources."""
    content = {key: value for key, value in case.items() if key != "human_review"}
    payload = [content, sources.get(case["source_family"])]
    if case["split"] == "held-out":
        payload.append({key: sources[key] for key in sorted(case_source_keys(case, sources))})
    return hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def case_source_identities(case, sources):
    identities = set()
    for key in case_source_keys(case, sources):
        identities.update(source_identities(sources[key]))
    for field in ("expected_sources", "forbidden_sources"):
        for ref in case.get(field, []):
            identities.update(source_identities(ref))
    return identities


def diagnostic_sources(additional_runs=()):
    """Include archived diagnostics, development fixtures and supplied local runs."""
    archives = {path.resolve() for path in (ROOT / "docs").glob("g2-*.jsonl*")
                if path.name.endswith((".jsonl", ".jsonl.gz"))}
    required = {path.resolve() for path in additional_runs}
    identities = set()
    for path in sorted((ROOT / "apps/api/tests/support").glob("*-development-sources.json")):
        manifest = json.loads(path.read_text(encoding="utf-8"))
        sources = manifest.get("sources")
        if (manifest.get("schema") != "sara.development-sources/1" or not isinstance(sources, list)
                or not sources or any(not isinstance(source, dict) or not isinstance(source.get("url"), str)
                                      or not source["url"].startswith("https://") for source in sources)):
            raise ValueError(f"Invalid development source manifest: {path}")
        for source in sources:
            identities.update(source_identities(source))
    for path in sorted(archives | required):
        diagnostic = found = False
        opener = gzip.open if path.suffix == ".gz" else open
        with opener(path, "rt", encoding="utf-8") as stream:
            for line in stream:
                if not line.strip():
                    continue
                row = json.loads(line)
                row = row.get("record", row)
                # Holdout comparisons identify a question packet. Other runners
                # pin a corpus and explicitly declare their development use.
                if "packet_sha256" in row or ("corpus_sha256" in row and row.get("diagnostic") is True):
                    diagnostic = row.get("diagnostic") is True
                    found |= diagnostic
                    if diagnostic:
                        for url in row.get("corpus_source_urls", []):
                            identities.update(source_identities({"url": url}))
                    continue
                if diagnostic:
                    # Older manifests omitted the full inventory. Retain every
                    # recorded source even if it was only a ranking candidate.
                    for arm in ("sara", "rag"):
                        for stage in EVIDENCE_STAGES:
                            for ref in row.get(arm, {}).get(stage, []):
                                identities.update(source_identities(ref))
        if path in required and not found:
            raise ValueError(f"No diagnostic manifest in {path}")
    return identities


def validate_frozen_sources(packet, additional_runs=()):
    inventory = packet.get("development_source_inventory")
    if not isinstance(inventory, list) or not inventory:
        raise ValueError("Approved held-out packet requires a development source inventory")
    excluded = diagnostic_sources(additional_runs)
    for item in inventory:
        if (not isinstance(item, list) or len(item) != 2 or item[0] not in ("url", "sha256")
                or not isinstance(item[1], str) or not item[1]):
            raise ValueError("Invalid development source identity")
        excluded.update(source_identities({item[0]: item[1]}))
    excluded = expand_development_sources(excluded)
    sources = packet.get("sources", {})
    for case in packet["cases"]:
        if not source_identities(sources.get(case.get("source_family"), {})):
            raise ValueError(f"Missing source identity for approved case: {case['id']}")
        if case_source_identities(case, sources) & excluded:
            raise ValueError(f"Approved case overlaps a development source: {case['id']}")


def validate_frozen_packet(packet, additional_runs=()):
    cases = packet["cases"]
    if packet.get("schema") != FORMAL_SCHEMA or not cases:
        raise ValueError("Expected an approved held-out packet")
    validate_frozen_sources(packet, additional_runs)
    seen = set()
    for case in cases:
        key = case["id"]
        if key in seen or case["split"] != "held-out" or case["language"] not in LANGUAGES:
            raise ValueError(f"Duplicate or invalid held-out case: {key}")
        seen.add(key)
        review = case.get("human_review")
        if not isinstance(review, dict) or review.get("decision") != "approve":
            raise ValueError(f"Expected an approved held-out case: {key}")
        if review.get("fingerprint") != review_fingerprint(case, packet["sources"]):
            raise ValueError(f"Review fingerprint mismatch: {key}")
        for field in ("reviewer", "rationale", "reviewed_on"):
            if not isinstance(review.get(field), str) or not review[field].strip():
                raise ValueError(f"Missing {field} in review: {key}")
        if date.fromisoformat(review["reviewed_on"]) > date.today():
            raise ValueError(f"Review date is in the future: {key}")
        seconds = review.get("active_seconds")
        if type(seconds) is not int or seconds < 1:
            raise ValueError(f"Invalid active review time: {key}")
    for language in LANGUAGES:
        group = [case for case in cases if case["language"] == language]
        if len(group) < 100 or not LIFECYCLE <= {case["scenario"] for case in group}:
            raise ValueError(f"Insufficient approved cases or lifecycle coverage for {language}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("packet", type=Path)
    parser.add_argument("--formal", action="store_true", help="Also check human approvals and coverage")
    parser.add_argument("--development-run", action="append", default=[], type=Path)
    args = parser.parse_args()
    payload = sys.stdin.read() if args.packet == Path("-") else args.packet.read_text(encoding="utf-8")
    validate = validate_frozen_packet if args.formal else validate_frozen_sources
    validate(json.loads(payload), args.development_run)
