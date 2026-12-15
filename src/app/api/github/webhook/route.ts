import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { postPullRequestComment } from "@/lib/github/pr-comments";
import { assembleScanResponse } from "@/lib/scan-response";
import { scanGitHubRepo } from "@/lib/scanners/github-scanner";
import { persistScan } from "@/lib/db/store";
// Webhook scans are stored under a system visitor id (not shown in user history).
import type { DetectorId } from "@/lib/types";

function verifySignature(secret: string, body: string, signature: string | null): boolean {
  if (!signature?.startsWith("sha256=")) return false;
  const digest = createHmac("sha256", secret).update(body).digest("hex");
  const expected = `sha256=${digest}`;
  try {
    return timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET?.trim();
  const token = process.env.GITHUB_TOKEN?.trim();
  const rawBody = await request.text();

  if (secret) {
    const sig = request.headers.get("x-hub-signature-256");
    if (!verifySignature(secret, rawBody, sig)) {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
    }
  }

  if (!token) {
    return NextResponse.json({ error: "GITHUB_TOKEN not configured." }, { status: 500 });
  }

  const event = request.headers.get("x-github-event") ?? "unknown";
  const payload = JSON.parse(rawBody) as {
    action?: string;
    repository?: { name?: string; owner?: { login?: string } };
    pull_request?: { number?: number; head?: { ref?: string } };
    ref?: string;
  };

  const owner = payload.repository?.owner?.login;
  const repo = payload.repository?.name;
  if (!owner || !repo) {
    return NextResponse.json({ ignored: true, reason: "No repository in payload." });
  }

  const shouldScan =
    event === "push" ||
    (event === "pull_request" &&
      ["opened", "synchronize", "reopened"].includes(payload.action ?? ""));

  if (!shouldScan) {
    return NextResponse.json({ ignored: true, event });
  }

  const started = Date.now();
  const ref =
    payload.pull_request?.head?.ref ??
    payload.ref?.replace("refs/heads/", "") ??
    "main";

  const detectorsUsed: DetectorId[] = ["github", "rules-engine"];
  const { findings, notes } = await scanGitHubRepo({
    owner,
    repo,
    ref,
    token,
    pathsLimit: 20,
  });

  const response = assembleScanResponse({
    target: `${owner}/${repo}@${ref}`,
    findings,
    detectorsUsed,
    aiEnabled: false,
    started,
    notes: [`Webhook event: ${event}`, ...notes],
  });

  await persistScan(response, "github", "system-github-webhook");

  if (event === "pull_request" && payload.pull_request?.number) {
    await postPullRequestComment({
      token,
      owner,
      repo,
      issueNumber: payload.pull_request.number,
      result: response,
    }).catch(() => null);
  }

  return NextResponse.json({ ok: true, scanId: response.scanId, event });
}