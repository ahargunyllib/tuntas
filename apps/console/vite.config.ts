import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [react()],
  server: {
    // Same origin as in production, where a reverse proxy sends /rpc to the server.
    proxy: { "/rpc": "http://localhost:3000" },
  },
});
