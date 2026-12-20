import type { ExplainedLine } from "@/lib/explain/types";
import { explainCodeLocally } from "@/lib/explain/line-explainer";

const DEFAULT_MODEL = process.env.AI_MODEL ?? "gpt-4o-mini";

export function explainAiAvailable(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export async function explainCodeWithAi(
  code: string,
  filePath: string,
): Promise<{
  overview: string;
  languageHint: string;
  lines: ExplainedLine[];
  truncated: boolean;
  engine: "ai" | "local";
}> {
  const local = explainCodeLocally(code, filePath);
  if (!explainAiAvailable()) {
    return { ...local, engine: "local" };
  }

  try {
    const numbered = local.lines
      .map((item) => `${item.line}|${item.code}`)
      .join("\n")
      .slice(0, 12_000);

    const baseUrl = process.env.OPENAI_BASE_URL ?? "https://api.openai.com/v1";
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You are a concise programming tutor for developers and students. Return JSON only: {"overview":"...","languageHint":"...","lines":[{"line":1,"explanation":"...","example":"...","analogy":"...","webUse":"...","purpose":"...","whyExample":"..."}]}. Keep every field brief: one or two short sentences. Explain what THAT exact line does, using its real names, text, href, and attributes. Do not give generic tag advice. If the line uses an import, component, navigation Link, button, folder path, or API call, name the earlier import or definition. Connect frontend clicks to backend/API calls when that is what the line does. Tags may open across several lines. For every opening tag, name the line where it starts and the later line that closes it. For every closing tag, name the matching opening tag and the exact line where THAT tag opened, quoting a short piece of the opening line. Never attach a closing tag to an earlier tag with the same name if a nearer opening tag exists. Attribute lines such as onClick= or className= belong to the tag that started above them.',
          },
          {
            role: "user",
            content: `File: ${filePath}\n\n${numbered}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      return { ...local, engine: "local" };
    }

    const json = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = json.choices?.[0]?.message?.content;
    if (!content) return { ...local, engine: "local" };

    const parsed = JSON.parse(content) as {
      overview?: string;
      languageHint?: string;
      lines?: Array<{
        line?: number;
        explanation?: string;
        example?: string;
        analogy?: string;
        webUse?: string;
        purpose?: string;
        whyExample?: string;
      }>;
    };

    const byLine = new Map(
      (parsed.lines ?? [])
        .filter((item) => item.line)
        .map((item) => [item.line!, item]),
    );

    return {
      overview: parsed.overview?.trim() || local.overview,
      languageHint: parsed.languageHint?.trim() || local.languageHint,
      truncated: local.truncated,
      engine: "ai",
      lines: local.lines.map((item) => {
        const ai = byLine.get(item.line);
        return {
          ...item,
          explanation: ai?.explanation?.trim() || item.explanation,
          example: ai?.example?.trim() || item.example,
          analogy: ai?.analogy?.trim() || item.analogy,
          webUse: ai?.webUse?.trim() || item.webUse,
          purpose: ai?.purpose?.trim() || item.purpose,
          whyExample: ai?.whyExample?.trim() || item.whyExample,
        };
      }),
    };
  } catch {
    return { ...local, engine: "local" };
  }
}
