import { defineConfig } from "vite";

// Proxy /api to Django so the browser sees one origin: no CORS setup,
// and cookies (session, CSRF) are sent with EventSource and fetch.
export default defineConfig({
  server: {
    proxy: {
      "/api": {
        target: process.env.API_URL || "http://127.0.0.1:8000",
        changeOrigin: true,
        // When Django restarts mid-stream, end the browser's stream too.
        // Otherwise EventSource sits on a dead connection and never
        // reconnects (you'd have to refresh the page).
        configure: (proxy) => {
          proxy.on("proxyRes", (proxyRes, req, res) => {
            proxyRes.on("close", () => {
              if (!proxyRes.complete) res.end();
            });
          });
        },
      },
    },
  },
});
