import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: {
    dedupe: ["react", "react-dom", "three"],
    alias: {
      "~": fileURLToPath(new URL("./src", import.meta.url)),
      "@/src": fileURLToPath(new URL("../src", import.meta.url)),
      three: fileURLToPath(new URL("./node_modules/three", import.meta.url)),
    },
  },
  server: { fs: { allow: [".."] } },
  plugins: [tanstackStart(), react()],
});
