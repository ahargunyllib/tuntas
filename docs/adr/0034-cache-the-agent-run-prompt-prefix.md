# ADR-034: Cache the stable prefix of the Agent run prompt

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

- Every Agent run sends the Business's tools, the rules, and its knowledge to Claude Haiku 5.5 (ADR-023), then the Customer's Messages. A run with a tool call sends all of it again on its next step (ADR-021).
- That stable part is about 3,700 to 4,100 tokens for a Simulated Business: the tool definitions are larger than the rules and knowledge together. It was paid at the full input price on every step.
- Production and `vp run evaluate` share one OpenRouter key with a small monthly limit (ADR-033).
- Anthropic caches a prompt prefix up to a `cache_control` breakpoint: a write costs 1.25× the input price and a read 0.1×, for 5 minutes after the last use. Claude Haiku 5.5 caches prefixes of 512 tokens or more. Anthropic renders tools, then the system prompt, then the messages.

## Decision

- **One cache breakpoint at the end of the system prompt.** The instructions go to the model as a system message with `providerOptions.openrouter.cacheControl: { type: "ephemeral" }`. `@openrouter/ai-sdk-provider` sends it to OpenRouter as `cache_control` on that system content block, so the cached prefix is the tools, the rules, and the knowledge.
- **The Customer's Messages and tool results stay after the breakpoint**, uncached.
- **The prefix stays byte-stable**: it holds no time, ID, or Customer data. Tools come sorted by name, and knowledge in creation order. What changes it is the Business's tools, rules, or knowledge, and whether the Customer is verified (ADR-024), which changes the tools offered and the verification rules. So a Business has up to two cached prefixes at a time.
- **The evaluation report records `cacheReadTokens` and `cacheWriteTokens` per run**, next to input and output tokens.

## Reasons

Measured with `vp run evaluate --business Tagihin` on 2026-12-11, `--concurrency 1`:

| Scenario | Without cache | First run with cache | Later runs with cache |
| --- | --- | --- | --- |
| `invoice-stuck-in-draft` (verified, 2 steps with a tool) | $0.00128 a reply, read 0 | $0.00119: writes 4,062 tokens in step 1, reads them in step 2 | $0.00050 to $0.00059 a reply, reads 8,124 tokens |
| `pro-price-yearly` (not verified, 1 step) | $0.00047, read 0 | $0.00057: writes 3,723 tokens | $0.00014, reads 3,723 tokens |

- **A run with a tool call always gains**: its second step reads what the first wrote. A warm run costs about half as much.
- **A one-step run gains when another run for the same Business and verification state starts within 5 minutes.** When none does, it pays about 20% more for the write. In an evaluation almost every run is warm.
- **The cache doesn't change what the AI decides.** The model receives the same tokens. `invoice-stuck-in-draft` passed 2 of 5 runs with the cache and 2 of 5 without: the failures are the AI escalating after a correct answer, as in #126.

## Alternatives considered

- **Automatic caching** (a top-level `cache_control`, which OpenRouter's provider exposes as a model setting): it puts the breakpoint after the last message. Every one-step run would pay the write premium on the Customer's Messages too, and the next run of another Conversation would not read the shared prefix.
- **A second breakpoint after the messages, for the tool loop:** the second step would also read the first step's messages, but those are a few hundred tokens. One breakpoint keeps the request simple.
- **The 1-hour TTL:** a write costs 2× instead of 1.25×. It pays off only for a Business with runs 5 to 60 minutes apart; the Simulated Businesses don't show that.
- **Sending less knowledge** (#107): knowledge is a smaller part of the prefix than the tools, and the cache already lowers its cost.
