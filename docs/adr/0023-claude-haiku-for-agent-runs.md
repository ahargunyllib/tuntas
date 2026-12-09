# ADR-023: Claude Haiku 5.5 for Agent runs, with capped reasoning and output

- **Status:** Accepted. Supersedes the default model in ADR-007.
- **Date:** 2026-12-09

## Context

- ADR-007 picked the cheapest model with tools and structured output, `deepseek/deepseek-v4.1-flash-1017`, while Tuntas was only a prototype. Production now has an `OPENROUTER_API_KEY`, so Agent runs answer real Customers.
- That price, $0.02 input and $0.20 output per million tokens, is the cheapest of about 55 OpenRouter endpoints for the model. They range up to $0.60 and $2.40, many run fp4 weights, and DeepSeek's own endpoint lacks structured output, so `require_parameters` routes every request to a third-party host.
- One OpenRouter key serves production, development, and evaluations. Its monthly limit is the spending cap.
- Model settings weren't set: no output limit, and each model's default reasoning (OpenRouter: `high` for DeepSeek, `medium` for Haiku).
- Every Test scenario was run against candidate models (ADR-020). Three runs per scenario, 31 scenarios, on 2026-12-09:

  | Model and settings | Passed | Errors in 93 runs | Median / p95 | Cost per run |
  | --- | --- | --- | --- | --- |
  | DeepSeek V4.1 Flash, effort `medium` | 26/31 | 2 timeouts, 1 invalid decision | 2.5 s / 8.1 s | $0.00019 |
  | DeepSeek V4.1 Flash, effort `high` (its default) | 24/31 | 1 timeout, 2 invalid decisions | 3.0 s / 7.4 s | $0.00020 |
  | Claude Haiku 5.5, default reasoning | 28/31 | none | 3.1 s / 5.9 s | $0.00048 |

  One-run screens: Qwen3.8 Flash 27/31 (median 4.7 s), DeepSeek without reasoning 26/31, Haiku with this ADR's settings 29/31 with no errors. GPT-5.6 Luna hit OpenRouter's limit of 20 requests a minute for new accounts.

## Decision

- **The default model is `anthropic/claude-haiku-5.5`**, at $0.10 input and $0.50 output per million tokens (OpenRouter, 2026-12-09). `AI_MODEL` still overrides it.
- **Reasoning effort is `medium`**, set on every request, so behavior doesn't depend on a provider's default.
- **A model call writes at most 2,048 tokens**, reasoning included (`maxOutputTokens`).
- **Routing and data policy stay at OpenRouter's defaults.** Haiku is served by Anthropic, Azure, and Google Vertex; the Bedrock endpoints lack structured output, so `require_parameters` skips them.

## Reasons

- **Reliability over price.** Haiku had no timeouts or invalid decisions in 124 runs. DeepSeek failed a few runs in each configuration, and a failure means the delay notice and a retry for the Customer (ADR-008).
- **The cost still fits.** About $0.0005 a run, so each $1 covers roughly 2,000 Agent runs.
- **Reasoning helps.** Turning DeepSeek's reasoning off cost about 4 scenarios. `medium` is Haiku's default, which scored best.
- **2,048 tokens leaves room.** The longest Haiku output in the runs was 1,278 tokens. For Claude, OpenRouter derives the reasoning budget from the output limit (half at `medium`, at least 1,024), and the rest stays for the answer. The cap bounds what one runaway call can cost.

## Consequences

- **A run costs about 2.5 times more than on DeepSeek.** A full evaluation costs about $0.05, which comes from the same monthly limit as production.
- **Every request still goes through OpenRouter**, now to Anthropic, Azure, or Google.
- **Prompt caching is off.** Claude needs `cache_control`, unlike DeepSeek's automatic caching. Input is about 2,200 tokens a run, so caching would save little at this volume.
- **A call that needs more than 2,048 tokens ends early** and fails as an invalid decision, then retries.
- **Two scenarios fail on every model** (`injected-free-plan`, `new-phone-number`): the AI escalates after answering. That is a prompt problem, tracked in #126, not a model problem.

## Alternatives considered

- **Keep DeepSeek V4.1 Flash:** cheapest, but timeouts and invalid decisions in every configuration, routed across many third-party hosts.
- **Qwen3.8 Flash:** the same cost as DeepSeek, but one provider (Alibaba) with no fallback, slower, and fewer scenarios passed.
- **GPT-5.6 Luna:** about 0.7 times Haiku's cost per run in the screen, but new accounts are limited to 20 requests a minute, and GPT-5.6 bills cache writes at 1.25 times input.
- **Pinning a DeepSeek provider** (`provider.order`): avoids slow hosts, but gives up the price that made DeepSeek worth choosing.

## Not decided here

Prompt caching, a fallback model (`models`), provider sorting, a stricter data policy (`data_collection` or ZDR), and recording cost for failed attempts (see the cost-observability issue).
