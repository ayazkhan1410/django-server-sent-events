import { defineConfig } from "vite";

// Proxy /api to Django so the browser sees one origin: no CORS setup,
// and cookies (session, CSRF) are sent with EventSource and fetch.
export default defineConfig({
  server: {
    proxy: {
      "/api": {
        target: process.env.API_URL || "http://127.0.0.1:8000",
        changeOrigin: true,
      },
    },
  },
});
