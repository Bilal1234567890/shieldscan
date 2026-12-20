import { randomUUID } from "crypto";
import type { SecurityFinding } from "@/lib/types";
import { scanCodeWithRules } from "@/lib/scanners/code-scanner";

const TEXT_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".env",
  ".yml",
  ".yaml",
  ".json",
]);

interface GitHubTreeItem {
  path: string;
  type: string;
  sha: string;
  size?: number;
}

export async function scanGitHubRepo(options: {
  owner: string;
  repo: string;
  ref?: string;
  token: string;
  pathsLimit?: number;
}): Promise<{ findings: SecurityFinding[]; filesScanned: number; notes: string[] }> {
  const { owner, repo, ref = "HEAD", token, pathsLimit = 25 } = options;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
  if (!repoRes.ok) {
    throw new Error(`GitHub repo not accessible (${repoRes.status}). Check token and repo name.`);
  }

  const refRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/ref/${ref.startsWith("heads/") ? ref : `heads/${ref}`}`,
    { headers },
  ).catch(() => null);

  let treeSha: string | null = null;
  if (refRes?.ok) {
    const refJson = (await refRes.json()) as { object?: { sha?: string } };
    treeSha = refJson.object?.sha ?? null;
  }

  if (!treeSha) {
    const branch = ref === "HEAD" ? "main" : ref;
    const commitRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/commits/${branch}`,
      { headers },
    );
    if (!commitRes.ok) {
      throw new Error("Could not resolve branch/ref for repository.");
    }
    const commit = (await commitRes.json()) as { commit?: { tree?: { sha?: string } } };
    treeSha = commit.commit?.tree?.sha ?? null;
  }

  if (!treeSha) throw new Error("Could not load repository tree.");

  const treeRes = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${treeSha}?recursive=1`,
    { headers },
  );
  if (!treeRes.ok) throw new Error("Failed to list repository files.");

  const tree = (await treeRes.json()) as { tree?: GitHubTreeItem[] };
  const candidates = (tree.tree ?? [])
    .filter(
      (t) =>
        t.type === "blob" &&
        (t.size ?? 0) < 80_000 &&
        TEXT_EXTENSIONS.has(t.path.slice(t.path.lastIndexOf(".")).toLowerCase()),
    )
    .slice(0, pathsLimit);

  const findings: SecurityFinding[] = [];
  let filesScanned = 0;

  for (const file of candidates) {
    const contentRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(file.path)}?ref=${ref}`,
      { headers },
    );
    if (!contentRes.ok) continue;
    const contentJson = (await contentRes.json()) as { content?: string; encoding?: string };
    if (contentJson.encoding !== "base64" || !contentJson.content) continue;
    const source = Buffer.from(contentJson.content, "base64").toString("utf8");
    filesScanned += 1;
    const fileFindings = scanCodeWithRules(source, file.path).map((f) => ({
      ...f,
      id: randomUUID(),
      detector: "github" as const,
      title: `[${file.path}] ${f.title}`,
      category: "github",
      filePath: file.path,
    }));
    findings.push(...fileFindings);
  }

  const notes = [
    `Scanned ${filesScanned} text files (cap ${pathsLimit}). Connect webhooks for push/PR automation.`,
  ];

  return { findings, filesScanned, notes };
}