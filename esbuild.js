import("esbuild")
  .then(({ build }) =>
    build({
      entryPoints: ["src/extension.ts"],
      outfile: "dist/extension.js",
      bundle: true,
      external: ["vscode"],
      platform: "node",
      target: "node20",
      sourcemap: true,
    }),
  )
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
