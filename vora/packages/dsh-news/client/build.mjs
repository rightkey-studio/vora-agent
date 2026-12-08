import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import postcss from "postcss";
export async function newsCss() {
  const base = dirname(import.meta.filename),
    source = await readFile(resolve(base, "app.css"), "utf8");
  const compiler = await compile(source, { base, onDependency() {} });
  const scanner = new Scanner({
    sources: [{ base, pattern: "**/*.{tsx,ts}", negated: false }],
  });
  const sheet = postcss.parse(compiler.build(scanner.scan()));
  sheet.walkRules((rule) => {
    rule.selector = rule.selector
      .replace(/:root|:host\b|\bhtml\b|\bbody\b/g, ":scope")
      .replace(/^\[data-theme="dark"\]$/, ':scope[data-theme="dark"]');
  });
  sheet.walkDecls((decl) => {
    decl.value = decl.value.replace(/dvh\b/g, "cqh");
  });
  sheet.walkAtRules("media", (rule) => {
    if (/(?:min-width|max-width|\bwidth\s*[<>=])/.test(rule.params)) {
      rule.name = "container";
      rule.params = "news " + rule.params;
    }
  });
  const globals = [];
  sheet.walkAtRules("property", (rule) => {
    globals.push(rule.toString());
    rule.remove();
  });
  return (
    globals.join("\n") +
    "\n.dsh-news-root{container:news / size;isolation:isolate;position:relative;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;transform:translateZ(0)}.dsh-news-root .news-frame{container:news / size;box-sizing:border-box;height:100%}.dsh-news-root .news-scroll{height:100%;overflow:auto;overscroll-behavior:contain}\n@scope (.dsh-news-root){\n" +
    sheet.toString() +
    "\n}"
  );
}
