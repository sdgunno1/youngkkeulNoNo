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

/** iOS 16.4 전 아이폰은 뒤돌아보기 정규식((?<= (?<!)이 하나만 있어도 앱 전체가 안 뜬다. 번들에 있으면 빌드를 멈춤 */
function oldIphone(): Plugin {
  return {
    name: "yn-old-iphone",
    apply: "build",
    generateBundle(_, out) {
      for (const [f, c] of Object.entries(out)) {
        const m = c.type === "chunk" ? /\(\?<[=!].{0,40}/.exec(c.code) : null;
        if (m) this.error(`${f}: 옛 아이폰에서 앱이 안 뜨는 정규식이 있음 → ${m[0]}`);
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), placeholders(), cleanAssets(), oldIphone()],
  publicDir: false,
  build: { outDir: "../docs", emptyOutDir: false, assetsDir: "assets", sourcemap: false },
  server: { port: 5173 },
});
