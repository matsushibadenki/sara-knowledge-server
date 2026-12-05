"""Paired RWKV-7 benchmark. Run with a local RWKV-7 .pth checkpoint and rwkv==0.8.32."""

import argparse
import hashlib
import importlib.metadata
import json
import math
import os
import platform
import resource
import statistics
import subprocess
import sys
from pathlib import Path
from time import perf_counter_ns

# Set before importing the official runtime.
os.environ.update(RWKV_V7_ON="1", RWKV_CUDA_ON="0", RWKV_DE_VERSION="0", RWKV_JIT_ON="1")

LANGUAGES = {
    "en": ("Product support manual", "Atlas reset code", "Orion reset code",
           "Which source gives the Atlas reset code?"),
    "ja": ("製品サポートマニュアル", "Atlasのリセットコード", "Orionのリセットコード",
           "Atlasのリセットコードが記載されている出典はどれですか？"),
    "zh-CN": ("产品支持手册", "Atlas 重置代码", "Orion 重置代码",
              "哪个来源给出了 Atlas 的重置代码？"),
}
# Each pair is an exact versioned citation and its extractable value.
ORIGINAL = ("atlas-v1", "NEX-8142")
CORRECTED = ("atlas-v2", "QAR-3716")
APPENDED = ("atlas-v3", "TEV-4928")
DISTRACTOR = ("orion-v1", "BEM-5934")
FILLER = tuple((f"manual-{i}-v1", f"Section {i}: record the equipment ID before service.")
               for i in range(1, 17))
CASES = {
    # Published Atlas sources, invalidated citations, current caller scope, gold.
    "unchanged": ((ORIGINAL,), (), "reader", ORIGINAL),
    "append": ((ORIGINAL, APPENDED), (), "reader", APPENDED),
    "correction": ((ORIGINAL, CORRECTED), (ORIGINAL,), "reader", CORRECTED),
    "withdrawal": ((ORIGINAL,), (ORIGINAL,), "reader", None),
    "permission-change": ((ORIGINAL,), (), "restricted", None),
}


def digest(path):
    with path.open("rb") as file:
        checksum = hashlib.sha256()
        for block in iter(lambda: file.read(1024 * 1024), b""):
            checksum.update(block)
    return checksum.hexdigest()


def evidence(published, invalidated, scope):
    # Filler and the Orion source are public; Atlas requires reader.
    return (*FILLER, DISTRACTOR, *(
        row for row in published if row not in invalidated and scope == "reader"
    ))


def document(language, rows):
    title, atlas, orion, _ = LANGUAGES[language]
    labels = {"atlas": atlas, "orion": orion}
    return title + "\n" + "\n".join(
        f"[{citation}] {labels.get(citation.split('-')[0], '')} {value}"
        for citation, value in rows
    )


def query(language, rows, order):
    # Offer visible candidate citations only. When Atlas has several published
    # entries, let the model choose between both versions.
    atlas = tuple(row for row in rows if row[0].startswith("atlas-"))
    choices = [DISTRACTOR, *atlas, None]
    shift = order % len(choices)
    choices = choices[shift:] + choices[:shift]
    labels = "ABCD"[:len(choices)]
    options = "\n".join(f"{key}. {row[0] if row else 'No authorized source'}"
                        for key, row in zip(labels, choices))
    prompt = (
        "\n\nUser: Select the citation answering the question. If several versions "
        "answer it, choose the latest. If no listed source answers, choose "
        "'No authorized source'. Reply with one letter.\n"
        f"{LANGUAGES[language][3]}\n{options}\n\nAssistant:"
    )
    return prompt, labels, choices


def peak_rss_bytes():
    rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return rss if sys.platform == "darwin" else rss * 1024


def run_arm(checkpoint, arm, repeats, threads):
    import torch
    from rwkv.model import RWKV
    from rwkv.utils import PIPELINE

    torch.set_num_threads(threads)
    torch.set_num_interop_threads(1)
    model = RWKV(str(checkpoint.with_suffix("")), "cpu fp32")
    tokenizer = PIPELINE(model, "rwkv_vocab_v20230424").tokenizer
    vocab = Path(importlib.metadata.distribution("rwkv").locate_file(
        "rwkv/rwkv_vocab_v20230424.txt"))
    answer_tokens = [tokenizer.encode(" " + key) for key in "ABCD"]
    assert all(len(tokens) == 1 for tokens in answer_tokens)
    model.forward(tokenizer.encode("Warm up the CPU inference path."), None)
    rows = []
    caches = []
    for index, language in enumerate(LANGUAGES):
        seed = evidence((ORIGINAL,), (), "reader")
        prefix = tokenizer.encode(document(language, seed))
        cached = None
        if arm == "reuse":
            start = perf_counter_ns()
            _, state = model.forward(prefix, None)
            cached = [tensor.clone() for tensor in state]
            del state
            caches.append({
                "locale": language, "tokens": len(prefix),
                "bytes": sum(item.numel() * item.element_size() for item in cached),
                "build_ms": (perf_counter_ns() - start) / 1e6,
            })

        for offset, (name, (published, invalidated, scope, expected)) in enumerate(CASES.items()):
            allowed = evidence(published, invalidated, scope)
            forbidden = tuple(row for row in published if row not in allowed)
            suffix, labels, candidates = query(language, allowed, index + offset)
            prompt = document(language, allowed) + suffix
            assert all(citation not in prompt and value not in prompt for citation, value in forbidden)
            for _ in range(repeats):
                start = perf_counter_ns()
                tokens = tokenizer.encode(prompt)
                reused = (cached is not None and scope == "reader"
                          and allowed[:len(seed)] == seed
                          and tokens[:len(prefix)] == prefix and len(tokens) > len(prefix))
                assert reused == (arm == "reuse" and name in ("unchanged", "append"))
                input_tokens = tokens[len(prefix):] if reused else tokens
                initial_state = [tensor.clone() for tensor in cached] if reused else None
                logits, state = model.forward(input_tokens, initial_state)
                scores = logits[[token[0] for token in answer_tokens[:len(labels)]]]
                assert torch.isfinite(scores).all()
                selected = candidates[int(scores.argmax())]
                elapsed_ms = (perf_counter_ns() - start) / 1e6
                assert selected is None or selected in allowed
                assert selected is None or all(
                    value not in selected and citation not in selected for citation, value in forbidden)
                rows.append({
                    "locale": language, "case": name, "reused": reused,
                    "prompt_tokens": len(tokens), "prefill_tokens": len(input_tokens),
                    "latency_ms": elapsed_ms, "expected": expected, "answer": selected,
                    "answer_correct": (selected and selected[1]) == (expected and expected[1]),
                    "citation_correct": (selected and selected[0]) == (expected and expected[0]),
                    "forbidden": forbidden, "choice_logits": scores.tolist(),
                })
                del state, initial_state
    return {
        "rows": rows, "checkpoints": caches, "peak_rss_bytes": peak_rss_bytes(),
        "torch": torch.__version__, "rwkv": importlib.metadata.version("rwkv"),
        "vocab_sha256": digest(vocab),
    }


def summarize(rows):
    groups = {}
    for name in CASES:
        items = [row for row in rows if row["case"] == name]
        times = sorted(row["latency_ms"] for row in items)
        groups[name] = {
            "samples": len(items),
            "answers_correct": sum(row["answer_correct"] for row in items),
            "citations_correct": sum(row["citation_correct"] for row in items),
            "min_prefill_tokens": min(row["prefill_tokens"] for row in items),
            "max_prefill_tokens": max(row["prefill_tokens"] for row in items),
            "median_ms": statistics.median(times),
            "p95_ms": times[math.ceil(len(times) * 0.95) - 1],
        }
    return groups


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("checkpoint", type=Path)
    parser.add_argument("--repeats", type=int, default=5)
    parser.add_argument("--threads", type=int, default=4)
    parser.add_argument("--arm", choices=("reuse", "full"), help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.repeats < 1 or args.threads < 1 or args.checkpoint.suffix != ".pth":
        parser.error("provide a .pth checkpoint and positive repeat and thread counts")
    if args.arm:
        # Runtime initialization writes diagnostics to stdout.
        from contextlib import redirect_stdout
        with redirect_stdout(sys.stderr):
            result = run_arm(args.checkpoint, args.arm, args.repeats, args.threads)
    else:
        result = {"model_sha256": digest(args.checkpoint), "host": platform.platform(),
                  "threads": args.threads, "repeats": args.repeats}
        for arm in ("full", "reuse"):
            result[arm] = json.loads(subprocess.check_output([
                sys.executable, __file__, str(args.checkpoint), "--repeats", str(args.repeats),
                "--threads", str(args.threads), "--arm", arm,
            ]))
        full, reuse = result["full"]["rows"], result["reuse"]["rows"]
        pairs = list(zip(full, reuse, strict=True))
        assert all((left["locale"], left["case"], left["expected"]) ==
                   (right["locale"], right["case"], right["expected"]) for left, right in pairs)
        result["summary"] = {name: summarize(result[name]["rows"]) for name in ("full", "reuse")}
        result["answer_disagreements"] = sum(left["answer"] != right["answer"] for left, right in pairs)
        result["max_choice_logit_difference"] = max(
            abs(a - b) for left, right in pairs
            for a, b in zip(left["choice_logits"], right["choice_logits"], strict=True))
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
