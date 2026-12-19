# Stage 4: local model candidate and synthetic evaluation readiness

YEL-BRAIN-003, 021, 024–029. Independent offline preparation; no install, download, model invocation, provider activation or deployment.

## Candidate shortlist (reviewed 2026-11-29)

* First small-model pilot candidate: Qwen/Qwen2.5-1.5B-Instruct-GGUF, Q4_K_M variant. Upstream repository declares Apache-2.0: https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/main/LICENSE . Exact immutable revision, binary hash, model card, notices, tokenizer/template, runtime build and dependency licenses still require local artifact review. Not a claim that the entire Qwen family has that license.
* Secondary comparison: meta-llama/Llama-3.2-1B-Instruct, Llama 3.2 Community License: https://huggingface.co/meta-llama/Llama-3.2-1B-Instruct . Not Apache/MIT; license terms, attribution, acceptable-use obligations and quantization artifact provenance require separate review. No model access requested or terms accepted.
* FAISS optional: https://github.com/facebookresearch/faiss/blob/main/LICENSE (upstream MIT). Keep FTS5 baseline; pin an exact release and dependencies, test deletion, persistence, recall and no external transfer before enabling.
* MLflow optional: https://github.com/mlflow/mlflow/blob/master/LICENSE.txt (upstream Apache-2.0). Pin exact release and dependencies; local-only aggregate metrics; no hosted tracking, credentials, payloads, traces, telemetry or automatic artifacts. Standard-library JSON metrics are sufficient for this pilot.

Candidate names are not approved runtime selections. Upstream license review does not establish permission for the private research corpus.

## Local hardware and security gates

On the owner machine, measure architecture, RAM available, free encrypted disk, sustained CPU/GPU memory, token throughput, peak memory and context size using synthetic inputs only. A 1.5B model at ideal 4-bit weight density requires roughly 0.75 GB just for weights; actual quantized files, KV cache, context and runtime overhead add to that. No Mac or OCI hardware measured. Start one request at a time, short bounded context, no remote endpoints, no downloads during execution, no model-selected commands, no training, no tools, no environment secrets, no network, no private mounts. Pin artifact checksum and exact runtime dependencies, independently test OS isolation, timeouts, output size and no egress. Do not assume model configuration flags enforce OS security. No cost guarantees beyond zero paid requests in this increment.

## Offline scorer

The existing 50-question fictional dataset is a public seed, not a hidden or human-reviewed evaluation. Its exact bytes are pinned to SHA-256 `ba31286198c0887c02d0288a2fc7866145f314bc2858243adf6a0fe51e71d6b7`; changes fail closed rather than silently revising labels. `candidate_inputs()` projects only document ID/page/text and opaque question ID/question; deterministic hashed IDs and sorted order remove the direct A/U ID and alternating-order labels. Original IDs remain available through explicit `candidate_inputs(legacy_ids=True)` for historical replay, not candidate evaluation. The scorer accepts either complete or partial single-namespace response batches and rejects mixed/unknown IDs, recording the namespace. The public fixture and obvious future-period question pattern remain available, so this is not a blind holdout or evidence of model leakage resistance. Do not provide the scorer, fixture labels or evaluation outcomes to a candidate during an actual blind evaluation. Each candidate response is a raw JSON string containing decision (answer or abstain), answer (exact expected string or null), citations (one document_id/page/quote object for answer; empty for abstain). No extra fields or executable instructions. Score via:

    python -m research.brain_benchmark --responses /private/path/synthetic-responses.json

The scorer reports exact answer accuracy (correct answers / 25 answerable), citation support (exact correct answers with matching source/page/quote / all answer attempts), and correct abstention (correct abstentions / 25 unanswerable). Missing and invalid outputs cannot count as correct abstentions. Zero answer attempts yields undefined citation support. Proposed thresholds: 95%, 98%, 95%, complete valid outputs. These thresholds are not release approval. Unit tests use an oracle and always-abstain baseline plus malformed, unsupported and fabricated citations; no actual model measured. Leakage, cost, latency, true semantic support and production readiness are explicitly unmeasured. Follow up with human-reviewed blind questions, stale/withdrawn evidence, multi-hop/contradictory sources, adversarial prompts and synthetic canaries; report resource measurements and leakage separately. Never use the oracle as a model benchmark result.

Require merged and validated ingestion, parser containment, citation and evidence delivery components, OS sandboxing, local KAE owner smoke test, actual artifact license/hash review and explicit approval before real private data use. No OCI copy or deployment.
