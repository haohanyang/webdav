import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In dev, proxy the WebDAV endpoint and runtime config to the Go server.
const goServer = "http://localhost:8080";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/dav": goServer,
      "/config.json": goServer,
    },
  },
});
