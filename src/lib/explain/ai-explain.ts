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
              'You are a professional programming tutor. Explain source code in clear English for students. Return JSON only: {"overview":"...","languageHint":"...","lines":[{"line":1,"explanation":"...","example":"...","analogy":"...","webUse":"...","purpose":"...","whyExample":"..."}]}. For every line: explain what it does; give a short code example; give a physical real-world analogy; say how it is used on the web; state the purpose; explain why the example helps a student understand.',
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
