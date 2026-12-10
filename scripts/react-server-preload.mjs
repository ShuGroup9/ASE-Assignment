/**
 * @file scripts/react-server-preload.mjs
 * @description Preloaded (`--import`) by scripts that run server code outside Next.
 *              Points `next/navigation` at its react-server build.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { createRequire, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const serverNavigation = pathToFileURL(require.resolve("next/dist/client/components/navigation.react-server.js")).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/navigation") return { url: serverNavigation, format: "commonjs", shortCircuit: true };
    return nextResolve(specifier, context);
  },
});
