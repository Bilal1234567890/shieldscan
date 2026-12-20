import type { ExplainedLine } from "@/lib/explain/types";

export const MAX_EXPLAIN_LINES = 500;

interface LineLesson {
  explanation: string;
  example: string;
  analogy: string;
  webUse: string;
  purpose: string;
  whyExample: string;
}

interface ImportRef {
  name: string;
  from: string;
  line: number;
}

interface TagEvent {
  kind: "open" | "close" | "self";
  name: string;
  line: number;
  endLine: number;
  openLine?: number;
  closeLine?: number;
  snippet: string;
}

interface FileContext {
  lines: string[];
  imports: ImportRef[];
  defined: Map<string, number>;
  tagsByLine: Map<number, TagEvent[]>;
  spans: TagEvent[];
}

const VOID_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const TAG_ROLES: Record<string, string> = {
  a: "link",
  article: "article block",
  aside: "side panel",
  button: "button",
  dd: "description value",
  div: "layout box",
  dl: "description list",
  dt: "description label",
  footer: "page footer",
  form: "form",
  fragment: "fragment wrapper",
  h1: "main heading",
  h2: "section heading",
  h3: "subheading",
  header: "page header",
  img: "image",
  input: "form field",
  label: "form label",
  li: "list item",
  main: "main content area",
  nav: "navigation menu",
  ol: "numbered list",
  option: "dropdown option",
  p: "paragraph",
  section: "page section",
  select: "dropdown",
  span: "inline text wrapper",
  table: "table",
  textarea: "multi-line text box",
  ul: "list",
};

function languageHint(filePath: string, code: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".tsx") || lower.endsWith(".jsx")) return "React / JSX";
  if (lower.endsWith(".ts")) return "TypeScript";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "JavaScript";
  if (lower.endsWith(".py")) return "Python";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "HTML";
  if (lower.endsWith(".css") || lower.endsWith(".scss")) return "CSS";
  if (lower.endsWith(".json")) return "JSON";
  if (lower.endsWith(".sql")) return "SQL";
  if (code.includes("function ") || code.includes("const ") || code.includes("export ")) {
    return "JavaScript-like";
  }
  if (code.includes("def ") || code.includes("import ")) return "Python-like";
  return "source code";
}

function shouldScanTags(filePath: string, code: string): boolean {
  const lower = filePath.toLowerCase();
  if (/\.(html?|xml|svg|vue|jsx|tsx)$/.test(lower)) return true;
  if (/\.(js|ts|mjs|cjs)$/.test(lower)) return /<\/?[A-Za-z]/.test(code);
  return /<\/[A-Za-z]/.test(code) || /<[A-Z][\w.]*/.test(code);
}

function clip(text: string, max = 88): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

function tagLabel(name: string): string {
  return name === "fragment" ? "<>" : `<${name}>`;
}

function closeLabel(name: string): string {
  return name === "fragment" ? "</>" : `</${name}>`;
}

function tagRole(name: string): string {
  if (TAG_ROLES[name]) return TAG_ROLES[name]!;
  if (/^[A-Z]/.test(name)) return `${name} component`;
  return `${name} element`;
}

function withArticle(phrase: string): string {
  return /^[aeiou]/i.test(phrase) ? `an ${phrase}` : `a ${phrase}`;
}

function attrValue(source: string, attr: string): string | undefined {
  const match = source.match(new RegExp(`\\b${attr}\\s*=\\s*(?:\\{([^}]+)\\}|["']([^"']+)["'])`));
  return (match?.[1] ?? match?.[2])?.trim();
}

function visibleText(source: string): string | undefined {
  const match = source.match(/>([^<>{]+)</);
  const text = match?.[1]?.trim();
  return text || undefined;
}

function lineNumberAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i += 1) {
    if (source[i] === "\n") line += 1;
  }
  return line;
}

function prevSignificant(source: string, index: number): string {
  for (let i = index - 1; i >= 0; i -= 1) {
    const char = source[i]!;
    if (char === " " || char === "\t" || char === "\n" || char === "\r") continue;
    return char;
  }
  return "";
}

function skipQuoted(source: string, start: number, quote: string): number {
  let i = start + 1;
  while (i < source.length) {
    if (source[i] === "\\") {
      i += 2;
      continue;
    }
    if (source[i] === quote) return i + 1;
    i += 1;
  }
  return source.length;
}

function skipTemplate(source: string, start: number): number {
  let i = start + 1;
  while (i < source.length) {
    if (source[i] === "\\") {
      i += 2;
      continue;
    }
    if (source[i] === "`") return i + 1;
    if (source[i] === "$" && source[i + 1] === "{") {
      i = skipBraces(source, i + 1);
      continue;
    }
    i += 1;
  }
  return source.length;
}

function skipBraces(source: string, start: number): number {
  let i = start + 1;
  let depth = 1;
  while (i < source.length && depth > 0) {
    const char = source[i]!;
    if (char === "'" || char === '"') {
      i = skipQuoted(source, i, char);
      continue;
    }
    if (char === "`") {
      i = skipTemplate(source, i);
      continue;
    }
    if (char === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (char === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i = Math.min(source.length, i + 2);
      continue;
    }
    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;
    i += 1;
  }
  return i;
}

function nextSignificant(source: string, index: number): string {
  for (let i = index; i < source.length; i += 1) {
    const char = source[i]!;
    if (char === " " || char === "\t" || char === "\n" || char === "\r") continue;
    return char;
  }
  return "";
}

const TYPE_NAMES = new Set([
  "any",
  "bigint",
  "boolean",
  "never",
  "null",
  "number",
  "object",
  "string",
  "symbol",
  "undefined",
  "unknown",
  "void",
]);

function looksLikeTypeArgument(source: string, index: number): boolean {
  const prev = prevSignificant(source, index);
  if (!prev || !/[A-Za-z0-9_$]/.test(prev)) return false;
  if (source[index + 1] === "/" || source[index + 1] === ">") return false;

  const parsed = readTagName(source, index);
  if (!parsed) return false;

  let i = parsed.next;
  let depth = 1;
  let sawJsxSyntax = false;
  let sawComma = false;
  while (i < source.length && depth > 0) {
    const char = source[i]!;
    if (char === "'" || char === '"') {
      sawJsxSyntax = true;
      i = skipQuoted(source, i, char);
      continue;
    }
    if (char === "=" || char === "{" || char === "/") sawJsxSyntax = true;
    if (char === "," && depth === 1) sawComma = true;
    if (char === "<") depth += 1;
    if (char === ">") depth -= 1;
    i += 1;
  }
  if (sawJsxSyntax) return false;
  if (sawComma || TYPE_NAMES.has(parsed.name)) return true;

  const after = nextSignificant(source, i);
  if (!after) return parsed.name !== parsed.name.toLowerCase();
  if (/[=,;)\]|&>.]/.test(after) || after === "(") return true;
  if (parsed.name === parsed.name.toLowerCase() && TAG_ROLES[parsed.name]) return false;
  return parsed.name !== parsed.name.toLowerCase();
}

function isJsxTagStart(source: string, index: number): boolean {
  const next = source[index + 1] ?? "";
  if (next === ">") return true;
  if (next === "/") {
    const after = source[index + 2] ?? "";
    return after === ">" || /[A-Za-z]/.test(after);
  }
  if (!/[A-Za-z]/.test(next)) return false;
  return !looksLikeTypeArgument(source, index);
}

function readTagName(source: string, start: number): { name: string; next: number } | null {
  if (source.startsWith("<>", start)) return { name: "fragment", next: start + 2 };
  if (source.startsWith("</>", start)) return { name: "fragment", next: start + 3 };
  const close = source[start + 1] === "/";
  const nameStart = close ? start + 2 : start + 1;
  const match = source.slice(nameStart).match(/^[A-Za-z][\w.-]*/);
  if (!match) return null;
  return { name: match[0], next: nameStart + match[0].length };
}

function skipTypeArgs(source: string, start: number): number {
  if (source[start] !== "<") return start;
  let i = start + 1;
  let depth = 1;
  while (i < source.length && depth > 0) {
    const char = source[i]!;
    if (char === "'" || char === '"') {
      i = skipQuoted(source, i, char);
      continue;
    }
    if (char === "<") depth += 1;
    if (char === ">") depth -= 1;
    i += 1;
  }
  return i;
}

function scanOpenTagEnd(
  source: string,
  start: number,
): { end: number; selfClosing: boolean } | null {
  let i = start;
  while (i < source.length) {
    const char = source[i]!;
    if (char === "'" || char === '"') {
      i = skipQuoted(source, i, char);
      continue;
    }
    if (char === "`") {
      i = skipTemplate(source, i);
      continue;
    }
    if (char === "{") {
      i = skipBraces(source, i);
      continue;
    }
    if (char === "/" && source[i + 1] === ">") {
      return { end: i + 2, selfClosing: true };
    }
    if (char === ">") {
      return { end: i + 1, selfClosing: false };
    }
    i += 1;
  }
  return null;
}

function collectImports(lines: string[]): ImportRef[] {
  const imports: ImportRef[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    let code = lines[i]!.trim();
    const startLine = i + 1;
    const isJsImport = /^import\s/.test(code);
    const isPyImport = /^from\s+\S+\s+import\s+/.test(code) || /^import\s+\w+/.test(code);
    if (!isJsImport && !isPyImport) continue;

    while (
      i + 1 < lines.length &&
      !/from\s+['"][^'"]+['"]/.test(code) &&
      !/^import\s+['"][^'"]+['"]/.test(code) &&
      !/^from\s+\S+\s+import\s+.+/.test(code) &&
      !code.includes(";")
    ) {
      i += 1;
      code += ` ${lines[i]!.trim()}`;
    }

    const sideEffect = code.match(/^import\s+['"]([^'"]+)['"]/);
    if (sideEffect) continue;

    const named = code.match(/^import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]/);
    if (named) {
      named[1]!.split(",").forEach((part) => {
        const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()?.trim();
        if (name) imports.push({ name, from: named[2]!, line: startLine });
      });
      continue;
    }

    const mixed = code.match(
      /^import\s+(?:type\s+)?(\w+)\s*,\s*\{([^}]+)\}\s+from\s+['"]([^'"]+)['"]/,
    );
    if (mixed) {
      imports.push({ name: mixed[1]!, from: mixed[3]!, line: startLine });
      mixed[2]!.split(",").forEach((part) => {
        const name = part.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()?.trim();
        if (name) imports.push({ name, from: mixed[3]!, line: startLine });
      });
      continue;
    }

    const def = code.match(/^import\s+(?:type\s+)?(\w+)\s+from\s+['"]([^'"]+)['"]/);
    if (def) {
      imports.push({ name: def[1]!, from: def[2]!, line: startLine });
      continue;
    }

    const star = code.match(/^import\s+\*\s+as\s+(\w+)\s+from\s+['"]([^'"]+)['"]/);
    if (star) {
      imports.push({ name: star[1]!, from: star[2]!, line: startLine });
      continue;
    }

    const py = code.match(/^from\s+(\S+)\s+import\s+(.+)$/);
    if (py) {
      py[2]!.split(",").forEach((part) => {
        const name = part.trim().split(/\s+as\s+/).pop()?.trim();
        if (name) imports.push({ name, from: py[1]!, line: startLine });
      });
      continue;
    }

    const pyImport = code.match(/^import\s+(\w+)/);
    if (pyImport && !code.includes(" from ")) {
      imports.push({ name: pyImport[1]!, from: pyImport[1]!, line: startLine });
    }
  }

  return imports;
}

function collectDefined(lines: string[]): Map<string, number> {
  const defined = new Map<string, number>();
  lines.forEach((raw, index) => {
    const code = raw.trim();
    const line = index + 1;
    const fn = code.match(/(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|def|class)\s+(\w+)/);
    if (fn) defined.set(fn[1]!, line);
    const assigned = code.match(/(?:export\s+)?(?:const|let|var)\s+(\w+)/);
    if (assigned) defined.set(assigned[1]!, line);
    const destructure = code.match(/(?:const|let|var)\s+\{([^}]+)\}/);
    if (destructure) {
      destructure[1]!.split(",").forEach((part) => {
        const name = part.trim().split(":")[0]?.trim();
        if (name) defined.set(name, line);
      });
    }
    const state = code.match(/\[\s*(\w+)\s*,\s*(\w+)\s*\]\s*=\s*useState/);
    if (state) {
      defined.set(state[1]!, line);
      defined.set(state[2]!, line);
    }
  });
  return defined;
}

function collectTags(source: string): {
  tagsByLine: Map<number, TagEvent[]>;
  spans: TagEvent[];
} {
  const tagsByLine = new Map<number, TagEvent[]>();
  const spans: TagEvent[] = [];
  const stack: TagEvent[] = [];

  const push = (event: TagEvent) => {
    spans.push(event);
    const list = tagsByLine.get(event.line) ?? [];
    list.push(event);
    tagsByLine.set(event.line, list);
  };

  let i = 0;
  while (i < source.length) {
    const char = source[i]!;

    if (char === "'" || char === '"') {
      i = skipQuoted(source, i, char);
      continue;
    }
    if (char === "`") {
      i = skipTemplate(source, i);
      continue;
    }
    if (char === "/" && source[i + 1] === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (char === "/" && source[i + 1] === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i = Math.min(source.length, i + 2);
      continue;
    }
    if (char === "<" && source.startsWith("<!--", i)) {
      const end = source.indexOf("-->", i + 4);
      i = end === -1 ? source.length : end + 3;
      continue;
    }

    if (char !== "<" || !isJsxTagStart(source, i)) {
      i += 1;
      continue;
    }

    const parsed = readTagName(source, i);
    if (!parsed) {
      i += 1;
      continue;
    }

    const startLine = lineNumberAt(source, i);
    const snippetLine = source.split("\n")[startLine - 1] ?? "";

    if (source.startsWith("<>", i)) {
      const event: TagEvent = {
        kind: "open",
        name: "fragment",
        line: startLine,
        endLine: startLine,
        snippet: clip(snippetLine),
      };
      stack.push(event);
      push(event);
      i += 2;
      continue;
    }

    if (source.startsWith("</>", i) || source[i + 1] === "/") {
      let end = parsed.next;
      if (!source.startsWith("</>", i)) {
        while (end < source.length && source[end] !== ">") end += 1;
        if (source[end] === ">") end += 1;
      }
      let openLine: number | undefined;
      let openEvent: TagEvent | undefined;
      for (let s = stack.length - 1; s >= 0; s -= 1) {
        if (stack[s]?.name === parsed.name) {
          openEvent = stack[s];
          openLine = openEvent!.line;
          stack.splice(s, 1);
          break;
        }
      }
      const closeEvent: TagEvent = {
        kind: "close",
        name: parsed.name,
        line: startLine,
        endLine: lineNumberAt(source, Math.max(i, end - 1)),
        openLine,
        snippet: clip(snippetLine),
      };
      if (openEvent) openEvent.closeLine = startLine;
      push(closeEvent);
      i = end;
      continue;
    }

    let cursor = parsed.next;
    if (parsed.name !== "fragment") cursor = skipTypeArgs(source, cursor);
    const scanned = scanOpenTagEnd(source, cursor);
    if (!scanned) {
      i += 1;
      continue;
    }

    const htmlVoid = parsed.name === parsed.name.toLowerCase() && VOID_TAGS.has(parsed.name);
    const selfClosing = scanned.selfClosing || htmlVoid;
    const endLine = lineNumberAt(source, Math.max(i, scanned.end - 1));
    const event: TagEvent = {
      kind: selfClosing ? "self" : "open",
      name: parsed.name,
      line: startLine,
      endLine,
      snippet: clip(snippetLine),
    };
    if (!selfClosing) stack.push(event);
    push(event);
    i = scanned.end;
  }

  return { tagsByLine, spans };
}

function collectContext(lines: string[], filePath: string): FileContext {
  const source = lines.join("\n");
  const tags = shouldScanTags(filePath, source)
    ? collectTags(source)
    : { tagsByLine: new Map<number, TagEvent[]>(), spans: [] };
  return {
    lines,
    imports: collectImports(lines),
    defined: collectDefined(lines),
    tagsByLine: tags.tagsByLine,
    spans: tags.spans,
  };
}

function eventOnLine(line: number, context: FileContext): TagEvent[] {
  return context.tagsByLine.get(line) ?? [];
}

function spanCovering(line: number, context: FileContext): TagEvent | undefined {
  return context.spans.find(
    (span) => span.kind !== "close" && span.line < line && span.endLine >= line,
  );
}

function enclosingOpen(line: number, context: FileContext): TagEvent | undefined {
  let found: TagEvent | undefined;
  for (const span of context.spans) {
    if (span.kind !== "open") continue;
    const closeAt = span.closeLine ?? Number.POSITIVE_INFINITY;
    if (span.endLine < line && closeAt > line) {
      if (!found || span.line >= found.line) found = span;
    }
  }
  return found;
}

function openingText(event: TagEvent, context: FileContext): string {
  const start = clip(context.lines[event.line - 1] ?? event.snippet);
  if (event.endLine > event.line) {
    return `${start} … continued through line ${event.endLine}`;
  }
  return start;
}

function tagNote(line: number, context: FileContext): string {
  const events = eventOnLine(line, context);
  const covering = spanCovering(line, context);
  const notes: string[] = [];

  if (covering && events.length === 0) {
    const label = tagLabel(covering.name);
    if (line === covering.endLine) {
      notes.push(
        covering.kind === "self"
          ? `This line finishes the ${tagRole(covering.name)} ${label} that started on line ${covering.line}. The tag closes itself here with />, so it does not need ${closeLabel(covering.name)}.`
          : `This line finishes opening the ${tagRole(covering.name)} ${label} that started on line ${covering.line}. The children come next, and ${closeLabel(covering.name)} on line ${covering.closeLine ?? "later"} closes it.`,
      );
    } else {
      notes.push(
        `This continues the ${tagRole(covering.name)} ${label} that started on line ${covering.line}.`,
      );
    }
  }

  for (const event of events) {
    const label = tagLabel(event.name);
    const closer = closeLabel(event.name);
    const role = tagRole(event.name);
    if (event.kind === "self") {
      const where =
        event.endLine === event.line
          ? "on this line"
          : `on line ${event.endLine}`;
      notes.push(
        `This ${role} ${label} starts on line ${event.line} and closes itself ${where}, so it does not need a separate ${closer}.`,
      );
      continue;
    }
    if (event.kind === "open") {
      if (event.closeLine === event.line) {
        notes.push(
          `This ${role} ${label} opens and closes on line ${event.line}. The matching ${closer} finishes it on the same line.`,
        );
      } else if (event.closeLine) {
        notes.push(
          `This ${role} ${label} opens on line ${event.line} and closes on line ${event.closeLine} with ${closer}.`,
        );
      } else {
        notes.push(
          `This ${role} ${label} opens on line ${event.line}, but no matching ${closer} was found.`,
        );
      }
      continue;
    }
    if (event.openLine === event.line) continue;
    if (event.openLine) {
      const open = context.spans.find(
        (span) => span.kind === "open" && span.name === event.name && span.line === event.openLine,
      );
      const openedAs = open ? openingText(open, context) : label;
      notes.push(
        `This ${closer} closes the ${role} that opened on line ${event.openLine}: ${openedAs}. Everything from line ${event.openLine} through this line belongs to that element.`,
      );
    } else {
      notes.push(
        `This ${closer} has no matching opening ${label} earlier in the file.`,
      );
    }
  }

  return notes.join(" ");
}

function usedImports(code: string, context: FileContext): ImportRef[] {
  return context.imports.filter((item) => new RegExp(`\\b${item.name}\\b`).test(code));
}

function importRole(item: ImportRef): string {
  const from = item.from.toLowerCase();
  if (item.name === "Link" || from.includes("link") || from.includes("nav")) return "navigation";
  if (from.includes("/api") || from.includes("api") || item.name.toLowerCase().includes("api")) {
    return "API helper";
  }
  if (from.startsWith(".") || from.startsWith("@/")) return "project file";
  return "library tool";
}

function connectionNote(code: string, line: number, context: FileContext): string {
  const notes: string[] = [];
  for (const item of usedImports(code, context)) {
    notes.push(
      `${item.name} comes from the import on line ${item.line} (${item.from}, ${importRole(item)}).`,
    );
  }

  const words = code.match(/\b[A-Za-z_]\w*\b/g) ?? [];
  const seen = new Set(notes.map((note) => note.split(" ")[0]));
  for (const word of words) {
    if (seen.has(word)) continue;
    const definedAt = context.defined.get(word);
    if (!definedAt || definedAt >= line) continue;
    if (["true", "false", "null", "undefined", "return", "const", "let", "function"].includes(word)) {
      continue;
    }
    notes.push(`${word} was created on line ${definedAt}.`);
    seen.add(word);
    if (notes.length >= 4) break;
  }

  return notes.join(" ");
}

function lesson(
  explanation: string,
  example: string,
  analogy: string,
  webUse: string,
  purpose: string,
  whyExample: string,
): LineLesson {
  return { explanation, example, analogy, webUse, purpose, whyExample };
}

function describeJsxOpen(code: string, event: TagEvent, linked: string, tags: string): string {
  const href = attrValue(code, "href");
  const src = attrValue(code, "src");
  const onClick = attrValue(code, "onClick");
  const type = attrValue(code, "type");
  const text = visibleText(code);
  const bits = [`This line starts ${withArticle(tagRole(event.name))}.`];
  if (href) bits.push(`It points to ${href}.`);
  if (src) bits.push(`It loads ${src}.`);
  if (onClick) bits.push(`A click runs ${onClick}.`);
  if (type) bits.push(`The control type is ${type}.`);
  if (text) bits.push(`The visible text is “${text}”.`);
  if (linked) bits.push(linked);
  if (tags) bits.push(tags);
  return bits.join(" ");
}

function lessonFor(raw: string, line: number, context: FileContext): LineLesson {
  const code = raw.trim();
  const linked = connectionNote(code, line, context);
  const tags = tagNote(line, context);
  const events = eventOnLine(line, context);
  const covering = spanCovering(line, context);
  const parent = enclosingOpen(line, context);

  if (!code) {
    return lesson(
      "Blank line. The computer skips it; it only separates sections for the reader.",
      "Imports, then a blank line, then the page function.",
      "Like a paragraph break in a notebook.",
      "Keeps imports, helpers, and UI code easy to scan.",
      "Readability only. It does not change behavior.",
      "Spacing shows where one section ends and the next begins.",
    );
  }

  if (code.startsWith("//") || code.startsWith("#") || code.startsWith("/*") || code.startsWith("*")) {
    return lesson(
      `Comment: ${clip(code.replace(/^\/[/*]\s*|^#\s*|^\*\s*/, ""), 120)}. The program ignores this text.`,
      "// Open the dashboard after login",
      "A sticky note on a recipe.",
      "Explains why a check or button exists.",
      "Help the next reader understand intent.",
      "The note says why the code is there.",
    );
  }

  if (code === '"use client";' || code === "'use client';" || code === '"use client"' || code === "'use client'") {
    return lesson(
      "Marks this file as a Client Component, so it can use clicks, state, and browser events.",
      '"use client";',
      "A badge that says this page can react in the browser.",
      "Buttons, tabs, and theme toggles need this in Next.js.",
      "Allow interactive UI in the browser.",
      "Without it, onClick and useState cannot run in this file.",
    );
  }

  if (/^import\s+/.test(code) || /^from\s+\S+\s+import\s+/.test(code) || coveringImport(line, context)) {
    const hits = context.imports.filter((item) => item.line === importStartLine(line, context));
    const names = hits.map((item) => item.name).join(", ") || "tools";
    const from = hits[0]?.from ?? "another file";
    const role = hits[0] ? importRole(hits[0]) : "tool";
    return lesson(
      hits.length
        ? `Imports ${names} from ${from}. Later lines can use this ${role}.`
        : `Continues the import that started above. ${clip(code)}`,
      'import Link from "next/link";',
      "Borrowing a labeled tool from another room.",
      "Pages import navigation, UI parts, and API helpers.",
      "Reuse code instead of rewriting it.",
      "A Link import is what later lets a button send the user to another page.",
    );
  }

  if (/^export\s+default\s+/.test(code)) {
    const name = code.match(/function\s+(\w+)/)?.[1] ?? "this page";
    return lesson(
      `Exports ${name} as the main piece of this file, so the route or another file can render it.`,
      "export default function HomePage() {}",
      "Putting the finished item on the shop counter.",
      "A Next.js page must export its component to appear at a URL.",
      "Marks what this file shares.",
      "Without the export, the route has nothing to render.",
    );
  }

  if (/^export\s+/.test(code)) {
    const name = code.match(/(?:function|const|class)\s+(\w+)/)?.[1] ?? "this value";
    return lesson(
      `Exports ${name} so other files can import and use it. ${linked}`.trim(),
      "export function AppShell() {}",
      "Sharing a tool with the rest of the workshop.",
      "Layouts and helpers are exported this way.",
      "Make this piece available outside the file.",
      "Another file can import AppShell only because it is exported.",
    );
  }

  const closeOnly = events.length > 0 && events.every((event) => event.kind === "close");
  if (closeOnly || /^<\//.test(code) || code === "</>") {
    return lesson(
      tags || "This closing tag ends an earlier opening tag.",
      "</div>",
      "Closing the door of the room that was opened earlier.",
      "Every opened page section needs its matching close.",
      "Finish the element so the browser knows where it ends.",
      "The opening line number tells you exactly which element this close belongs to.",
    );
  }

  if (covering && events.length === 0) {
    const attr = code.match(/^([A-Za-z_:][\w:.-]*)\s*=/);
    const detail = attr
      ? ` ${attr[1]} sets ${clip(code.slice(code.indexOf("=") + 1), 70)}.`
      : code === ">" || code === "/>" || code === "};"
        ? ""
        : ` ${clip(code, 80)}.`;
    return lesson(
      `${tags}${detail} ${linked}`.trim(),
      'src="/logo.png"',
      "Adding one setting to a form that was already started.",
      "Long tags often put each attribute on its own line.",
      "Finish configuring the element that opened above.",
      "The start line number shows which tag this attribute belongs to.",
    );
  }

  if (events.length && !/^</.test(code) && !/^return\b/.test(code)) {
    const text = code.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return lesson(
      `${text ? `Shows the text “${clip(text, 90)}” and ` : "This line "}${events.length > 1 ? "uses tags" : "uses a tag"} on the same line. ${tags} ${linked}`.trim(),
      "Developed by <span>Name</span>",
      "A sentence with one highlighted word.",
      "Footers and labels often mix text with a span or link.",
      "Show words and a nested element together.",
      "The tag notes name the opening and closing lines on this same line.",
    );
  }

  const openEvent = events.find((event) => event.kind === "open" || event.kind === "self");
  if (openEvent) {
    return lesson(
      describeJsxOpen(code, openEvent, linked, tags),
      openEvent.name === "Link" ? '<Link href="/explain">Explain</Link>' : `<${openEvent.name}>...</${openEvent.name}>`,
      "Opening a labeled box and putting content inside.",
      "Headings, buttons, links, and layout boxes are written this way.",
      "Tell the browser what to draw and where it starts.",
      "The close line named here is the pair for this exact opening tag.",
    );
  }

  if (/fetch\s*\(|axios\.|\/api\//.test(code)) {
    const endpoint = code.match(/['"`](\/api\/[^'"`]+)['"`]/)?.[1] ?? "the API";
    return lesson(
      `Calls ${endpoint} on the backend and waits for the response. ${linked} ${tags}`.trim(),
      'await fetch("/api/explain")',
      "Sending a request to the kitchen and waiting for the plate.",
      "Buttons use this to load history, save data, or run a scan.",
      "The page and the server exchange information.",
      "Without the API call, the click would not reach the backend.",
    );
  }

  if (/^["'`]/.test(code) || (parent && !/[;{}=]/.test(code) && !code.startsWith("<"))) {
    const parentText = parent
      ? ` It sits inside the ${tagRole(parent.name)} that opened on line ${parent.line}.`
      : "";
    return lesson(
      `Shows the text “${clip(code, 100)}” on the page.${parentText} ${tags}`.trim(),
      "Welcome",
      "The words printed on a sign.",
      "Headings, buttons, and paragraphs show text this way.",
      "Give the user something to read.",
      "The parent opening line tells you which element owns this text.",
    );
  }

  if (/\? .*:/.test(code) || /\?.+:/.test(code)) {
    return lesson(
      `Chooses between two values with a condition, then places the result on the page. ${clip(code, 100)}. ${linked} ${tags}`.trim(),
      '{ok ? "Yes" : "No"}',
      "A fork in the road: take the left or right label.",
      "Buttons often change their text this way, such as Dark or Light.",
      "Show different text for different states.",
      "The part before ? is the test; the two sides are the choices.",
    );
  }

  if (/^\{.+\}$/.test(code) && parent) {
    return lesson(
      `Inserts the value of ${clip(code, 80)} into the ${tagRole(parent.name)} that opened on line ${parent.line}. ${linked} ${tags}`.trim(),
      "{user.name}",
      "Filling a blank on a printed form.",
      "Pages show live values such as names, counts, and labels.",
      "Put changing data into the UI.",
      "The braces mean this is code, not plain text.",
    );
  }

  if (/^(async\s+)?function\s+\w+/.test(code) || /^def\s+\w+/.test(code)) {
    const name = code.match(/(?:function|def)\s+(\w+)/)?.[1] ?? "this function";
    return lesson(
      `Defines ${name}. The steps inside run only when ${name} is called. ${linked}`.trim(),
      `function ${name}() {}`,
      "A labeled machine you can start later.",
      "Click handlers and page components are functions.",
      "Reuse one set of steps.",
      "Define once, call many times.",
    );
  }

  if (/useState\s*[<(]/.test(code)) {
    const pair = code.match(/\[\s*(\w+)\s*,\s*(\w+)\s*\]/);
    return lesson(
      pair
        ? `Creates state ${pair[1]} and the updater ${pair[2]}. Later clicks can change ${pair[1]}, and the screen redraws. ${linked}`.trim()
        : `Creates React state for this component. ${linked}`.trim(),
      'const [count, setCount] = useState(0);',
      "A scoreboard that can be updated during the game.",
      "Tabs, form fields, and loading flags use state.",
      "Remember a value that can change.",
      "Without state, the page could not remember the selected tab.",
    );
  }

  if (/useEffect\s*\(/.test(code)) {
    return lesson(
      `Starts an effect that runs after the screen appears. ${linked}`.trim(),
      "useEffect(() => { load(); }, []);",
      "A task you do after arriving in a room.",
      "Pages load history or start timers in effects.",
      "Run side work after render.",
      "The empty list [] means run once when the page opens.",
    );
  }

  if (/^(const|let|var)\s+/.test(code)) {
    const destructure = code.match(/(?:const|let|var)\s+\{([^}]+)\}/);
    const name = destructure
      ? destructure[1]!
          .split(",")
          .map((part) => part.trim().split(":")[0]?.trim())
          .filter(Boolean)
          .join(" and ")
      : code.match(/(?:const|let|var)\s+\[?\s*(\w+)/)?.[1] ?? "value";
    return lesson(
      destructure
        ? `Unpacks ${name} from the value on the right so later lines can use them. ${linked}`.trim()
        : `Stores a value in ${name} so later lines can use it. ${linked}`.trim(),
      `const ${name} = "student";`,
      "A labeled jar.",
      "Pages store totals, user names, and API results this way.",
      "Remember data while the program runs.",
      "Later lines read the name instead of recalculating.",
    );
  }

  if (/^if\s*\(/.test(code) || /^if\s+/.test(code)) {
    const condition = code.match(/^if\s*\((.+)\)/)?.[1] ?? code.replace(/^if\s+/, "");
    return lesson(
      `Checks whether ${clip(condition, 80)} is true. The next block runs only in that case. ${linked}`.trim(),
      "if (!user) return login;",
      "A guard at a door.",
      "Login and form checks use if.",
      "Choose a path.",
      "Guests and signed-in users should not see the same screen.",
    );
  }

  if (/^return\b/.test(code)) {
    return lesson(
      code === "return (" || code === "return("
        ? "Starts returning the UI for this component. The tags on the following lines are what the page will show."
        : `Returns ${clip(code.replace(/^return\s*/, ""), 80) || "a result"} and leaves the function. ${linked} ${tags}`.trim(),
      "return <main />;",
      "Handing the finished plate out of the kitchen.",
      "Page functions return the UI to show.",
      "Give an answer back to the caller.",
      "Without return, the page has nothing to display.",
    );
  }

  if (code === ");" || code === ")") {
    return lesson(
      "Finishes the return or function call that started above.",
      "return (\n  <main />\n);",
      "Closing the parentheses after handing back the result.",
      "JSX returns are often wrapped in parentheses across several lines.",
      "Complete the return statement.",
      "The opening return ( and this closing ); belong together.",
    );
  }

  if (code === "{" || code === "}" || code === "};" || code === "})" || code === "});" || code.endsWith("{")) {
    return lesson(
      code.includes("{") && !code.startsWith("}")
        ? `Opens a block so the following lines belong together. ${clip(code, 80)}`
        : "Closes the current block so the computer knows that group of lines has ended.",
      "if (ok) { run(); }",
      "The walls of a room.",
      "Groups the steps inside a click or condition.",
      "Mark where a section starts and ends.",
      "Lines inside the braces run as one group.",
    );
  }

  if (!events.length && /<\/?[A-Za-z]/.test(code)) {
    return lesson(
      `This line is markup stored as text, not a live page tag. ${clip(code, 100)}. The explainer does not pair these tags with the real JSX in this file.`,
      'const sample = "<p>Hello</p>";',
      "A printed example inside a notebook, not the real door.",
      "Demo snippets and sample vulnerable code are often stored in strings.",
      "Keep example HTML separate from the component’s real tags.",
      "Tags inside quotes or template strings are data, not the page structure.",
    );
  }

  if (tags) {
    return lesson(
      `${tags} ${linked}`.trim(),
      "<h1>Welcome</h1>",
      "A stage direction for what appears.",
      "Headings, forms, and layout are written this way.",
      "Tell the browser what to draw.",
      "The tag is why the user sees that element.",
    );
  }

  return lesson(
    `This line runs: ${clip(code, 110)}. ${linked || "It uses values prepared on earlier lines."}`.trim(),
    code,
    "One station on an assembly line.",
    "Small steps prepare data the page will show or send.",
    "Move the program forward.",
    "Each line has one job in the file.",
  );
}

function importStartLine(line: number, context: FileContext): number {
  for (let current = line; current >= 1; current -= 1) {
    const text = context.lines[current - 1]?.trim() ?? "";
    if (/^import\s+/.test(text) || /^from\s+\S+\s+import\s+/.test(text)) return current;
    if (current !== line && text && !/^[\w*{}\s,]+$/.test(text) && !text.startsWith("}")) break;
  }
  return line;
}

function coveringImport(line: number, context: FileContext): boolean {
  const code = context.lines[line - 1]?.trim() ?? "";
  if (!code || /^(export|function|const|let|var|return|if|async|class|type|interface)\b/.test(code)) {
    return false;
  }
  const start = importStartLine(line, context);
  if (start === line) return false;
  const startText = context.lines[start - 1]?.trim() ?? "";
  return /^import\s+/.test(startText) || /^from\s+\S+\s+import\s+/.test(startText);
}

export function explainCodeLocally(code: string, filePath: string): {
  overview: string;
  languageHint: string;
  lines: ExplainedLine[];
  truncated: boolean;
} {
  const all = code.replace(/\r\n/g, "\n").split("\n");
  const truncated = all.length > MAX_EXPLAIN_LINES;
  const slice = all.slice(0, MAX_EXPLAIN_LINES);
  const hint = languageHint(filePath, code);
  const context = collectContext(slice, filePath);
  const lines = slice.map((text, index) => ({
    line: index + 1,
    code: text,
    ...lessonFor(text, index + 1, context),
  }));

  const overview = `${filePath} · ${hint} · ${all.length} lines. Each note says what that line does, which earlier import or value it uses, and which opening line each closing tag belongs to.`;

  return { overview, languageHint: hint, lines, truncated };
}
