# @tuntas/simulation

The three Simulated Businesses of `docs/product.md` (Section 4): Rumah Rapi, Tagihin, and Klinik Sehat Sentosa. Each has a folder in `src/businesses/` with:

- `knowledge.md`: its Knowledge document, in Indonesian.
- `business.ts`: its name, fixed IDs, and Test scenarios. `src/schema.ts` validates them when the package loads.

`vp run db:seed` upserts the Businesses and their Knowledge documents by those fixed IDs, so running it again updates them instead of adding duplicates. Run it on local databases only.

A Test scenario ends with a Customer Message and expects a reply or an Escalation. A reply lists the facts it must state, and either decision can list facts it must not state. Each fact matches when any of its regular expressions matches, ignoring case. Until the AI has tools, a scenario that needs a live lookup expects an Escalation.

`vp run evaluate` runs the scenarios against the real model ([ADR-020](../../docs/adr/0020-evaluate-agent-runs-with-fixed-checks.md)):

```bash
OPENROUTER_API_KEY=... vp run evaluate                     # every scenario, 3 runs each
OPENROUTER_API_KEY=... vp run evaluate --business Tagihin --repeat 1
OPENROUTER_API_KEY=... vp run evaluate --compare latest    # list what changed since the last report
```

`AI_MODEL` picks another OpenRouter model, and `--concurrency` sets how many model calls run at once (default 4).
