import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: ["src/main.ts"],
    platform: "node",
    sourcemap: true,
    // Workspace packages export TypeScript sources, so they go into the bundle (ADR-002).
    // Everything else stays external: a dependency a workspace package pulls in must be
    // listed in this app's package.json, or the build fails.
    deps: { alwaysBundle: [/^@tuntas\//u], onlyBundle: [/^@tuntas\//u] },
  },
});
