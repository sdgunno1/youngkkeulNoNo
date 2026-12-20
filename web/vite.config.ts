// 영끌노노 화면 빌드 설정
// - 결과물은 ../docs 로(자료 폴더 docs/data 는 지우지 않음)
// - __VWORLD_KEY__ 같은 자리표시는 빌드 때 채움: 키는 환경변수, 기준일은 build.py가 쓴 pipeline/build_vars.json
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
function tokens(): Record<string, string> {
  const f = path.join(root, "pipeline", "build_vars.json");
  const v = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf-8")) : {};
  const fb = path.join(root, "pipeline", "feedback_url.txt");
  return {
    __VWORLD_KEY__: process.env.VWORLD_KEY ?? "",
    __REGASOF__: v.REGASOF ?? "",
    __SCHDT__: v.SCHDT ?? "",
    __FEEDBACK_URL__: fs.existsSync(fb) ? fs.readFileSync(fb, "utf-8").trim() : "",
  };
}
const fill = (s: string, t: Record<string, string>) => Object.entries(t).reduce((a, [k, v]) => a.split(k).join(v), s);

function placeholders(): Plugin {
  const t = tokens();
  return {
    name: "yn-placeholders",
    transform(code, id) {
      if (id.includes("/src/") && /__(VWORLD_KEY|REGASOF|SCHDT|FEEDBACK_URL)__/.test(code)) return { code: fill(code, t), map: null };
    },
    transformIndexHtml: (html) => fill(html, t),
  };
}
function cleanAssets(): Plugin {
  return {
    name: "yn-clean-assets",
    apply: "build",
    buildStart() {
      fs.rmSync(path.join(root, "docs", "assets"), { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), placeholders(), cleanAssets()],
  publicDir: false,
  build: { outDir: "../docs", emptyOutDir: false, assetsDir: "assets", sourcemap: false },
  server: { port: 5173 },
});
