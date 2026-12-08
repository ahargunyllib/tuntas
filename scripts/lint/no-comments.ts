import { definePlugin, defineRule } from "vite-plus/lint/plugins";

const TOOL_DIRECTIVE =
  /^\s*(?:@ts-expect-error|(?:oxlint|eslint)-(?:disable|enable)|@vitest-environment|\/\s*<reference\s)/u;

const noComments = defineRule({
  meta: {
    type: "suggestion",
    docs: { description: "Ban code comments other than tool directives." },
    messages: {
      noComments:
        "Code comments are not allowed. Name the code so it explains itself, or move the reason to an ADR, GLOSSARY.md, or an issue (docs/agents/comments.md).",
    },
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!TOOL_DIRECTIVE.test(comment.value)) {
            context.report({ node: comment, messageId: "noComments" });
          }
        }
      },
    };
  },
});

export default definePlugin({
  meta: { name: "tuntas" },
  rules: { "no-comments": noComments },
});
