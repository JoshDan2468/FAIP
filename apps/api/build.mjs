import { build } from "esbuild";
import { readFile } from "node:fs/promises";
const manifest = JSON.parse(await readFile(new URL("./package.json", import.meta.url), "utf8"));
await build({
  entryPoints: ["src/server.ts"],
  outfile: "dist/server.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  sourcemap: true,
  define: { __FAIP_API_VERSION__: JSON.stringify(manifest.version) },
  // Bundle workspace source contracts; ordinary runtime dependencies stay external.
  external: Object.keys(manifest.dependencies).filter((name) => name !== "@faip/contracts"),
});
