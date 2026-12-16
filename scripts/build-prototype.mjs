// Junta o build do protótipo num HTML só (prototipo/rk-creators-prototipo.html), pronto para publicar.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const html = readFileSync("dist/prototype/prototype.html", "utf8");
const styles = [...html.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0]);
const scripts = [...html.matchAll(/<script[^>]*>[\s\S]*?<\/script>/g)].map((m) => m[0]);
if (!scripts.length) throw new Error("build do protótipo sem script");

const out = [
  "<title>RK Creators</title>",
  '<meta name="claude:search" content="Protótipo clicável da RK Creators, plataforma de agência de creators UGC. Dá para navegar como agência, marca ou creator: campanhas, aprovação de vídeos, pagamentos, vendas por cupom e gestão das comunidades do WhatsApp. Painel roxo-escuro com destaque coral, dados de exemplo e um simulador de eventos.">',
  '<meta name="claude:viewport-fit-sides" content="cover">',
  '<link rel="preconnect" href="https://fonts.googleapis.com">',
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap">',
  ...styles,
  '<div id="root"></div>',
  ...scripts,
].join("\n");

mkdirSync("prototipo", { recursive: true });
writeFileSync("prototipo/rk-creators-prototipo.html", out);
console.log(`prototipo/rk-creators-prototipo.html · ${(out.length / 1024 / 1024).toFixed(2)} MB`);
