"""Build an unreviewed PostgreSQL 17 option-alias packet from downloaded manuals."""
import collections
import hashlib
import json
from pathlib import Path
import re
import sys

PAGES = (
    "app-createuser", "app-pgbasebackup", "app-pgreceivewal", "app-pgrewind",
    "app-pgverifybackup", "app-psql", "app-reindexdb", "app-vacuumdb", "pgbench", "pgupgrade",
)
COMMON = {
    "--help", "--version", "--host", "--port", "--username", "--password",
    "--no-password", "--echo", "--quiet", "--verbose", "--dbname",
}
QUESTIONS = {
    "en": "In PostgreSQL 17, what short option does {command} document for {option}?",
    "ja": "PostgreSQL 17の{command}で、{option}に対応する短いオプションは何ですか？",
    "zh-CN": "在 PostgreSQL 17 的 {command} 中，{option} 对应的短选项是什么？",
}


def collect(directory):
    by_page = []
    sources = {}
    for page in PAGES:
        url = f"https://www.postgresql.org/docs/17/{page}.html"
        content = (directory / (page + ".html")).read_bytes()
        sources[page] = {"url": url, "sha256": hashlib.sha256(content).hexdigest(), "edition": "17"}
        options = collections.OrderedDict()
        for attrs, html in re.findall(r"<dt\b([^>]*)>(.*?)</dt>", content.decode(), re.S):
            long = re.findall(r'<code class="option">(--[a-z][\w-]+)(?:[=\s<])', html)
            short = re.findall(r'<code class="option">(-[A-Za-z0-9])(?:[\s<])', html)
            if len(set(long)) != 1 or len(set(short)) != 1 or long[0] in COMMON:
                continue
            anchor = re.search(r'\bid="([^"]+)"', attrs)
            option = (short[0], anchor[1] if anchor else None, hashlib.sha256(html.encode()).hexdigest())
            if long[0] in options and options[long[0]][0] != short[0]:
                raise ValueError(f"Ambiguous option {page} {long[0]}")
            options[long[0]] = option
        by_page.append((page, list(options.items())))
    candidates = []
    # Round-robin by manual so the largest manual cannot dominate the packet.
    for index in range(max(len(options) for _, options in by_page)):
        for page, options in by_page:
            if index >= len(options):
                continue
            option, (answer, anchor, option_sha256) = options[index]
            command = "pg_upgrade" if page == "pgupgrade" else page.removeprefix("app-")
            intent = f"{command}:{option}"
            for locale, template in QUESTIONS.items():
                candidates.append({
                    "id": f"{locale}:{intent}", "language": locale, "intent": intent,
                    "source_family": page, "split": "review-candidate", "source_anchor": anchor,
                    "source_locator": option, "option_sha256": option_sha256,
                    "question": template.format(command=command, option=option), "candidate_answer": answer,
                    "human_review": None,
                })
            if len(candidates) == 300:
                return sources, candidates
    raise ValueError(f"Insufficient manually documented aliases: {len(candidates) // 3}")


if __name__ == "__main__":
    sources, candidates = collect(Path(sys.argv[1]))
    print(json.dumps({"schema": "sara.g2-manual-review-candidates/1", "sources": sources, "cases": candidates},
                     ensure_ascii=False, indent=2))
