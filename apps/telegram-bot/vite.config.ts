import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: ["src/main.ts"],
    platform: "node",
    sourcemap: true,
    deps: { alwaysBundle: [/^@tuntas\//u], onlyBundle: [/^@tuntas\//u] },
  },
});
