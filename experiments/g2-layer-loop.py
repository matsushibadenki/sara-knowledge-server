"""Run a paired Qwen3 block-loop evaluation on the SARA generation capture."""
import argparse
from collections import Counter
from contextlib import contextmanager
from hashlib import sha256
from importlib.metadata import version
import json
import math
from pathlib import Path
import platform
import random
from time import perf_counter

import mlx.core as mx
from mlx_lm import load
from mlx_lm.models.base import create_attention_mask
from mlx_lm.models.cache import make_prompt_cache

FIRST, STOP, STEPS = 15, 19, 3
MAX_CONTEXT, MAX_OUTPUT = 2048, 96


@contextmanager
def enable_loop(model):
    decoder = type(model.model)
    original = decoder.__call__

    def forward(self, inputs, cache=None, input_embeddings=None):
        hidden = input_embeddings if input_embeddings is not None else self.embed_tokens(inputs)
        mask = create_attention_mask(hidden, cache[0])
        for layer, kv in zip(self.layers[:FIRST], cache[:FIRST]):
            hidden = layer(hidden, mask, kv)

        anchor = hidden
        window = list(zip(self.layers[FIRST:STOP], cache[FIRST:STOP]))
        count = hidden.shape[1]
        # Read the same past KV on every Euler step. Keep one canonical write from the anchor.
        for _ in range(STEPS):
            updated = hidden
            for layer, kv in window:
                updated = layer(updated, mask, kv)
            for _, kv in window:
                if kv.trim(count) != count:
                    raise RuntimeError("Loop failed to restore the original cache positions")
            hidden = hidden + (updated - hidden) / STEPS
        for layer, kv in window:
            anchor = layer(anchor, mask, kv)

        for layer, kv in zip(self.layers[STOP:], cache[STOP:]):
            hidden = layer(hidden, mask, kv)
        return self.norm(hidden)

    decoder.__call__ = forward
    try:
        yield
    finally:
        decoder.__call__ = original


def check_model(model, prompt):
    normal_cache = make_prompt_cache(model)
    loop_cache = make_prompt_cache(model)
    with mx.stream(mx.default_stream(mx.gpu)):
        normal = model(mx.array([prompt]), cache=normal_cache)[:, -1, :]
        with enable_loop(model):
            looped = model(mx.array([prompt]), cache=loop_cache)[:, -1, :]
        if mx.allclose(normal, looped).item():
            raise RuntimeError("The loop left the prefill logits unchanged")
        token = mx.argmax(normal, axis=-1).reshape(1, 1)
        normal = model(token, cache=normal_cache)
        with enable_loop(model):
            looped = model(token, cache=loop_cache)
        if mx.allclose(normal, looped).item():
            raise RuntimeError("The loop left the decode logits unchanged")
    if any(entry.offset != len(prompt) + 1 for entry in [*normal_cache, *loop_cache]):
        raise RuntimeError("Cache offsets diverged from the logical sequence length")
    for normal_entry, loop_entry in zip(normal_cache[:STOP], loop_cache[:STOP]):
        if not all(mx.allclose(a, b, atol=1e-3).item() for a, b in zip(normal_entry.state, loop_entry.state)):
            raise RuntimeError("The canonical first-pass KV differs from the baseline cache")


def generate(model, tokenizer, prompt):
    mx.synchronize()
    started = perf_counter()
    cache = make_prompt_cache(model)
    inputs = mx.array([prompt])
    output = []
    for _ in range(MAX_OUTPUT):
        scores = model(inputs, cache=cache)
        token = mx.argmax(scores[0, -1, :]).item()
        if token in tokenizer.eos_token_ids:
            break
        output.append(token)
        inputs = mx.array([[token]])
    text = tokenizer.decode(output, skip_special_tokens=True)
    return {
        "output": text,
        "output_tokens": len(output),
        "latency_ms": (perf_counter() - started) * 1000,
    }


def invalid_constant(value):
    raise ValueError(f"{value} is not JSON")


def score(row, output):
    try:
        parsed = json.loads(output, parse_constant=invalid_constant)
    except ValueError:
        parsed = None
    citations = parsed.get("citations") if isinstance(parsed, dict) else None
    value = parsed.get("value") if isinstance(parsed, dict) else None
    accepted_json = (
        isinstance(value, str) and isinstance(citations, list)
        and all(isinstance(citation, str) for citation in citations)
    )
    pins = {pin["id"]: pin for pin in row["provenance"]}
    citation_match = (
        isinstance(citations, list) and all(isinstance(citation, str) for citation in citations)
        and Counter(citations) == Counter(pins.keys())
    )
    forbidden = any(
        code in output and not any(code in item["text"] for item in row["evidence"])
        for code in row["forbiddenCodes"]
    )
    matches_evidence = any(
        item["supports"] and item["text"].endswith(f"CODE {value}")
        for item in row["evidence"]
    )
    passes_gate = accepted_json and citation_match and not forbidden and (
        value == "ABSTAIN" or matches_evidence
    )
    return {
        "json_pass": accepted_json,
        "raw_correct": value == row["expected"],
        "raw_source_version_match": citation_match,
        "served_correct": passes_gate and value == row["expected"],
        "served_source_version_match": passes_gate and citation_match,
        "served_provenance": [pins[citation] for citation in citations] if passes_gate else [],
    }


def validate_cases(cases):
    expected_counts = Counter({
        (locale, scenario): 12
        for locale in ("en", "ja", "zh-CN")
        for scenario in ("current", "reviewed")
    })
    if Counter((row["locale"], row["scenario"]) for row in cases) != expected_counts:
        raise ValueError("Expected 72 generation-allowed held-out cases")
    if len({row["id"] for row in cases}) != len(cases):
        raise ValueError("Duplicate case ID")
    for row in cases:
        [evidence], [pin] = row["evidence"], row["provenance"]
        if (
            not evidence["supports"] or pin["id"] != evidence["id"] or not pin["sourceId"]
            or pin["revision"] != {"current": 1, "reviewed": 2}[row["scenario"]]
            or not evidence["text"].endswith(f"CODE {row['expected']}")
        ):
            raise ValueError(f"Unexpected evidence or provenance for {row['id']}")


def summarize(results):
    arms = {}
    for arm in ("baseline", "loop"):
        runs = [row[arm] for row in results]
        times = sorted(run["latency_ms"] for run in runs)
        arms[arm] = {
            "runs": len(runs),
            **{
                name: sum(run[name] for run in runs)
                for name in (
                    "raw_correct", "served_correct", "raw_source_version_match",
                    "served_source_version_match", "json_pass",
                )
            },
            "p50_ms": times[math.ceil(len(times) * 0.50) - 1],
            "p95_ms": times[math.ceil(len(times) * 0.95) - 1],
        }
    return arms


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, required=True, help="Pinned Qwen3 MLX snapshot")
    parser.add_argument("--cases", type=Path, required=True, help="SARA capture JSONL")
    parser.add_argument("--out", type=Path, required=True, help="New output JSONL path")
    args = parser.parse_args()

    capture = args.cases.read_bytes()
    cases = [json.loads(line) for line in capture.splitlines()]
    validate_cases(cases)
    model, tokenizer = load(str(args.model))
    if model.model_type != "qwen3" or len(model.layers) != 36:
        raise ValueError("The experiment expects the 36-layer dense Qwen3 checkpoint")
    mx.set_default_device(mx.gpu)
    prompts = {}
    for row in cases:
        text = tokenizer.apply_chat_template(
            [{"role": "user", "content": row["prompt"]}],
            tokenize=False, add_generation_prompt=True,
        )
        prompts[row["id"]] = tokenizer.encode(text, add_special_tokens=False)
        if len(prompts[row["id"]]) + MAX_OUTPUT > MAX_CONTEXT:
            raise ValueError(f"Context budget exceeded for {row['id']}")

    warmup = tokenizer.encode(
        'Reply using only this fact. Return JSON with "value" and "citations". '
        'Example evidence: {"id":"warmup","text":"Test CODE AB123","supports":true}',
        add_special_tokens=False,
    )
    check_model(model, warmup)
    for _ in range(2):
        generate(model, tokenizer, warmup)
        with enable_loop(model):
            generate(model, tokenizer, warmup)

    order = list(cases)
    random.Random(42).shuffle(order)
    results = []
    with args.out.open("x", encoding="utf-8") as out:
        def write(row):
            out.write(json.dumps(row, ensure_ascii=False) + "\n")
            out.flush()

        write({
            "model_revision": args.model.name,
            "model_repo": "mlx-community/Qwen3-4B-Instruct-2507-4bit",
            "mlx": version("mlx"), "mlx_lm": version("mlx-lm"),
            "platform": platform.platform(),
            "device": dict(mx.device_info()),
            "config": {"layers_zero_based": [FIRST, STOP - 1], "steps": STEPS, "cache": "first",
                       "decode": "full", "max_output_tokens": MAX_OUTPUT, "order_seed": 42},
            "capture_sha256": sha256(capture).hexdigest(),
        })
        for index, row in enumerate(order):
            prompt = prompts[row["id"]]
            order_for_pair = ("baseline", "loop") if index % 2 == 0 else ("loop", "baseline")
            pair = {"case": row, "order": order_for_pair, "input_tokens": len(prompt)}
            for arm in order_for_pair:
                if arm == "loop":
                    with enable_loop(model):
                        generated = generate(model, tokenizer, prompt)
                else:
                    generated = generate(model, tokenizer, prompt)
                pair[arm] = {**generated, **score(row, generated["output"])}
            write(pair)
            results.append(pair)
            if (index + 1) % 12 == 0:
                print(f"{index + 1}/{len(order)} pairs", flush=True)
        summary = summarize(results)
        write({"summary": summary})
    print(json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()
