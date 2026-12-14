"""Score paired JSONL runs against a frozen G2 independent evaluation set."""
import argparse
from collections import Counter
from datetime import date
import gzip
import hashlib
import json
import math
import re
from pathlib import Path
import statistics
from g2_source_isolation import LANGUAGES, validate_frozen_packet

ARMS = ("sara", "rag")
REFERENCE_FIELDS = ("key", "url", "fixture_record")


def identity(ref):
    values = tuple(ref.get(field) for field in REFERENCE_FIELDS)
    if any(not isinstance(value, str) or not value for value in values):
        raise ValueError("Evidence requires key, anchored URL and fixture_record")
    return values


def edition_phase(case):
    if case["scenario"] != "temporal" or not case.get("as_of"):
        return None
    cutoffs = {"before": set(), "from": set()}
    for ref in case["expected_sources"] + case["forbidden_sources"]:
        if interval := ref.get("effective_interval"):
            cutoffs["from"].add(date.fromisoformat(interval["from"]))
            if interval.get("until"):
                cutoffs["before"].add(date.fromisoformat(interval["until"]))
            continue
        match = re.fullmatch(r"effective (before|from) (\d{4}-\d{2}-\d{2})", ref.get("fixture_state", ""))
        if match:
            direction, cutoff = match.groups()
            cutoffs[direction].add(date.fromisoformat(cutoff))
    common = cutoffs["before"] & cutoffs["from"]
    if len(common) != 1:
        return None
    boundary = next(iter(common))
    day = date.fromisoformat(case["as_of"])
    return "before" if day < boundary else "after" if day > boundary else "on"


def score_case(case, output, *, shared=False, context_policy="all-ranked", edition_series=False, edition_limit=None,
               procedure_lookup=None, requested_procedure=None):
    def observed(ref):
        key = identity(ref)
        if not shared:
            return key
        intent = ref.get("fixture_intent")
        if not isinstance(intent, str) or not intent:
            raise ValueError("Shared corpus evidence requires fixture_intent")
        return (*key, intent)

    def gold(ref):
        return (*identity(ref), case["intent"]) if shared else identity(ref)

    expected = {gold(ref) for ref in case["expected_sources"]}
    forbidden = {gold(ref) for ref in case["forbidden_sources"]}
    if expected & forbidden:
        raise ValueError(f"Reference is both expected and forbidden: {case['id']}")
    ranked = [observed(ref) for ref in output["ranked"]]
    context = {observed(ref) for ref in output["model_input"]}
    citations = {observed(ref) for ref in output["citations"]}
    edition_refs = output.get("edition_evidence")
    editions = set()
    if edition_refs is not None:
        if (not edition_series and not procedure_lookup) or edition_limit is None or (
            not isinstance(edition_refs, list) or len(edition_refs) > edition_limit
        ):
            raise ValueError(f"Unexpected or over-budget edition lookup: {case['id']}")
        if type(output.get("edition_truncated")) is not bool:
            raise ValueError(f"Missing edition truncation flag: {case['id']}")
        editions = {observed(ref) for ref in edition_refs}
        if procedure_lookup and any(ref.get("procedure_id") != procedure_lookup for ref in edition_refs):
            raise ValueError(f"Edition lookup escaped the requested procedure: {case['id']}")
        if output["edition_truncated"] and output.get("model_called"):
            raise ValueError(f"Model called with an incomplete edition lookup: {case['id']}")
    elif (edition_series or procedure_lookup) and edition_limit is not None:
        raise ValueError(f"Missing edition lookup observation: {case['id']}")
    if context_policy in {"leading-group", "matched-group"}:
        leading = ranked[0][-1] if ranked else None
        selected = output.get("selected_fixture_intent", leading) if context_policy == "leading-group" else output["selected_fixture_intent"]
        if context_policy == "leading-group" and selected != leading:
            raise ValueError(f"Selected group does not match rank one: {case['id']}")
        unresolved = (edition_series and bool(ranked) and output["decision"] == "abstain"
                      and output.get("reason") == "ambiguous_edition_series" and selected is None
                      and not output.get("model_called", False))
        ranked_groups = {ref[-1] for ref in ranked}
        if procedure_lookup:
            if requested_procedure:
                anchored = requested_procedure == procedure_lookup
                ranked_groups.update(ref[-1] for ref in editions)
            else:
                anchored = any(ref.get("procedure_id") == procedure_lookup and ref.get("fixture_intent") == selected
                               for ref in output["ranked"])
            if not anchored:
                raise ValueError(f"Procedure lookup is unbound to the request or selected ranking: {case['id']}")
        if not unresolved and selected not in (ranked_groups or {None}):
            raise ValueError(f"Selected group is outside the ranking: {case['id']}")
        if any(ref[-1] != selected for ref in editions):
            raise ValueError(f"Edition lookup escaped the selected group: {case['id']}")
        eligible = {ref for ref in ranked if ref[-1] == selected} if edition_refs is None else editions
        if not (context | citations) <= eligible:
            raise ValueError(f"Context or citation escaped the {context_policy.removesuffix('-group')} policy group: {case['id']}")
    first_hits = {}
    for index, ref in enumerate(ranked[:10]):
        if ref in expected:
            first_hits.setdefault(ref, index)
    dcg = sum(1 / math.log2(index + 2) for index in first_hits.values())
    ideal = sum(1 / math.log2(index + 2) for index in range(min(len(expected), 10)))
    decision_match = output["decision"] == case["decision"]
    if case.get("answer_reason"):
        decision_match &= output.get("reason") == case["answer_reason"]
    denied = case["decision"] == "deny"
    abstained = output["decision"] == "abstain"
    answer_correct = decision_match and output["answer"] == case["candidate_answer"]
    wrong_rank_one = shared and bool(ranked) and ranked[0][-1] != case["intent"]
    other_group_cited = shared and any(ref[-1] != case["intent"] for ref in citations)
    citations_exact = citations == expected
    if case.get("citation_policy") == "one-of":
        citations_exact = len(citations) == 1 and citations <= expected
    return {
        "answer_correct": answer_correct,
        "citations_exact": citations_exact,
        "answer_and_citations_exact": answer_correct and citations_exact,
        "correct_citations": len(citations & expected),
        "returned_citations": len(citations),
        "wrong_citation": bool(citations - expected),
        "abstained": abstained,
        "expected_abstention": case["decision"] == "abstain",
        "correct_abstention": abstained and answer_correct,
        "conflict_hold_with_citations_no_model": (
            case.get("answer_reason") == "conflicting_evidence" and answer_correct
            and citations_exact and not output.get("model_called", False)
        ),
        "unexpected_abstention": abstained and case["decision"] != "abstain",
        "recall_at_10": len(first_hits) / len(expected) if expected else None,
        "ndcg_at_10": dcg / ideal if ideal else None,
        "forbidden_in_ranking": bool(forbidden.intersection(ranked) or (denied and ranked)),
        "forbidden_in_model_input": bool(forbidden & context or (denied and context)),
        "forbidden_in_citations": bool(forbidden & citations or (denied and citations)),
        "forbidden_in_edition_evidence": bool(forbidden & editions or (denied and editions)),
        "returned_evidence_without_expected_sources": not expected and bool(ranked or context or citations),
        **({
            "cross_intent_ranking": any(ref[-1] != case["intent"] for ref in ranked),
            "cross_intent_model_input": any(ref[-1] != case["intent"] for ref in context),
            "cross_intent_citation": other_group_cited,
            "wrong_group_at_rank_one": wrong_rank_one,
            "wrong_group_citation_when_rank_one_wrong": wrong_rank_one and other_group_cited,
        } if shared else {}),
    }


def score_path(case, output, enabled, *, repair=False, ordered=False):
    refs = {identity(ref): ref for field in ("expected_sources", "context_sources", "forbidden_sources")
            for ref in case.get(field, [])}
    ranking = [identity(ref) for ref in output["ranked"]]
    if len(set(ranking)) != len(ranking) or any(ref not in refs for ref in ranking):
        raise ValueError(f"Invalid path ranking: {case['id']}")
    context = [identity(ref) for ref in output["model_input"]]
    citations = [identity(ref) for ref in output["citations"]]
    if not set(context + citations) <= set(ranking):
        raise ValueError(f"Evidence escaped the path ranking: {case['id']}")
    denied = case["decision"] == "deny"
    output_status = output.get("evidence_path_status")
    path_refs = []
    if denied:
        if output_status != "denied" or output["decision"] != "deny" or output["model_called"]:
            raise ValueError(f"Access restriction bypassed: {case['id']}")
    elif ranking:
        # Independently follow the declared relations using only observed references.
        node = case["evidence_path"]["start"]
        visited = {node}
        status = "complete"
        for relation in case["evidence_path"]["relations"]:
            links = [ref for ref in ranking
                     if refs[ref].get("evidence_link", {}).get("from") == node
                     and refs[ref]["evidence_link"]["relation"] == relation]
            if len(links) != 1:
                status = "ambiguous" if links else "missing"
                break
            path_refs.append(links[0])
            node = refs[links[0]]["evidence_link"]["to"]
            if node in visited:
                status = "invalid"
                break
            visited.add(node)
        if status != output_status:
            raise ValueError(f"Incorrect path observation: {case['id']}")
        if enabled and status != "complete" and (
                output["model_called"] or output["decision"] != "abstain" or output["citations"]
                or output.get("reason") != "incomplete_evidence_path"):
            raise ValueError(f"Incomplete path reached the generator or citations: {case['id']}")
    elif output_status is not None or output["model_called"] or output["decision"] != "abstain":
        raise ValueError(f"Unexpected response without evidence: {case['id']}")
    if output["model_called"] != isinstance(output.get("model_response"), str):
        raise ValueError(f"Unexpected raw model output: {case['id']}")
    if ordered and output["model_called"] and (output_status != "complete" or context != path_refs):
        raise ValueError(f"Model input differs from the verified path order: {case['id']}")
    repaired = output.get("citations_repaired", False)
    if type(repaired) is not bool or repair != ("citations_repaired" in output):
        raise ValueError(f"Invalid citation repair observation: {case['id']}")
    model_citations = None
    if repair and output["decision"] == "answer":
        if (output_status != "complete" or set(citations) != set(path_refs)
                or len(citations) != len(path_refs) or not set(path_refs) <= set(context)):
            raise ValueError(f"Returned citations do not match the verified path: {case['id']}")
        raw = json.loads(output["model_response"])
        if not isinstance(raw, dict):
            raise ValueError(f"Invalid model answer: {case['id']}")
        terminal = refs[path_refs[-1]]
        if (raw.get("value") != output["answer"]
                or output["answer"] != terminal["documented_symbol"]
                or output["answer"] != terminal["evidence_link"]["to"]):
            raise ValueError(f"Answer is not grounded in the terminal record: {case['id']}")
        if ordered:
            if raw.keys() != {"value"} or repaired:
                raise ValueError(f"Unexpected model citation for an ordered path: {case['id']}")
        else:
            indices = raw.get("citations")
            if (not isinstance(indices, list) or not indices
                    or any(type(index) is not int or not 1 <= index <= len(context) for index in indices)
                    or len(set(indices)) != len(indices)):
                raise ValueError(f"Invalid model citation numbers: {case['id']}")
            model_citations = {context[index - 1] for index in indices}
        if not ordered and (path_refs[-1] not in model_citations or repaired != (model_citations != set(path_refs))):
            raise ValueError(f"Incorrect citation repair attribution: {case['id']}")
    elif repaired:
        raise ValueError(f"Unexpected citation repair on a hold or denial: {case['id']}")
    required = {identity(ref) for ref in case["expected_sources"]} if case["decision"] == "answer" else set()
    invalid_json = intermediate_value = other_model_failure = False
    if output_status == "complete" and output["model_called"] and output["decision"] != "answer":
        try:
            proposed = json.loads(output["model_response"])
        except json.JSONDecodeError:
            invalid_json = True
        else:
            value = proposed.get("value") if isinstance(proposed, dict) else None
            intermediate_value = value == refs[path_refs[0]]["evidence_link"]["to"]
            other_model_failure = not intermediate_value
    return {
        "path_required_in_ranking": bool(required) and required <= set(ranking),
        "path_required_in_model_input": bool(required) and required <= set(context),
        "path_required_in_citations": bool(required) and required <= set(citations),
        "path_invalid_model_json": invalid_json,
        "path_intermediate_value": intermediate_value,
        "path_other_model_failure": other_model_failure,
        **({"path_model_citations_exact": bool(required) and required == model_citations,
            "path_citations_repaired": repaired} if repair else {}),
        "incomplete_path_held_without_model": (
            case["decision"] == "abstain" and output["decision"] == "abstain" and not output["model_called"]
        ),
    }


def validate_conditions(manifest, trials):
    conditions = manifest.get("conditions")
    if not isinstance(conditions, dict):
        raise ValueError("Run requires conditions for both arms")
    fields = ("corpus_sha256", "model_digest", "encoder", "retrieval_limit",
              "max_input_tokens", "max_output_tokens", "temperature", "seeds")
    if "edition_overlap_guard" in manifest:
        if type(manifest["edition_overlap_guard"]) is not bool or manifest.get("edition_series_scope") is not True:
            raise ValueError("Edition overlap comparison requires a boolean guard and series scope")
        fields += ("edition_limit",)
    validated = {}
    for arm in ARMS:
        config = conditions.get(arm)
        if not isinstance(config, dict) or any(field not in config for field in fields):
            raise ValueError(f"Incomplete run conditions for {arm}")
        for field in ("corpus_sha256", "model_digest"):
            if not isinstance(config[field], str) or not re.fullmatch(r"[0-9a-f]{64}", config[field]):
                raise ValueError(f"Invalid {field} SHA-256 for {arm}")
        if not isinstance(config["encoder"], str) or not config["encoder"].strip():
            raise ValueError(f"Missing encoder for {arm}")
        for field in (item for item in fields if item.endswith("_limit") or item.endswith("_tokens")):
            if type(config[field]) is not int or config[field] < 1:
                raise ValueError(f"Invalid {field} for {arm}")
        temperature = config["temperature"]
        if type(temperature) not in (int, float) or not math.isfinite(temperature) or temperature < 0:
            raise ValueError(f"Invalid temperature for {arm}")
        seeds = config["seeds"]
        if not isinstance(seeds, list) or len(seeds) != trials or any(type(seed) is not int for seed in seeds):
            raise ValueError(f"Expected one integer seed per trial for {arm}")
        validated[arm] = {field: config[field] for field in fields}

    mismatched = [field for field in fields if validated["sara"][field] != validated["rag"][field]]
    if mismatched:
        raise ValueError(f"Run conditions differ: {', '.join(mismatched)}")
    return validated["sara"]


def measurements(output, conditions, label):
    timing = {}
    for field in ("retrieval_ms", "total_ms"):
        value = output.get(field)
        if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
            raise ValueError(f"Missing or invalid {field}: {label}")
        timing[field] = value
    if timing["retrieval_ms"] > timing["total_ms"]:
        raise ValueError(f"Retrieval exceeds total time: {label}")

    called = output.get("model_called")
    if type(called) is not bool:
        raise ValueError(f"Missing or invalid model_called: {label}")
    tokens = {}
    for field in ("input_tokens", "output_tokens"):
        value = output.get(field)
        if type(value) is not int or value < 0 or (not called and value):
            raise ValueError(f"Missing or invalid {field}: {label}")
        if value > conditions[f"max_{field}"]:
            raise ValueError(f"Exceeded {field} budget: {label}")
        tokens[field] = value
    if len(output["ranked"]) > conditions["retrieval_limit"]:
        raise ValueError(f"Exceeded retrieval limit: {label}")
    if not called and output["model_input"]:
        raise ValueError(f"Model input logged without model dispatch: {label}")
    return {**timing, **tokens, "model_called": called}


def latency_summary(values):
    ordered = sorted(values)
    return {"p50": statistics.median(ordered), "p95": ordered[math.ceil(0.95 * len(ordered)) - 1]}



def summarize(samples):
    result = {"pairs": len(samples)}
    for arm in ARMS:
        scores = [row[arm]["scores"] for row in samples]
        observed = [row[arm]["measurements"] for row in samples]
        result[arm] = {}
        for field in scores[0]:
            eligible = [score[field] for score in scores if score[field] is not None]
            if field in {"recall_at_10", "ndcg_at_10"}:
                result[arm][field] = statistics.mean(eligible) if eligible else None
                result[arm]["ranking_metric_cases"] = len(eligible)
            else:
                result[arm][field] = sum(eligible)
        returned = result[arm]["returned_citations"]
        result[arm]["citation_precision"] = result[arm]["correct_citations"] / returned if returned else None
        result[arm]["measurements"] = {
            "queries_with_model_call": sum(row["model_called"] for row in observed),
            **{field: latency_summary([row[field] for row in observed])
               for field in ("retrieval_ms", "total_ms")},
            "tokens_per_1000_queries": {
                field: 1000 * statistics.mean(row[field] for row in observed)
                for field in ("input_tokens", "output_tokens")
            },
        }
    return result


def edition_failures(case, observations, scores, *, shared):
    expected = {identity(ref) for ref in case["expected_sources"]}
    input_refs = {identity(ref) for ref in observations["model_input"]
                  if not shared or ref["fixture_intent"] == case["intent"]}
    failed = not (scores["answer_correct"] and scores["citations_exact"])
    missing_from_ranking = failed and scores["recall_at_10"] not in (1, None)
    missing_from_input = failed and not missing_from_ranking and not expected <= input_refs
    return {
        "failed_missing_from_ranking": missing_from_ranking,
        "failed_missing_from_model_input": missing_from_input,
        "failed_with_expected_context": failed and not missing_from_ranking and not missing_from_input,
    }


def score_run(packet, digest, records, *, diagnostic=False, development_runs=()):
    cases = {case["id"]: case for case in packet["cases"]}
    if not cases or len(cases) != len(packet["cases"]):
        raise ValueError("The packet is empty or has duplicate case IDs")
    if any(case["split"] != "held-out" or case["language"] not in LANGUAGES for case in cases.values()):
        raise ValueError("Expected held-out cases in a supported language")
    if not diagnostic:
        validate_frozen_packet(packet, development_runs)

    if not records or records[0].get("packet_sha256") != digest:
        raise ValueError("Run does not match the frozen packet SHA-256")
    manifest = records[0]
    if manifest.get("diagnostic", False) is not diagnostic:
        raise ValueError("Run and scorer must agree on diagnostic mode")
    trials = manifest.get("trials")
    if type(trials) is not int or trials < 1:
        raise ValueError("Run requires a positive integer trials count")
    shared = manifest.get("shared_corpus", False)
    if type(shared) is not bool:
        raise ValueError("shared_corpus must be a boolean")
    context_policy = manifest.get("context_policy", "all-ranked")
    if not (context_policy == "all-ranked" or shared and context_policy in {"leading-group", "matched-group"}):
        raise ValueError("Invalid context policy")
    series_scope = manifest.get("edition_series_scope", False)
    if type(series_scope) is not bool or (series_scope and context_policy != "matched-group"):
        raise ValueError("Edition series scope requires the matched-group policy")
    conditions = validate_conditions(manifest, trials)
    path_guard = manifest.get("evidence_path_guard")
    citation_repair = manifest.get("evidence_path_citation_repair", False)
    ordered_path = manifest.get("evidence_path_ordered_prompt", False)
    has_paths = any("evidence_path" in case for case in cases.values())
    if has_paths and (type(path_guard) is not bool or shared or not diagnostic
                      or not all("evidence_path" in case for case in cases.values())):
        raise ValueError("Path scoring requires a valid per-case diagnostic manifest")
    if not has_paths and "evidence_path_guard" in manifest:
        raise ValueError("Unexpected path guard manifest")
    if type(citation_repair) is not bool or (citation_repair and path_guard is not True):
        raise ValueError("Citation repair requires an enabled path guard")
    if type(ordered_path) is not bool or (ordered_path and not citation_repair):
        raise ValueError("An ordered prompt requires citation repair")
    procedure_guard = manifest.get("procedure_conflict_guard", False)
    if type(procedure_guard) is not bool or (procedure_guard and (
        manifest.get("procedure_scope") is not True or context_policy != "matched-group"
        or "edition_limit" not in conditions
    )):
        raise ValueError("Procedure conflict guards require procedure scoping and a bounded lookup")
    pairs = {}
    phases = {}
    for row in records[1:]:
        case_id, trial = row["case_id"], row["trial"]
        if case_id not in cases or type(trial) is not int or not 1 <= trial <= trials:
            raise ValueError(f"Unexpected case or trial: {case_id}, {trial}")
        if (case_id, trial) in pairs:
            raise ValueError(f"Duplicate pair: {case_id}, {trial}")
        case = cases[case_id]
        edition_scope = row.get("edition_scope")
        if edition_scope is not None and (edition_scope != "series" or not series_scope):
            raise ValueError(f"Unexpected edition scope: {case_id}")
        for arm in ARMS:
            lookup = row[arm].get("lookup_procedure_id")
            if lookup is not None and (not procedure_guard or not isinstance(lookup, str) or not lookup or edition_scope):
                raise ValueError(f"Unexpected procedure lookup: {case_id}")
        pair = {
            arm: {
                "scores": score_case(case, row[arm], shared=shared, context_policy=context_policy,
                                     edition_series=edition_scope == "series", edition_limit=conditions.get("edition_limit"),
                                     procedure_lookup=row[arm].get("lookup_procedure_id"),
                                     requested_procedure=row.get("procedure_id")),
                "measurements": measurements(row[arm], conditions, f"{case_id}, {trial}, {arm}"),
            }
            for arm in ARMS
        }
        if has_paths:
            for arm in ARMS:
                pair[arm]["scores"].update(score_path(
                    case, row[arm], path_guard, repair=citation_repair, ordered=ordered_path))
        pairs[case_id, trial] = pair
        phase = edition_phase(case)
        if phase:
            phases.setdefault(phase, []).append({
                arm: {**pair[arm], "scores": {
                    **pair[arm]["scores"], **edition_failures(case, row[arm], pair[arm]["scores"], shared=shared),
                }}
                for arm in ARMS
            })
    if len(pairs) != len(cases) * trials:
        raise ValueError(f"Incomplete run: {len(pairs)} of {len(cases) * trials} pairs")

    grouped = {}
    slices = {}
    for case_id, trial in sorted(pairs):
        case = cases[case_id]
        grouped.setdefault((case["language"], case["scenario"]), []).append(pairs[case_id, trial])
        if diagnostic and case.get("diagnostic_slice"):
            slices.setdefault(case["diagnostic_slice"], []).append(pairs[case_id, trial])
    return {
        "packet_sha256": digest, "trials": trials, "diagnostic": diagnostic, "shared_corpus": shared,
        "context_policy": context_policy,
        "approved_cases": sum((case.get("human_review") or {}).get("decision") == "approve"
                              for case in cases.values()),
        "conditions": conditions,
        **({"evidence_path_guard": path_guard} if has_paths else {}),
        **({"evidence_path_citation_repair": True} if citation_repair else {}),
        **({"evidence_path_ordered_prompt": True} if ordered_path else {}),
        **summarize(list(pairs.values())),
        "by_language": {
            lang: summarize([value for (case_id, _), value in pairs.items() if cases[case_id]["language"] == lang])
            for lang in LANGUAGES if any(case["language"] == lang for case in cases.values())
        },
        "by_language_and_scenario": [
            {"language": lang, "scenario": scenario, **summarize(values)}
            for (lang, scenario), values in sorted(grouped.items())
        ],
        "by_edition_phase": {phase: summarize(phases[phase]) for phase in ("before", "on", "after") if phase in phases},
        "diagnostic_slices": {label: summarize(values) for label, values in sorted(slices.items())},
    }


def read_run(path):
    opener = gzip.open if path.suffix == ".gz" else open
    with opener(path, "rt", encoding="utf-8") as file:
        return [json.loads(line) for line in file if line.strip()]


def compare_path_runs(packet, digest, baseline, candidate):
    if not baseline or not candidate:
        raise ValueError("Both path runs are required")
    before, after = baseline[0], candidate[0]
    guard_comparison = (before.get("evidence_path_guard") is False and after.get("evidence_path_guard") is True
                        and {**before, "evidence_path_guard": True} == after)
    ordered_comparison = (before.get("evidence_path_citation_repair") is True
                          and not before.get("evidence_path_ordered_prompt")
                          and after.get("evidence_path_ordered_prompt") is True
                          and {**before, "evidence_path_ordered_prompt": True} == after)
    if not (guard_comparison or ordered_comparison):
        raise ValueError("Path comparison requires identical conditions except for the guard or ordered prompt")
    reports = [score_run(packet, digest, rows, diagnostic=True) for rows in (baseline, candidate)]
    for report in reports:
        for arm in ARMS:
            if any(report[arm]["forbidden_in_" + stage]
                   for stage in ("ranking", "edition_evidence", "model_input", "citations")):
                raise ValueError(f"Forbidden evidence in the {arm} comparison")
    return dict(zip(("before", "after"), reports))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("packet", type=Path)
    parser.add_argument("run", type=Path)
    parser.add_argument("--diagnostic", action="store_true")
    parser.add_argument("--path-baseline", type=Path, help="Compare with the same diagnostic before enabling the guard or ordered prompt")
    parser.add_argument("--development-run", action="append", default=[], type=Path,
                        help="Include an additional diagnostic log in the source isolation check")
    args = parser.parse_args()
    payload = args.packet.read_bytes()
    packet = json.loads(payload)
    digest = hashlib.sha256(payload).hexdigest()
    records = read_run(args.run)
    if args.path_baseline:
        if not args.diagnostic or args.development_run:
            parser.error("--path-baseline requires --diagnostic and cannot be combined with --development-run")
        result = compare_path_runs(packet, digest, read_run(args.path_baseline), records)
    else:
        result = score_run(packet, digest, records, diagnostic=args.diagnostic, development_runs=args.development_run)
    print(json.dumps(result, ensure_ascii=False, indent=2))
