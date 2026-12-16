import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Protótipo clicável: a plataforma real + o mesmo núcleo (core/) rodando no navegador, num único HTML
export default defineConfig({
  root: "web",
  plugins: [react(), tailwindcss(), viteSingleFile()],
  build: { outDir: "../dist/prototype", emptyOutDir: true, rollupOptions: { input: "web/prototype.html" } },
});
