import modulePkg from "node:module";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const PROJECT_ROOT = path.resolve(import.meta.dirname, "..");

function tryResolveTs(candidateBase) {
  for (const candidate of [
    candidateBase,
    `${candidateBase}.ts`,
    `${candidateBase}.tsx`,
    path.join(candidateBase, "index.ts"),
    path.join(candidateBase, "index.tsx"),
  ]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return pathToFileURL(candidate).href;
    }
  }
  return null;
}

if (typeof modulePkg.registerHooks === "function") {
  modulePkg.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const mapped = tryResolveTs(path.join(PROJECT_ROOT, "src", specifier.slice(2)));
        if (mapped) return { shortCircuit: true, url: mapped };
      }
      if (
        (specifier.startsWith("./") || specifier.startsWith("../")) &&
        context.parentURL?.startsWith("file:")
      ) {
        const parentDir = path.dirname(
          new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1")
        );
        const mapped = tryResolveTs(path.resolve(parentDir, specifier));
        if (mapped) return { shortCircuit: true, url: mapped };
      }
      return nextResolve(specifier, context);
    },
  });
} else {
  modulePkg.register("./ts-loader.mjs", import.meta.url);
}
