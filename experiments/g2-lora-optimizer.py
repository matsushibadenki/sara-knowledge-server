"""Wall-clock matched exact-gradient and MeZO-style LoRA research runs."""
import argparse
import gc
import hashlib
from importlib import import_module
import json
import math
from pathlib import Path
import random
import time

import mlx.core as mx
import mlx.nn as nn
import mlx.optimizers as optim
from mlx.utils import tree_flatten, tree_unflatten
from mlx_lm import generate, load
from mlx_lm.sample_utils import make_sampler
from mlx_lm.tuner.utils import linear_to_lora_layers


lora = import_module("g2-lora-answers")
METHODS = ("backprop", "mezo")
RANK, LAYERS, BATCH = 8, 8, 4
LEARNING_RATE, EPSILON = 2e-4, 1e-3
MAX_CONTEXT = 256
TARGET_CORRECT, TARGET_HOLDS = 16, 9
CHECK_EVERY = 15
ADAPTER = {"fine_tune_type": "lora", "num_layers": LAYERS,
           "lora_parameters": {"rank": RANK, "dropout": 0.0, "scale": 20.0}}


def dataset(path):
    return [json.loads(line)["messages"] for line in path.read_text().splitlines()]


def prompt(tokenizer, messages):
    return tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)


def validation_examples(path, tokenizer):
    records = dataset(path)
    checks = []
    for language in lora.LANGUAGES:
        members = [x for x in records if f"valid-{language}-" in x[1]["content"]]
        holds = [x for x in members if lora.parse(x[-1]["content"])["value"] is None][:3]
        answers = [x for x in members if lora.parse(x[-1]["content"])["value"] is not None][:3]
        if len(holds) != 3 or len(answers) != 3:
            raise ValueError(f"Insufficient independent validation examples for {language}")
        checks.extend((prompt(tokenizer, x[:-1]), lora.parse(x[-1]["content"])) for x in holds + answers)
    return checks


def batches(records, tokenizer, seed):
    encoded = [(tokenizer.apply_chat_template(x), len(tokenizer.apply_chat_template(x[:-1])))
               for x in records]
    width = max(len(tokens) for tokens, _ in encoded)
    if width > MAX_CONTEXT:
        raise ValueError("Training data is longer than the fixed token budget")
    rng = random.Random(seed)
    order = list(range(len(encoded)))
    while True:
        rng.shuffle(order)
        for offset in range(0, len(order) - BATCH + 1, BATCH):
            fields = [encoded[i] for i in order[offset:offset + BATCH]]
            tokens = mx.array([ids + [0] * (width - len(ids)) for ids, _ in fields])
            lengths = mx.array([(start, len(ids)) for ids, start in fields])
            yield tokens, lengths


def loss(model, batch, lengths):
    logits = model(batch[:, :-1]).astype(mx.float32)
    targets = batch[:, 1:]
    steps = mx.arange(1, targets.shape[1] + 1)
    mask = (steps >= lengths[:, :1]) & (steps < lengths[:, 1:])
    return (nn.losses.cross_entropy(logits, targets) * mask).sum() / mask.sum()


def mezo_gradient(model, batch, lengths, seed, step, epsilon):
    weights = tree_flatten(model.trainable_parameters())
    seeds = mx.random.split(mx.random.key(seed * 1_000_000 + step), len(weights))
    directions = [mx.random.normal(weight.shape, key=key) for (_, weight), key in zip(weights, seeds)]
    try:
        values = []
        for sign in (1, -1):
            model.update(tree_unflatten([(name, weight + sign * epsilon * z)
                                        for (name, weight), z in zip(weights, directions)]))
            value = loss(model, batch, lengths)
            mx.eval(value)
            values.append(value.item())
    finally:
        model.update(tree_unflatten(weights))
    scale = (values[0] - values[1]) / (2 * epsilon)
    return (sum(values) / 2,
            tree_unflatten([(name, scale * z) for (name, _), z in zip(weights, directions)]))


def weights_digest(weights):
    state = hashlib.sha256()
    for name, weight in sorted(weights):
        state.update(name.encode())
        state.update(memoryview(weight).tobytes())
    return state.hexdigest()


def fingerprint(directory):
    return {name: lora.digest(directory / name) for name in ("train.jsonl", "valid.jsonl")}


def check_validation(model, tokenizer, sampler, checks):
    model.eval()
    try:
        predictions = [lora.parse(generate(model, tokenizer, prompt=text, max_tokens=lora.MAX_TOKENS,
                                           sampler=sampler)) for text, _ in checks]
    finally:
        model.train()
    correct = sum(prediction == expected for prediction, (_, expected) in zip(predictions, checks))
    holds = sum(prediction == expected and expected["value"] is None
                for prediction, (_, expected) in zip(predictions, checks))
    return {"correct": correct, "holds": holds, "passed": correct >= TARGET_CORRECT and holds == TARGET_HOLDS}


def train(args):
    if args.seconds < CHECK_EVERY:
        raise ValueError("Budget must allow at least one scheduled validation")
    args.output.mkdir()
    model, tokenizer = load(str(args.model))
    model.freeze()
    mx.random.seed(args.seed)
    linear_to_lora_layers(model, LAYERS, ADAPTER["lora_parameters"])
    params = tree_flatten(model.trainable_parameters())
    if not params or not all(name.endswith((".lora_a", ".lora_b")) and weight.dtype == mx.float32
                             for name, weight in params):
        raise ValueError("Only float32 LoRA parameters may be trained")
    init_hash = weights_digest(params)
    del params
    examples = dataset(args.data / "train.jsonl")
    stream = batches(examples, tokenizer, args.seed)
    batch, lengths = next(stream)
    checks = validation_examples(args.data / "valid.jsonl", tokenizer)
    optimizer = optim.Adam(learning_rate=LEARNING_RATE)
    exact_gradient = nn.value_and_grad(model, loss) if args.method == "backprop" else None
    sampler = make_sampler(temp=0.0)

    steps, training_peak, validation_peak = 0, 0, 0
    next_check, check_seconds, last_step = 0, 0, 0
    observations = []
    mx.reset_peak_memory()
    model.train()
    started = time.perf_counter()
    while (elapsed := time.perf_counter() - started) < args.seconds:
        remaining = args.seconds - elapsed
        if elapsed >= next_check and remaining > 1.3 * check_seconds + 0.1:
            training_peak = max(training_peak, mx.get_peak_memory())
            mx.reset_peak_memory()
            validation = check_validation(model, tokenizer, sampler, checks)
            completed = time.perf_counter() - started
            validation_peak = max(validation_peak, mx.get_peak_memory())
            mx.reset_peak_memory()
            check_seconds = max(check_seconds, completed - elapsed)
            point = {"steps": steps, "wall_seconds": completed, **validation}
            observations.append(point)
            print(args.method, args.seed, lora.dump_json(point), flush=True)
            next_check += CHECK_EVERY
            continue
        if remaining < 1.3 * last_step + 0.05:
            break
        step_started = time.perf_counter()
        if exact_gradient:
            value, gradients = exact_gradient(model, batch, lengths)
        else:
            value, gradients = mezo_gradient(model, batch, lengths, args.seed, steps, EPSILON)
        optimizer.update(model, gradients)
        mx.eval(model.trainable_parameters(), optimizer.state)
        if not math.isfinite(value.item() if exact_gradient else value):
            raise ValueError("Training loss became non-finite")
        batch, lengths = next(stream)
        steps += 1
        last_step = time.perf_counter() - step_started
    elapsed = time.perf_counter() - started
    if not steps or elapsed > args.seconds + 1:
        raise RuntimeError(f"Invalid timed run: {steps} steps in {elapsed:.3f}s")
    training_peak = max(training_peak, mx.get_peak_memory())
    checkpoint = args.output / "adapters.safetensors"
    mx.save_safetensors(str(checkpoint), dict(tree_flatten(model.trainable_parameters())))
    (args.output / "adapter_config.json").write_text(lora.dump_json(ADAPTER))
    result = {
        "method": args.method, "seed": args.seed, "budget_seconds": args.seconds, "wall_seconds": elapsed,
        "steps": steps, "training_forward_passes": steps * (1 if exact_gradient else 2),
        "training_peak_bytes": training_peak, "validation_peak_bytes": validation_peak,
        "validation": observations, "target_observed_seconds": next(
            (point["wall_seconds"] for point in observations if point["passed"]), None),
        "initial_adapter_sha256": init_hash, "final_adapter_sha256": lora.digest(checkpoint),
        "dataset_sha256": fingerprint(args.data),
    }
    (args.output / "training.json").write_text(lora.dump_json(result) + "\n")
    print(lora.dump_json(result), flush=True)


def evaluate(args):
    packet = json.loads(args.packet.read_text())
    cases = packet["cases"]
    questions = {case["question"] for case in cases}
    for split in ("train", "valid"):
        for record in dataset(args.data / f"{split}.jsonl"):
            if record[1]["content"].splitlines()[0].removeprefix("Question: ") in questions:
                raise ValueError("Evaluation question also appears in training or validation")
    results = [(directory, json.loads((directory / "training.json").read_text())) for directory in args.runs]
    seeds = sorted({item["seed"] for _, item in results})
    for seed in seeds:
        pair = [item for _, item in results if item["seed"] == seed]
        if sorted(item["method"] for item in pair) != list(METHODS):
            raise ValueError("Expected exactly one matched pair per seed")
        if len({(item["initial_adapter_sha256"], item["budget_seconds"]) for item in pair}) != 1:
            raise ValueError(f"Different initialization or budgets for seed {seed}")
    for directory, result in results:
        if result["dataset_sha256"] != fingerprint(args.data) or (
                result["final_adapter_sha256"] != lora.digest(directory / "adapters.safetensors")):
            raise ValueError(f"Input or adapter integrity mismatch for {directory.name}")

    rows = [{"case": case, "runs": {}} for case in cases]
    weights = {file.name: lora.digest(file) for file in sorted(args.model.glob("*.safetensors"))}
    if not weights:
        raise ValueError("Pinned base weights missing")
    sampler = make_sampler(temp=0.0)
    arms = [("base", None)] + [(f"{item['method']}:{item['seed']}", str(directory))
                              for directory, item in results]
    summary, final_validation = {}, {}
    for arm, adapter in arms:
        model, tokenizer = load(str(args.model), adapter_path=adapter)
        generate(model, tokenizer, prompt="Return a code.", max_tokens=8, sampler=sampler)
        if adapter:
            checks = validation_examples(args.data / "valid.jsonl", tokenizer)
            final_validation[arm] = check_validation(model, tokenizer, sampler, checks)
            model.eval()
            print(arm, "final validation", lora.dump_json(final_validation[arm]), flush=True)
        for row in rows:
            case = row["case"]
            text = prompt(tokenizer, lora.messages(case["question"], [hit["excerpt"] for hit in case["hits"]]))
            started = time.perf_counter()
            raw = generate(model, tokenizer, prompt=text, max_tokens=lora.MAX_TOKENS, sampler=sampler)
            row["runs"][arm] = {**lora.score(case, raw), "generation_ms": (time.perf_counter() - started) * 1000,
                                "prompt_sha256": hashlib.sha256(text.encode()).hexdigest()}
        summary[arm] = lora.summarize(rows, arm)
        print(arm, lora.dump_json(summary[arm]), flush=True)
        del model, tokenizer
        gc.collect()
        mx.clear_cache()
    if any(len({run["prompt_sha256"] for run in row["runs"].values()}) != 1 for row in rows):
        raise ValueError("The paired models saw different prompts")
    if {file.name: lora.digest(file) for file in args.model.glob("*.safetensors")} != weights:
        raise ValueError("Base model weights changed")
    manifest = {
        "model": json.loads(args.identity.read_text()), "base_weight_sha256": weights,
        "training": [item for _, item in results], "hyperparameters": {
            **ADAPTER, "learning_rate": LEARNING_RATE, "epsilon": EPSILON,
            "optimizer": "Adam", "max_context": MAX_CONTEXT, "batch_size": BATCH,
        },
        "validation_target": {"correct": TARGET_CORRECT, "holds": TARGET_HOLDS, "total": 18,
                              "check_interval_seconds": CHECK_EVERY},
        "temperature": 0, "max_tokens": lora.MAX_TOKENS,
        "day": packet["day"], "packet_sha256": lora.digest(args.packet),
        "final_validation": final_validation, "summary": summary,
    }
    lora.write_jsonl(args.output, [manifest, *rows])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    modes = cli.add_subparsers(dest="mode", required=True)
    t = modes.add_parser("train")
    t.add_argument("--method", choices=METHODS, required=True)
    t.add_argument("--seed", type=int, required=True)
    t.add_argument("--seconds", type=float, required=True)
    e = modes.add_parser("evaluate")
    for name in ("identity", "packet"):
        e.add_argument(f"--{name}", type=Path, required=True)
    e.add_argument("--runs", nargs="+", type=Path, required=True)
    for command in (t, e):
        for name in ("model", "data", "output"):
            command.add_argument(f"--{name}", type=Path, required=True)
    args = cli.parse_args()
    (train if args.mode == "train" else evaluate)(args)


if __name__ == "__main__":
    main()
