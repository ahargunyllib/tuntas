import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // The router plugin generates src/routeTree.gen.ts, so it runs before react().
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
  ],
  resolve: { tsconfigPaths: true },
  server: {
    // Same origin as in production, where a reverse proxy sends /rpc to the server.
    proxy: { "/rpc": "http://localhost:3000" },
  },
});
