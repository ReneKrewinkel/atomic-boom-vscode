import esbuild from "esbuild";

await esbuild.build({
  bundle: true,
  entryPoints: ["src/extension.ts"],
  external: ["vscode"],
  format: "cjs",
  minify: process.argv.includes("--production"),
  outfile: "dist/extension.js",
  platform: "node",
  sourcemap: true,
  target: "node18",
});
