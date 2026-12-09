# @tuntas/simulation

The three Simulated Businesses of `docs/product.md` (Section 4): Rumah Rapi, Tagihin, and Klinik Sehat Sentosa. Each has a folder in `src/businesses/` with:

- `knowledge.md`: its Knowledge document, in Indonesian.
- `business.ts`: its name, fixed IDs, and Test scenarios. `src/schema.ts` validates them when the package loads.

`vp run db:seed` upserts the Businesses and their Knowledge documents by those fixed IDs, so running it again updates them instead of adding duplicates. Run it on local databases only.

A Test scenario ends with a Customer Message and expects a reply or an Escalation. A reply lists the facts it must state, and either decision can list facts it must not state. Each fact matches when any of its regular expressions matches, ignoring case. Until the AI has tools, a scenario that needs a live lookup expects an Escalation.
