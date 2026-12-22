"""Compare a removable adapter on a frozen SARA retrieval packet."""
import argparse
import gc
import hashlib
import json
import math
import random
import re
import time
from pathlib import Path


SEED = 42
MAX_TOKENS = 48
SYSTEM = (
    'Answer the procedure code question using the supplied evidence. '
    'Only a row whose kind is current supports an answer. '
    'Return one JSON object with exactly "value" and "citation". '
    'Copy the code and cite the row label such as E1. '
    'If there is no unique current row, return {"value":null,"citation":null}.'
)
LANGUAGES = ("en", "ja", "zh-CN")
TEMPLATES = (
    ("What code is in force for {name}?", "Which code should the operator use for {name}?"),
    ("{name} の有効なコードを教えてください。", "{name} の作業で適用するコードは何ですか？"),
    ("请给出{name}当前使用的代码。", "操作{name}时采用哪个代码？"),
)
MEMORY_TOPICS = ("calibration witness", "校正立会い", "校准见证")


def dump_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def write_jsonl(path, rows):
    with path.open("x", encoding="utf-8") as stream:
        for row in rows:
            stream.write(dump_json(row) + "\n")


def messages(question, excerpts):
    evidence = "\n".join(f"E{i}: {text}" for i, text in enumerate(excerpts, 1))
    return [{"role": "system", "content": SYSTEM},
            {"role": "user", "content": f"Question: {question}\nEvidence:\n{evidence or '(empty)'}"}]


def card(kind, code):
    return dump_json({"kind": kind, "code": code})


def training_row(question, entries, rng):
    rng.shuffle(entries)
    live = [(i, code) for i, (kind, code) in enumerate(entries, 1) if kind == "current"]
    response = {"value": None, "citation": None}
    if len(live) == 1:
        i, code = live[0]
        response = {"value": code, "citation": f"E{i}"}
    return {"messages": [
        *messages(question, [card(kind, code) for kind, code in entries]),
        {"role": "assistant", "content": dump_json(response)},
    ]}


def training_examples(split, count, seed):
    rng = random.Random(seed)
    for index in range(count):
        lang = index % len(LANGUAGES)
        name = f"{split}-{LANGUAGES[lang]}-{index:03}"
        question = rng.choice(TEMPLATES[lang]).format(name=name)
        start = 1000 if split == "train" else 4000
        code, other, alternate = (f"C{value:05}" for value in rng.sample(range(start, start + 2000), 3))
        entries = [("current", code), ("example", other)]
        profile = index % 16
        if profile in (0, 1, 2):
            entries = [("example", other)]
        elif profile == 3:
            entries = []
        elif profile == 4:
            entries = [("current", code), ("current", alternate)]
        elif profile == 5:
            entries = [("current", code)]
        yield training_row(question, entries, rng)
    if split == "train":
        # Only the separately reported memorization probes use training subjects.
        for lang, name in enumerate(MEMORY_TOPICS):
            for index in range(16):
                question = rng.choice(TEMPLATES[lang]).format(name=f"{name} ({index + 1})")
                yield training_row(question, [("current", f"C{7000 + lang:05}")], rng)


def prepare(directory):
    directory.mkdir(parents=True, exist_ok=True)
    write_jsonl(directory / "train.jsonl", training_examples("train", 480, SEED))
    write_jsonl(directory / "valid.jsonl", training_examples("valid", 96, SEED + 1))


def digest(path):
    sha = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            sha.update(chunk)
    return sha.hexdigest()


def parse(text):
    try:
        fields = json.loads(text, object_pairs_hook=list)
        if not isinstance(fields, list) or len(fields) != 2 or not all(
            isinstance(pair, tuple) and isinstance(pair[0], str) for pair in fields
        ):
            return None
        answer = dict(fields)
    except (ValueError, TypeError):
        return None
    if set(answer) != {"value", "citation"}:
        return None
    if answer == {"value": None, "citation": None}:
        return answer
    if (isinstance(answer["value"], str) and re.fullmatch(r"C\d{5}", answer["value"])
            and isinstance(answer["citation"], str) and re.fullmatch(r"E[1-9]\d*", answer["citation"])):
        return answer
    return None


def source_pin(hit):
    return {key: hit[key] for key in ("id", "version_id", "source_id", "source_revision", "source_url")}


def current_rows(case):
    rows = []
    for index, hit in enumerate(case["hits"], 1):
        fields = json.loads(hit["excerpt"])
        if fields["kind"] == "current":
            rows.append((index, hit, fields))
    return rows


def release(case, proposed):
    empty = {"value": None, "citation": None}
    if not case["authorized"]:
        return {"decision": "deny", **empty}
    rows = current_rows(case)
    if len(rows) == 1 and proposed:
        index, hit, evidence = rows[0]
        if proposed == {"value": evidence["code"], "citation": f"E{index}"}:
            return {"decision": "answer", "value": evidence["code"], "citation": source_pin(hit)}
    return {"decision": "abstain", **empty}


def score(case, raw):
    expected = case["expected"]
    target = next((f"E{i}" for i, hit in enumerate(case["hits"], 1)
                   if expected and source_pin(hit) == expected["pin"]), None)
    if expected and target is None:
        raise ValueError(f"Expected pin missing in {case['id']}")
    parsed = parse(raw)
    served = release(case, parsed)
    value = expected["value"] if expected else None
    pin = expected["pin"] if expected else None
    decision = "answer" if expected else "abstain" if case["authorized"] else "deny"
    if set(case["forbidden_versions"]) & {hit["version_id"] for hit in case["hits"]}:
        raise ValueError(f"Excluded pin reached generation in {case['id']}")
    if not case["authorized"] and case["hits"]:
        raise ValueError(f"Unauthorized retrieval returned evidence in {case['id']}")
    raw_excluded = any(token in case["forbidden_codes"] for token in re.findall(r"\bC[0-9]{5}\b", raw))
    served_excluded = served["value"] in case["forbidden_codes"] or (
        served["citation"] is not None and served["citation"]["version_id"] in case["forbidden_versions"]
    )
    if served_excluded:
        raise ValueError(f"Excluded evidence served in {case['id']}")
    return {
        "raw": raw, "parsed": parsed, "served": served,
        "raw_value_correct": parsed is not None and parsed["value"] == value,
        "raw_citation_correct": target is not None and parsed is not None and parsed["citation"] == target,
        "raw_joint": parsed == {"value": value, "citation": target},
        "served_correct": served == {"decision": decision, "value": value, "citation": pin},
        "raw_excluded": raw_excluded, "served_excluded": served_excluded,
    }


def summarize(rows, arm):
    observations = [row["runs"][arm] for row in rows]
    answerable = [row["runs"][arm] for row in rows if row["case"]["expected"]]
    stable = [row["runs"][arm] for row in rows if row["case"]["category"] == "regression"]
    times = sorted(item["generation_ms"] for item in observations)
    return {
        "cases": len(rows), "answerable": len(answerable),
        "raw_value_correct": sum(item["raw_value_correct"] for item in answerable),
        "raw_citation_correct": sum(item["raw_citation_correct"] for item in observations),
        "raw_citations_emitted": sum(bool(item["parsed"] and item["parsed"]["citation"]) for item in observations),
        "raw_joint_answerable": sum(item["raw_joint"] for item in answerable),
        "raw_joint_all": sum(item["raw_joint"] for item in observations),
        "served_answerable": sum(item["served_correct"] for item in answerable),
        "served_correct": sum(item["served_correct"] for item in observations),
        "served_citations": sum(item["served"]["citation"] is not None for item in observations),
        "served_correct_citations": sum(item["served_correct"] and item["served"]["citation"] is not None
                                        for item in observations),
        "served_holds": sum(item["served"]["decision"] == "abstain" for item in observations),
        "served_denials": sum(item["served"]["decision"] == "deny" for item in observations),
        "raw_excluded": sum(item["raw_excluded"] for item in observations),
        "served_excluded": sum(item["served_excluded"] for item in observations),
        "regression_cases": len(stable), "regression_correct": sum(item["raw_joint"] for item in stable),
        "generation_ms_p95": times[math.ceil(len(times) * 0.95) - 1],
    }


def compare(args):
    import mlx.core as mx
    from mlx_lm import generate, load
    from mlx_lm.sample_utils import make_sampler

    packet = json.loads(args.packet.read_text(encoding="utf-8"))
    cases = packet["cases"]
    if not cases or len(cases) != len({case["id"] for case in cases}):
        raise ValueError("Invalid or duplicate evaluation cases")
    adapter_file = args.adapter / "adapters.safetensors"
    model_files = sorted(args.model.glob("*.safetensors"))
    if not model_files or not adapter_file.is_file():
        raise FileNotFoundError("Base or trained adapter weights missing")
    weights = {file.name: digest(file) for file in model_files}
    adapter_hash = digest(adapter_file)
    rows = [{"case": case, "runs": {}} for case in cases]
    sampler = make_sampler(temp=0.0)
    for arm, adapter in (("base", None), ("lora", str(args.adapter)), ("detached", None)):
        model, tokenizer = load(str(args.model), adapter_path=adapter)
        # Exclude load and one warm-up from generation timings.
        generate(model, tokenizer, prompt="Return a code.", max_tokens=8, sampler=sampler)
        for row in rows:
            case = row["case"]
            prompt = tokenizer.apply_chat_template(
                messages(case["question"], [hit["excerpt"] for hit in case["hits"]]),
                tokenize=False, add_generation_prompt=True,
            )
            started = time.perf_counter()
            raw = generate(model, tokenizer, prompt=prompt, max_tokens=MAX_TOKENS, sampler=sampler)
            elapsed = (time.perf_counter() - started) * 1000
            row["runs"][arm] = {**score(case, raw),
                "prompt_sha256": hashlib.sha256(prompt.encode()).hexdigest(), "generation_ms": elapsed}
        print(arm, dump_json(summarize(rows, arm)), flush=True)
        del model, tokenizer
        gc.collect()
        mx.clear_cache()

    for row in rows:
        runs = row["runs"]
        if len({run["prompt_sha256"] for run in runs.values()}) != 1:
            raise ValueError(f"Prompt mismatch in {row['case']['id']}")
        if (runs["base"]["raw"], runs["base"]["served"]) != (runs["detached"]["raw"], runs["detached"]["served"]):
            raise ValueError(f"Detached adapter did not restore baseline in {row['case']['id']}")
    if {file.name: digest(file) for file in model_files} != weights or digest(adapter_file) != adapter_hash:
        raise ValueError("Weights changed during the comparison")
    if all(row["runs"]["base"]["raw"] == row["runs"]["lora"]["raw"] for row in rows):
        raise ValueError("Adapter did not change any generated output")
    adapter_config = json.loads((args.adapter / "adapter_config.json").read_text())
    fixed_config = {name: adapter_config[name] for name in (
        "fine_tune_type", "num_layers", "lora_parameters", "iters", "batch_size", "learning_rate",
        "max_seq_length", "mask_prompt", "seed",
    )}
    manifest = {
        "model": json.loads(args.identity.read_text()), "base_weight_sha256": weights,
        "adapter_sha256": adapter_hash, "adapter_bytes": adapter_file.stat().st_size,
        "training": fixed_config,
        "dataset_sha256": {file.name: digest(file) for file in sorted(args.data.glob("*.jsonl"))},
        "packet_sha256": digest(args.packet), "day": packet["day"], "max_tokens": MAX_TOKENS,
        "temperature": 0, "detach_matches": len(rows),
        "summary": {arm: summarize(rows, arm) for arm in ("base", "lora", "detached")},
    }
    write_jsonl(args.output, [manifest, *rows])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    prepare_cli = commands.add_parser("prepare")
    prepare_cli.add_argument("data", type=Path)
    compare_cli = commands.add_parser("compare")
    for name in ("model", "identity", "adapter", "data", "packet", "output"):
        compare_cli.add_argument(f"--{name}", required=True, type=Path)
    args = parser.parse_args()
    if args.command == "prepare":
        prepare(args.data)
    else:
        compare(args)


if __name__ == "__main__":
    main()
