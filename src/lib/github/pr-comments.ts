import type { ScanResponse } from "@/lib/types";

export async function postPullRequestComment(options: {
  token: string;
  owner: string;
  repo: string;
  issueNumber: number;
  result: ScanResponse;
}): Promise<void> {
  const { token, owner, repo, issueNumber, result } = options;
  const body = `## BMS Alpha Tech Hub Shield Scan

**Target:** \`${result.target}\`
**Score:** ${result.summary.score}/100 · **Pass rate:** ${result.summary.passPercent}%
**Findings:** ${result.findings.length} (${result.summary.critical} critical, ${result.summary.high} high)

<details>
<summary>Top findings</summary>

${result.findings
  .slice(0, 8)
  .map(
    (f) =>
      `- **${f.severity.toUpperCase()}** (${f.detector}): ${f.title}`,
  )
  .join("\n")}

</details>

<sub>Scan ID \`${result.scanId}\` · Authorized testing only</sub>`;

  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/issues/${issueNumber}/comments`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ body }),
    },
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to post PR comment (${res.status}): ${text.slice(0, 200)}`);
  }
}