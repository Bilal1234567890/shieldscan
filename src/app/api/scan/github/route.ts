import { NextResponse } from "next/server";
import { requireVisitor, finishScan } from "@/lib/scan-context";
import { postPullRequestComment } from "@/lib/github/pr-comments";
import { scanGitHubRepo } from "@/lib/scanners/github-scanner";
import type { DetectorId, GitHubScanRequest } from "@/lib/types";

export async function POST(request: Request) {
  const started = Date.now();
  const visitorCheck = await requireVisitor(request);
  if (visitorCheck instanceof NextResponse) return visitorCheck;

  let body: GitHubScanRequest & {
    prNumber?: number;
    postComment?: boolean;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    return NextResponse.json(
      { error: "Server integration token not configured." },
      { status: 400 },
    );
  }

  if (!body.owner?.trim() || !body.repo?.trim()) {
    return NextResponse.json({ error: "owner and repo are required." }, { status: 400 });
  }

  const detectorsUsed: DetectorId[] = ["github", "rules-engine"];
  const { findings, notes } = await scanGitHubRepo({
    owner: body.owner,
    repo: body.repo,
    ref: body.ref,
    token,
    pathsLimit: body.pathsLimit,
  });

  const target = `${body.owner}/${body.repo}${body.ref ? `@${body.ref}` : ""}`;
  const response = await finishScan({
    request,
    target,
    findings,
    detectorsUsed,
    aiEnabled: false,
    started,
    notes,
    kind: "github",
  });

  if (body.postComment && body.prNumber) {
    try {
      await postPullRequestComment({
        token,
        owner: body.owner,
        repo: body.repo,
        issueNumber: body.prNumber,
        result: response,
      });
      response.notes = [...(response.notes ?? []), "Posted summary comment on pull request."];
    } catch (error) {
      response.notes = [
        ...(response.notes ?? []),
        error instanceof Error ? error.message : "Could not post PR comment.",
      ];
    }
  }

  return NextResponse.json(response);
}