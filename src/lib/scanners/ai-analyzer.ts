import { randomUUID } from "crypto";
import type { SecurityFinding, Surface, Severity } from "@/lib/types";

const DEFAULT_MODEL = process.env.AI_MODEL ?? "gpt-4o-mini";

interface RawAiFinding {
  title?: string;
  description?: string;
  severity?: string;
  surface?: string;
  cwe?: string;
  remediation?: string;
  line?: number;
}

function isEnabled(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

function coerceSeverity(value: string | undefined): Severity {
  const v = (value ?? "medium").toLowerCase();
  if (v === "critical" || v === "high" || v === "medium" || v === "low" || v === "info") {
    return v;
  }
  return "medium";
}

function coerceSurface(value: string | undefined): Surface {
  const v = (value ?? "code").toLowerCase();
  if (v === "frontend" || v === "backend" || v === "api" || v === "config" || v === "code") {
    return v;
  }
  return "code";
}

function mapRawFindings(raw: RawAiFinding[], filePath?: string): SecurityFinding[] {
  return raw
    .filter((item) => item.title && item.description)
    .map((item) => ({
      id: randomUUID(),
      title: item.title!,
      description: item.description!,
      severity: coerceSeverity(item.severity),
      surface: coerceSurface(item.surface),
      detector: "ai-analyzer" as const,
      cwe: item.cwe,
      line: item.line,
      filePath: filePath?.trim() || undefined,
      remediation:
        item.remediation ??
        "Review this finding with your team and add tests or controls to prevent exploitation.",
    }));
}

async function callOpenAi(system: string, user: string): Promise<RawAiFinding[]> {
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
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`AI provider error (${response.status}): ${text.slice(0, 200)}`);
  }

  const json = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = json.choices?.[0]?.message?.content;
  if (!content) return [];

  const parsed = JSON.parse(content) as { findings?: RawAiFinding[] };
  return Array.isArray(parsed.findings) ? parsed.findings : [];
}

export function aiAnalysisAvailable(): boolean {
  return isEnabled();
}

export async function analyzeCodeWithAi(
  code: string,
  filename?: string,
): Promise<SecurityFinding[]> {
  if (!isEnabled()) return [];

  const system = `You are an application security expert. Analyze source code for vulnerabilities.
Return JSON only: {"findings":[{"title","description","severity","surface","cwe","remediation","line"}]}
severity: critical|high|medium|low|info. surface: code|frontend|backend|api|config.
Focus on exploitable issues: injection, authz, secrets, crypto, SSRF, deserialization, XSS.
Do not report style issues. Max 12 findings.`;

  const user = `Filename: ${filename ?? "snippet"}\n\n\`\`\`\n${code.slice(0, 12_000)}\n\`\`\``;
  const raw = await callOpenAi(system, user);
  return mapRawFindings(raw, filename);
}

export async function analyzeUrlWithAi(
  url: string,
  headersSummary: string,
  probeSummary: string,
): Promise<SecurityFinding[]> {
  if (!isEnabled()) return [];

  const system = `You are a web penetration tester reviewing scan signals (not full exploit attempts).
Return JSON only: {"findings":[{"title","description","severity","surface","remediation"}]}
Suggest realistic attack paths and misconfigurations. Max 8 findings.`;

  const user = `Target: ${url}\nHeaders:\n${headersSummary}\nProbes:\n${probeSummary}`;
  const raw = await callOpenAi(system, user);
  return mapRawFindings(raw);
}