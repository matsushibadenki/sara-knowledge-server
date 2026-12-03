"""Opt-in, local-only Graphiti arm for the frozen G2 manual fixture."""
import asyncio
from datetime import date, datetime, timezone
from hashlib import sha256
from importlib.metadata import version
import json
import math
import os
from pathlib import Path
import re
import subprocess
from time import perf_counter
from types import SimpleNamespace
import unicodedata
from urllib.parse import urlsplit

os.environ.setdefault("EMBEDDING_DIM", "256")
os.environ.setdefault("GRAPHITI_TELEMETRY_ENABLED", "false")

import httpx
from graphiti_core import Graphiti
from graphiti_core.cross_encoder.client import CrossEncoderClient
from graphiti_core.embedder.client import EmbedderClient
from graphiti_core.llm_client.config import LLMConfig
from graphiti_core.llm_client.openai_generic_client import OpenAIGenericClient
from graphiti_core.edges import EntityEdge
from graphiti_core.nodes import EntityNode, EpisodeType, EpisodicNode


class HashEncoder(EmbedderClient):
    """Same normalization, SHA256 buckets and width as char-ngram-hash/1."""

    async def create(self, input_data):
        text = input_data if isinstance(input_data, str) else " ".join(input_data)
        points = re.sub(r"\s+", " ", unicodedata.normalize("NFKC", text).lower())
        vector = [0.0] * 256
        for start in range(len(points)):
            for width in range(1, min(3, len(points) - start) + 1):
                gram = points[start:start + width]
                if any(unicodedata.category(char)[0] in "LNM" for char in gram):
                    digest = sha256(gram.encode()).digest()
                    vector[digest[0]] += -1 if digest[1] & 1 else 1
        norm = math.sqrt(sum(value * value for value in vector))
        return [value / norm for value in vector] if norm else vector

    async def create_batch(self, items):
        return [await self.create(item) for item in items]


class NoRemoteReranker(CrossEncoderClient):
    async def rank(self, query, passages):
        raise RuntimeError("This run requires Graphiti's local RRF search")


def emit(data):
    print(json.dumps(data, ensure_ascii=False), flush=True)


class OllamaExtractionTransport:
    def __init__(self, http, bounded):
        self.http = http
        self.bounded = bounded
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self.create))

    async def create(self, *, model, messages, temperature, max_tokens, response_format):
        started = perf_counter()
        schema = response_format.get("json_schema", {}).get("schema", "json")
        name = response_format.get("json_schema", {}).get("name")
        budget = min(max_tokens, 512)
        if self.bounded and name == "ExtractedEntities":
            schema["properties"]["extracted_entities"]["maxItems"] = 6
            entity = schema["$defs"]["ExtractedEntity"]["properties"]
            entity["episode_indices"].update(minItems=1, maxItems=1, items={"const": 0})
            messages = [*messages, {"role": "user", "content":
                "Return only distinct relevant entities, at most six. This is a single episode; each episode_indices must be [0]."}]
        emit({"extraction_start": name, "max_output": budget})
        response = await self.http.post("/api/chat", json={
            "model": model, "messages": messages, "format": schema, "stream": False,
            "keep_alive": "10m",
            "options": {"temperature": temperature, "seed": 42, "num_ctx": 8192, "num_predict": budget},
        })
        response.raise_for_status()
        payload = response.json()
        emit({"extraction_complete": name, "wall_ms": (perf_counter() - started) * 1000,
              "prompt_tokens": payload.get("prompt_eval_count"), "output_tokens": payload.get("eval_count"),
              "done_reason": payload.get("done_reason")})
        return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=payload["message"]["content"]))])


def eligible(doc, day):
    _, _, _, _, start, *tail = doc
    until = tail[0] if tail else None
    state = tail[1] if len(tail) > 1 else None
    try:
        date.fromisoformat(start)
    except ValueError:
        return False
    return not state and start <= day and (not until or day < until)


async def measure_lifecycle(graph, group, editions):
    day = datetime(2024, 10, 1, tzinfo=timezone.utc)
    question = "PostgreSQL parallel backup directory format"
    events = []

    async def set_active(episode):
        # An application-owned policy record governs what can be cited.
        # Graphiti graph history and extracted edges remain intact.
        await graph.driver.execute_query(
            "MERGE (p:G2SourcePolicy {group_id:$group}) SET p.episode=$episode",
            group=group, episode=episode,
        )

    async def extract(doc):
        name, url, title, text, *_ = doc
        result = await asyncio.wait_for(graph.add_episode(
            name=name, episode_body=title + "\n" + text, source_description=url,
            reference_time=day, source=EpisodeType.text, group_id=group,
        ), timeout=180)
        return result.episode.uuid

    async def lookup(authorized):
        if not authorized:
            return None
        edges = await graph.search(question, group_ids=[group], num_results=30)
        rows, _, _ = await graph.driver.execute_query(
            "MATCH (p:G2SourcePolicy {group_id:$group}) RETURN p.episode AS active", group=group,
        )
        active = rows[0]["active"]
        return [active] if active and any(
            active in edge.episodes and (not edge.valid_at or edge.valid_at <= day)
            and (not edge.invalid_at or day < edge.invalid_at) for edge in edges
        ) else []

    async def check(phase, expected, since=None):
        started = perf_counter()
        result = await lookup(True)
        completed = perf_counter()
        if result != expected or await lookup(False) is not None:
            raise AssertionError(f"Unexpected evidence in {phase}: {result!r}")
        events.append({"phase": phase, "arm": "graphiti", "evidence": len(result),
                       "lookup_ms": (completed - started) * 1000,
                       "mutation_plus_lookup_ms": (completed - since) * 1000 if since is not None else None})

    original = await extract(editions[0])
    await set_active(original)
    await check("initial", [original])
    corrected = perf_counter()
    await set_active(None)
    await check("old-pin-excluded", [], corrected)
    replacement = await extract(editions[1])
    await set_active(replacement)
    await check("replacement-visible", [replacement], corrected)
    withdrawn = perf_counter()
    await set_active(None)
    await check("withdrawn", [], withdrawn)
    emit({"lifecycle": {"events": events, "forbidden_results": 0, "policy": "application-owned Neo4j record"}})


async def main():
    root = Path(__file__).resolve().parent.parent
    fixture = json.loads(subprocess.check_output([
        "bun", "-e",
        "import {manuals,questions} from './apps/api/tests/support/g2-manual-corpus.js';"
        "console.log(JSON.stringify({manuals,questions}));",
    ], cwd=root, text=True))
    endpoint = os.getenv("SARA_EVAL_OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
    backend = os.getenv("SARA_EVAL_NEO4J_URL", "bolt://127.0.0.1:17687")
    if any(urlsplit(url).hostname not in ("127.0.0.1", "localhost", "::1") for url in (endpoint, backend)):
        raise ValueError("Only isolated local endpoints are supported")
    model = "lfm3-omni:latest"
    group = os.environ["SARA_EVAL_GRAPH_GROUP"]
    mode = os.getenv("SARA_EVAL_GRAPH_INGEST", "native")
    if mode not in ("native", "preconstructed"):
        raise ValueError("Invalid Graphiti ingestion mode")
    probe = os.getenv("SARA_EVAL_GRAPH_PROBE") == "1"
    if probe and mode != "native":
        raise ValueError("Probe mode requires standard extraction")
    bounded = os.getenv("SARA_EVAL_GRAPH_BOUNDED_ENTITIES", "1") == "1"
    async with httpx.AsyncClient(base_url=endpoint, timeout=10, trust_env=False) as metadata_http:
        tags = await metadata_http.get("/api/tags")
        tags.raise_for_status()
        digest = next((item["digest"] for item in tags.json()["models"] if item["name"] == model), None)
        if not digest:
            raise ValueError(f"Model unavailable: {model}")
    corpus = json.dumps([fixture["manuals"], fixture["questions"]], ensure_ascii=False, separators=(",", ":"))
    emit({"mode": mode, "graphiti": version("graphiti-core"), "group": group, "encoder": "char-ngram-hash/1",
          "model": model, "digest": digest, "corpus_sha256": sha256(corpus.encode()).hexdigest(),
          "bounded_entities": bounded, "probe": probe})
    extraction_http = httpx.AsyncClient(base_url=endpoint, timeout=60, trust_env=False)
    client = OpenAIGenericClient(LLMConfig(
        api_key="local-only", base_url=endpoint + "/v1", model=model,
        small_model=model, temperature=0, max_tokens=512,
    ), client=OllamaExtractionTransport(extraction_http, bounded), max_tokens=512)
    graph = Graphiti(backend, "", "", llm_client=client, embedder=HashEncoder(), cross_encoder=NoRemoteReranker())
    docs = {}
    try:
        await graph.build_indices_and_constraints()
        if os.getenv("SARA_EVAL_GRAPH_LIFECYCLE") == "1":
            if mode != "native" or probe:
                raise ValueError("Lifecycle requires native extraction without probe mode")
            await measure_lifecycle(graph, group, fixture["manuals"][:2])
            return
        for doc in fixture["manuals"]:
            name, url, title, text, start, *_ = doc
            try:
                reference = datetime.fromisoformat(start).replace(tzinfo=timezone.utc)
            except ValueError:
                reference = datetime(2024, 1, 1, tzinfo=timezone.utc)
            started = perf_counter()
            if mode == "native":
                try:
                    response = await asyncio.wait_for(graph.add_episode(
                        name=name, episode_body=title + "\n" + text, source_description=url,
                        reference_time=reference, source=EpisodeType.text, group_id=group,
                    ), timeout=180)
                except (asyncio.TimeoutError, httpx.TimeoutException):
                    emit({"native_timeout": name, "request_deadline_seconds": 60, "episode_deadline_seconds": 180})
                    raise
                episode, edge_count = response.episode, len(response.edges)
            else:
                # Diagnostic arm: index one deterministic edge per existing source
                # passage. Native entity extraction/deduplication is measured separately.
                now = datetime.now(timezone.utc)
                episode = EpisodicNode(name=name, group_id=group, created_at=now,
                    source=EpisodeType.text, source_description=url, content=text, valid_at=reference)
                manual = EntityNode(name=title, group_id=group, created_at=now, summary="")
                passage = EntityNode(name="Passage " + name, group_id=group, created_at=now, summary="")
                edge = EntityEdge(name="DOCUMENTS", fact=title + "\n" + text, group_id=group, created_at=now,
                    source_node_uuid=manual.uuid, target_node_uuid=passage.uuid,
                    episodes=[episode.uuid], valid_at=reference)
                for node in (manual, passage):
                    await node.generate_name_embedding(graph.embedder)
                    await node.save(graph.driver)
                await episode.save(graph.driver)
                await edge.generate_embedding(graph.embedder)
                await edge.save(graph.driver)
                edge_count = 1
            docs[episode.uuid] = doc
            emit({"document": name, "edges": edge_count, "ingest_ms": (perf_counter() - started) * 1000})
            if probe:
                return

        async with httpx.AsyncClient(base_url=endpoint, timeout=120, trust_env=False) as model_http:
            for name, day, target, gold, texts in fixture["questions"]:
                instant = datetime.fromisoformat(day).replace(tzinfo=timezone.utc)
                for locale, question in zip(("ja", "en", "zh-CN"), texts):
                    started = perf_counter()
                    found = []
                    if name != "restricted":
                        edges = await graph.search(question, group_ids=[group], num_results=30)
                        for edge in edges:
                            if (edge.valid_at and edge.valid_at > instant) or (edge.invalid_at and edge.invalid_at <= instant):
                                continue
                            for episode in edge.episodes:
                                doc = docs.get(episode)
                                if doc and eligible(doc, day) and doc not in found:
                                    found.append(doc)
                    retrieval_ms = (perf_counter() - started) * 1000
                    top = found[:3]
                    answer = citation = None
                    input_tokens = output_tokens = 0
                    if top:
                        prompt = (
                            "Return JSON value (copy the exact command or option from the evidence) and citation "
                            "(1-based source number). If unsupported, use ABSTAIN and citation 0.\n"
                            f"Question: {question}\n" + "\n".join(f"{i}. {doc[3]}" for i, doc in enumerate(top, 1))
                        )
                        result = await model_http.post("/api/generate", json={
                            "model": model, "prompt": prompt, "stream": False, "keep_alive": "10m",
                            "options": {"temperature": 0, "seed": 42, "num_ctx": 2048, "num_predict": 96},
                            "format": {"type": "object", "required": ["value", "citation"],
                                       "properties": {"value": {"type": "string"}, "citation": {"type": "integer"}}},
                        })
                        result.raise_for_status()
                        payload = result.json()
                        raw = json.loads(payload["response"])
                        value, index = raw.get("value"), raw.get("citation")
                        if (
                            type(index) is int and 1 <= index <= len(top)
                            and isinstance(value, str) and value
                            and value != "ABSTAIN" and value in top[index - 1][3]
                        ):
                            answer, citation = value, top[index - 1][0]
                        input_tokens = payload.get("prompt_eval_count", 0)
                        output_tokens = payload.get("eval_count", 0)
                    ranks = [doc[0] for doc in found[:10]]
                    emit({"case": name, "locale": locale, "target": target, "ranks": ranks,
                          "answer": answer, "citation": citation, "correct": answer == gold and citation == target,
                          "input_tokens": input_tokens, "output_tokens": output_tokens,
                          "retrieval_ms": retrieval_ms, "wall_ms": (perf_counter() - started) * 1000})
    finally:
        await extraction_http.aclose()
        await graph.close()


if __name__ == "__main__":
    asyncio.run(main())
