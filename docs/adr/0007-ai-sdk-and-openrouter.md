# ADR-007: Vercel AI SDK with OpenRouter

- **Status:** Accepted. The default model is superseded by ADR-023.
- **Date:** 2026-12-08

## Context

- The AI answers customers from the business's knowledge, decides when to escalate, and later calls business tools (docs/product.md). It needs tool calling and structured output.
- Tuntas is a prototype. Cost matters more than answer quality for now, and the model will change as I compare them.
- The code must not depend on one model provider.
- Zod is the schema library (ADR-004).

## Decision

- **Vercel AI SDK 7 (`ai`)** is the only way the server calls a model: `generateText` with tools, and `Output.object` with a Zod schema for structured output.
- **OpenRouter is the provider**, through `@openrouter/ai-sdk-provider`, with one API key.
- **The model is configuration.** `AI_MODEL` holds an OpenRouter model ID.
- **The default is the cheapest model that supports tools and structured output:** `deepseek/deepseek-v4.1-flash-1017`, at $0.02 input and $0.20 output per million tokens (OpenRouter, 2026-12-08).
- **Requests require the provider to support every parameter** (`provider.require_parameters`), so OpenRouter never routes to a provider that would drop structured output or tools.
- **Only one module creates the provider.** The rest of the server depends on the AI SDK's `LanguageModel`, not on OpenRouter.

## Reasons

- **Provider-agnostic at two levels.** OpenRouter reaches most models with one key. The AI SDK also lets the server leave OpenRouter for a direct provider by changing one module.
- **Comparing models is a configuration change**, which the test scenarios of the simulated businesses need (docs/product.md, Section 8).
- **The AI SDK covers the agent's needs:** a tool loop with step limits, tool approval, structured output validated with Zod, and retries.
- **The cheapest model is enough to build and test the flow.** A stronger model is one environment variable away.

## Consequences

- **Provider-specific features sit behind the abstraction.** Prompt caching, reasoning settings, and refusals differ by model and only reach the server through `providerOptions` and `providerMetadata`.
- **Behavior changes with the model.** A model switch needs the test scenarios rerun.
- **Every request goes through OpenRouter**, which adds a hop, a fee on credits, and one more company that sees customer messages.
- **The AI SDK moves fast.** Major versions came in July 2025, December 2025, and June 2026, so upgrades will come.

## Alternatives considered

- **Anthropic SDK directly:** full access to caching, effort, and refusal handling, but tied to one provider.
- **OpenAI SDK against OpenRouter's OpenAI-compatible API:** provider-agnostic through OpenRouter alone, but tool loops and structured output are written by hand, and leaving OpenRouter means a rewrite.
- **Free models (`:free`):** no cost, but rate limits and availability make the flow unreliable to test.
- **Hosted agent services, such as Claude Managed Agents:** the provider runs the loop, which ties Tuntas to that provider and hides the loop this project is meant to teach.

## Not decided here

The agent loop (ADR-008), how the prompt is built, evaluation tooling, and tracing of model calls.
