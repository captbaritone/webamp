import typescript from "@rollup/plugin-typescript";
import json from "@rollup/plugin-json";
import commonjs from "@rollup/plugin-commonjs";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import postcss from "rollup-plugin-postcss";
import terser from "@rollup/plugin-terser";
import { visualizer } from "rollup-plugin-visualizer";
import replace from "@rollup/plugin-replace";
import postcssOptimizeDataUriPngs from "./postcss-optimize-data-uri-pngs.mjs";
import atImport from "postcss-import";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export function getPlugins({ minify, outputFile }) {
  const plugins = [
    replace({
      // Ensure we don't use the dev build of React
      values: { "process.env.NODE_ENV": JSON.stringify("production") },
      preventAssignment: true,
    }),
    stripInlineSuffix(),
    trimDependencies(),
    // https://rollupjs.org/troubleshooting/#warning-treating-module-as-external-dependency
    // TODO: We could offer a version which does not inline React/React-DOM
    nodeResolve({
      browser: true,
      preferBuiltins: false,
      // Skip deep resolution for better performance
      dedupe: ["react", "react-dom"],
    }),
    typescript({
      compilerOptions: {
        jsx: "react-jsx",
        module: "esnext",
        declaration: false,
        declarationDir: undefined,
        outDir: "./tsBuilt",
      },
    }),
    json(),
    postcss({
      inject: false,
      plugins: [atImport, postcssOptimizeDataUriPngs],
    }),
    // Required because React still ships as CJS
    commonjs(),
    minify
      ? terser({
          compress: {
            // eslint-disable-next-line camelcase
            drop_console: true,
            // eslint-disable-next-line camelcase
            drop_debugger: true,
            // eslint-disable-next-line camelcase
            pure_funcs: ["console.log", "console.debug"],
            passes: 2,
          },
          mangle: {
            safari10: true,
          },
          format: {
            comments: false,
          },
        })
      : null,
    // Generate a report so we can see how our bundle size is spent
    visualizer({ filename: `./${outputFile}.html` }),
  ].filter(Boolean);

  return plugins;
}

// Vite expects `?inline` for CSS imports that we don't want to be auto
// injected. This hack strips that suffix here in Rollup for the library build.
function stripInlineSuffix() {
  return {
    name: "strip-inline-suffix",
    resolveId(source, importer) {
      if (source.includes("?inline")) {
        // Remove the `?inline` part from the import path
        const cleanedSource = source.replace("?inline", "");

        // Resolve the cleaned source to an absolute path
        const resolvedPath = path.resolve(
          path.dirname(importer),
          cleanedSource
        );

        return resolvedPath; // Return the absolute path
      }

      return null; // Return null to let other plugins handle the path if not modified
    },
  };
}

// Leaves out the parts of our dependencies which Webamp does not use, and which
// can not be tree-shaken.
function trimDependencies() {
  const emptyId = "\0empty";
  return {
    name: "trim-dependencies",
    resolveId(source, importer) {
      // JSZip's prebuilt browser bundle can't be trimmed, so use its modules.
      if (source === "jszip") {
        return path.join(
          path.dirname(require.resolve("jszip/package.json")),
          "lib/index.js"
        );
      }
      if (importer != null && /[\\/]jszip[\\/]lib[\\/]/.test(importer)) {
        // We only read zip files, so the code for compressing is not needed.
        if (source === "pako") {
          return this.resolve("pako/lib/inflate.js", importer);
        }
        // Only used to offer Node streams. JSZip handles it being unavailable.
        if (source === "readable-stream") {
          return emptyId;
        }
      }
      return null;
    },
    load(id) {
      if (id === emptyId) {
        return "export default {};";
      }
      return null;
    },
  };
}
