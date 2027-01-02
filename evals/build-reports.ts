import { build } from "vite";

// Each HTML file embeds one classic script. Neither needs a server or shared chunks.
for (const name of ["report", "review"]) {
  await build({
    configFile: false,
    envDir: false,
    publicDir: false,
    build: {
      // dist also holds the CLI and the other page's bundle.
      emptyOutDir: false,
      target: "es2024",
      lib: {
        entry: `web/${name}.ts`,
        name,
        formats: ["iife"],
        fileName: () => `${name}.browser.js`,
      },
    },
  });
}
