import { randomUUID } from "crypto";
import type { SecurityFinding } from "@/lib/types";

const TEXT_LIKE = [".html", ".htm", ".jsx", ".tsx", ".vue", ".xml", ".svg"];

function extOf(path: string): string {
  const i = path.lastIndexOf(".");
  return i >= 0 ? path.slice(i).toLowerCase() : "";
}

function checkBrackets(source: string, path: string): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const pairs: [string, string, string][] = [
    ["(", ")", "parentheses"],
    ["[", "]", "brackets"],
    ["{", "}", "braces"],
  ];

  for (const [open, close, label] of pairs) {
    let depth = 0;
    let line = 1;
    let lastOpenLine = 0;
    for (let i = 0; i < source.length; i++) {
      const ch = source[i];
      if (ch === "\n") line += 1;
      if (ch === open) {
        depth += 1;
        lastOpenLine = line;
      } else if (ch === close) {
        depth -= 1;
        if (depth < 0) {
          findings.push({
            id: randomUUID(),
            title: `Unexpected closing ${label}`,
            description: `Extra '${close}' without matching '${open}' near line ${line} in ${path}.`,
            severity: "medium",
            surface: "code",
            detector: "syntax-check",
            category: "general",
            filePath: path,
            line,
            remediation: `Balance ${label} or remove the stray '${close}'.`,
          });
          depth = 0;
        }
      }
    }
    if (depth > 0) {
      findings.push({
        id: randomUUID(),
        title: `Unclosed ${label}`,
        description: `${depth} unclosed '${open}' — last opened near line ${lastOpenLine || 1} in ${path}.`,
        severity: "high",
        surface: "code",
        detector: "syntax-check",
        category: "general",
        filePath: path,
        line: lastOpenLine || 1,
        remediation: `Add the missing '${close}' characters to close all blocks.`,
      });
    }
  }
  return findings;
}

function checkHtmlLikeTags(source: string, path: string): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const tagRegex = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\/?>/g;
  const voidTags = new Set([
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
  const stack: { tag: string; line: number }[] = [];
  let line = 1;
  let match: RegExpExecArray | null;

  const lineAt = (index: number) => source.slice(0, index).split("\n").length;

  while ((match = tagRegex.exec(source)) !== null) {
    line = lineAt(match.index);
    const raw = match[0];
    const name = match[1]?.toLowerCase() ?? "";
    if (raw.endsWith("/>") || voidTags.has(name)) continue;
    if (raw.startsWith("</")) {
      const expected = stack.pop();
      if (!expected || expected.tag !== name) {
        findings.push({
          id: randomUUID(),
          title: `Mismatched closing tag </${name}>`,
          description: `Expected ${
            expected ? `</${expected.tag}>` : "no closing tag"
          } near line ${line} in ${path}.`,
          severity: "high",
          surface: "frontend",
          detector: "syntax-check",
          category: "general",
          filePath: path,
          line,
          remediation: "Fix tag nesting so every opening tag has the correct closing tag.",
        });
      }
    } else {
      stack.push({ tag: name, line });
    }
  }

  for (const open of stack) {
    findings.push({
      id: randomUUID(),
      title: `Missing closing tag </${open.tag}>`,
      description: `Opened <${open.tag}> at line ${open.line} in ${path} without a closing tag.`,
      severity: "high",
      surface: "frontend",
      detector: "syntax-check",
      category: "general",
      filePath: path,
      line: open.line,
      remediation: `Add </${open.tag}> where the element should end.`,
    });
  }

  return findings;
}

function checkUnclosedStrings(source: string, path: string): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const lines = source.split("\n");
  lines.forEach((text, idx) => {
    const line = idx + 1;
    const single = (text.match(/'/g) ?? []).length;
    const dbl = (text.match(/"/g) ?? []).length;
    if (single % 2 !== 0) {
      findings.push({
        id: randomUUID(),
        title: "Possible unclosed single-quoted string",
        description: `Odd number of ' quotes on line ${line} in ${path}.`,
        severity: "medium",
        surface: "code",
        detector: "syntax-check",
        category: "general",
        filePath: path,
        line,
        snippet: text.trim().slice(0, 160),
        remediation: "Close the string literal or escape embedded quotes.",
      });
    }
    if (dbl % 2 !== 0) {
      findings.push({
        id: randomUUID(),
        title: "Possible unclosed double-quoted string",
        description: `Odd number of " quotes on line ${line} in ${path}.`,
        severity: "medium",
        surface: "code",
        detector: "syntax-check",
        category: "general",
        filePath: path,
        line,
        snippet: text.trim().slice(0, 160),
        remediation: "Close the string literal or use template strings.",
      });
    }
  });
  return findings.slice(0, 20);
}

export function analyzeSyntax(path: string, source: string): SecurityFinding[] {
  if (!source.trim()) return [];
  const ext = extOf(path);
  const findings = [
    ...checkBrackets(source, path),
    ...checkUnclosedStrings(source, path),
  ];
  if (TEXT_LIKE.some((e) => ext === e) || source.includes("<")) {
    findings.push(...checkHtmlLikeTags(source, path));
  }
  return findings;
}

export function analyzeSyntaxBatch(
  files: { path: string; content: string }[],
): SecurityFinding[] {
  const all: SecurityFinding[] = [];
  for (const file of files) {
    all.push(...analyzeSyntax(file.path, file.content));
  }
  return all;
}