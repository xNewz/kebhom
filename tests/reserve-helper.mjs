import ts from "typescript";
import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export function loadFinanceModule(file) {
  const exports = {};
  const source = readFileSync(
    new URL("../src/lib/" + file + ".ts", import.meta.url),
    "utf8",
  );
  compileFunction(
    ts.transpile(source, {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    }),
    ["require", "exports"],
  )((name) => require("../src/" + name.slice(2) + ".ts"), exports);
  return exports;
}
export const reserveModule = loadFinanceModule("reserve");
