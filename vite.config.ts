import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const tauriConf = JSON.parse(
  readFileSync(new URL("./src-tauri/tauri.conf.json", import.meta.url), "utf8")
) as { version: string };

export default defineConfig({
  clearScreen: false,
  define: {
    __APP_VERSION__: JSON.stringify(tauriConf.version),
  },
  build: {
    // WebView2 on Windows 10/11 is Chromium-based; keep a conservative target
    target: ["chrome90"],
    assetsInlineLimit: 0,
  },
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**", "**/dist/**"],
    },
  },
});