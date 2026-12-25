// Prints what SAITAMA says word for word the same each time, a stop at a time, each line with the name of its recording:
//   node tools/voice/lines.mjs
// The lines are in the site's own TypeScript, so Node is shown how to run it as it stands: "@/x" means the repo's root,
// imports carry no extension, and TypeScript, which the site has anyway, turns each file into JavaScript.
import { existsSync, readFileSync, statSync } from "node:fs"
import { createRequire, registerHooks } from "node:module"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const ROOT = resolve(import.meta.dirname, "../..")
const ts = createRequire(import.meta.url)("typescript")
const asFile = (p) => [p, `${p}.ts`, `${p}.tsx`, join(p, "index.ts")].find((f) => existsSync(f) && statSync(f).isFile())

registerHooks({
  resolve(name, context, next) {
    const path = name.startsWith("@/") ? join(ROOT, name.slice(2)) : name.startsWith(".") ? resolve(dirname(fileURLToPath(context.parentURL)), name) : null
    const file = path && asFile(path)
    return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(name, context)
  },
  load(url, context, next) {
    if (!/^file:.*\.tsx?$/.test(url)) return next(url, context)
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    })
    return { format: "module", source: outputText, shortCircuit: true }
  },
})

const { LINES } = await import("@/components/site/crew/stops")
const { keyOf, plain } = await import("@/components/avatar/lines")
console.log(JSON.stringify(LINES.map((stop) => stop.map((line) => ({ key: keyOf(line), line: plain(line) }))), null, 1))
