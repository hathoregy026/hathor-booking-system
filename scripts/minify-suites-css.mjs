/* The iframe needs its styles synchronously before measuring the text. Keep
 * their cascade and timing intact and only minify static CSS at build time. */
import ts from "typescript";
import { transformSync } from "esbuild";

export default function minifySuitesCss(source) {
  const file = ts.createSourceFile(this.resourcePath, source, ts.ScriptTarget.Latest);
  const fragments = new Map();
  const edits = [];
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement) || !(statement.declarationList.flags & ts.NodeFlags.Const)) continue;
    for (const { name, initializer } of statement.declarationList.declarations) {
      if (!ts.isIdentifier(name) || !initializer) continue;
      let css;
      if (ts.isNoSubstitutionTemplateLiteral(initializer)) {
        css = initializer.text;
        fragments.set(name.text, css);
      } else if (ts.isTemplateExpression(initializer)) {
        // Only resolve plain references to earlier literal constants in this file.
        // Never evaluate source expressions or transform runtime/CMS values.
        const spans = initializer.templateSpans;
        if (!spans.every(({ expression }) => ts.isIdentifier(expression) && fragments.has(expression.text))) continue;
        css = initializer.head.text + spans.map(({ expression, literal }) =>
          fragments.get(expression.text) + literal.text).join("");
      } else continue;
      if (!name.text.endsWith("_CSS")) continue;
      const { code } = transformSync(css, { loader: "css", minifyWhitespace: true });
      edits.push([initializer.getStart(file), initializer.end, JSON.stringify(code.trim())]);
    }
  }
  for (const [start, end, value] of edits.reverse()) {
    source = source.slice(0, start) + value + source.slice(end);
  }
  return source;
}
