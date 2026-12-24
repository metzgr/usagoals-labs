import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readdirSync } from "node:fs";
import path from "path";

const ARTWORK_MODULE_ID = "virtual:artwork-manifest";
const RESOLVED_ARTWORK_MODULE_ID = `\0${ARTWORK_MODULE_ID}`;
const artworkDirectory = path.resolve(__dirname, "public/artwork");
const supportedArtworkExtensions = new Set([".avif", ".gif", ".jpeg", ".jpg", ".png", ".webp"]);

function getArtworkUrls() {
  return readdirSync(artworkDirectory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() && supportedArtworkExtensions.has(path.extname(entry.name).toLowerCase())
    )
    .map((entry) => `/artwork/${encodeURIComponent(entry.name)}`);
}

function artworkManifestPlugin(): Plugin {
  return {
    name: "apex-artwork-manifest",
    resolveId(id: string) {
      return id === ARTWORK_MODULE_ID ? RESOLVED_ARTWORK_MODULE_ID : undefined;
    },
    load(id: string) {
      if (id !== RESOLVED_ARTWORK_MODULE_ID) return undefined;
      return `export default ${JSON.stringify(getArtworkUrls())};`;
    },
    configureServer(server) {
      server.watcher.add(artworkDirectory);
    },
    handleHotUpdate({ file, server }) {
      if (path.dirname(file) !== artworkDirectory) return;

      const artworkModule = server.moduleGraph.getModuleById(RESOLVED_ARTWORK_MODULE_ID);
      if (artworkModule) server.moduleGraph.invalidateModule(artworkModule);
      server.ws.send({ type: "full-reload" });
      return [];
    },
  };
}

export default defineConfig({
  plugins: [artworkManifestPlugin(), react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 3000,
    proxy: {
      "/api/": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
});
