# SnapDrama — Architecture Plans

Living architecture documentation for SnapDrama, an AI-native microdrama production system.

**Author perspective:** Bootstrap-aware AI Systems Architect — optimizing for survivability, consistency, modularity, and operational discipline over sophistication.

---

## Reading Order

| # | Doc | Concern |
|---|-----|---------|
| 00 | [Overview](00_overview.md) | System map, principles, current state assessment |
| 01 | [Pipeline Architecture](01_pipeline_architecture.md) | Stage contracts, data flow, queue topology |
| 02 | [Consistency Systems](02_consistency_systems.md) | Character locks, grid prompting, prompt fingerprints |
| 03 | [Caching Strategy](03_caching_strategy.md) | Multi-tier cache, idempotency keys, regeneration economics |
| 04 | [Provider Adapters](04_provider_adapters.md) | Abstraction layer for LLM/image/video/voice providers |
| 05 | [Prompt Versioning](05_prompt_versioning.md) | Prompts as code, registry, A/B testing, rollback |
| 06 | [Cost Economics](06_cost_economics.md) | Cost tracking, scene/episode economics, budget guards |
| 07 | [Failure Recovery](07_failure_recovery.md) | Retry, fallback chains, dead-letter, graceful degradation |
| 08 | [Storage Schema](08_storage_schema.md) | Normalized DB schema + R2 object layout |
| 09 | [Publishing & Analytics](09_publishing_analytics.md) | Publish loop, signal feedback, RAG memory |

---

## Core Principles (Drives All Decisions)

1. **Prompts are code** — versioned, tested, rollback-able
2. **Cache aggressively** — never regenerate expensive assets without reason
3. **Track economics early** — cost per scene, episode, regeneration waste
4. **Design for provider instability** — adapters, fallback chains
5. **Graceful degradation** — system survives degraded quality / low budget
6. **Production cadence > occasional perfection** — consistent publishing wins

---

## How to Use This

- **Architects:** read 00 → 01 → 02 first. Rest are reference.
- **Implementers:** check the relevant doc before starting any task. Each doc has a "Backlog" section with concrete checklist items.
- **Reviewers:** cross-reference proposed PRs against the relevant doc's contracts and principles.

Update docs as architecture evolves — these are living documents, not specs frozen in time.
