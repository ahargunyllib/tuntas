import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: ["src/main.ts", "src/instrumentation.ts"],
    platform: "node",
    sourcemap: true,
    deps: { alwaysBundle: [/^@tuntas\//u], onlyBundle: [/^@tuntas\//u] },
  },
});
