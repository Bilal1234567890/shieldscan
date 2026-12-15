"use client";

import { useEffect, useState } from "react";
import type { StoredScan } from "@/lib/types";

export default function HistoryPage() {
  const [scans, setScans] = useState<StoredScan[]>([]);
  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState<{ ip: string; locationLabel?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/history")
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw new Error(data.error ?? "Could not load history");
        return data as {
          scans: StoredScan[];
          session: { ip: string; locationLabel?: string };
        };
      })
      .then((data) => {
        setScans(data.scans);
        setSession(data.session);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 lg:px-8">
      <h1 className="text-3xl font-semibold">My scan history</h1>
      <p className="mt-2 text-sm text-muted">
        Only scans from this device/browser are listed. No login required.
      </p>
      {session ? (
        <p className="mt-2 text-xs text-muted">
          This device: IP <span className="font-mono text-foreground">{session.ip}</span>
          {session.locationLabel ? ` · ${session.locationLabel}` : null}
        </p>
      ) : null}

      {loading ? (
        <p className="mt-8 text-muted">Loading…</p>
      ) : error ? (
        <p className="mt-8 text-red-600 dark:text-red-400">{error}</p>
      ) : (
        <div className="mt-8 overflow-x-auto rounded-lg border border-border">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-card text-muted">
              <tr>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Pass %</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Export</th>
              </tr>
            </thead>
            <tbody>
              {scans.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-muted">
                    No scans yet.
                  </td>
                </tr>
              ) : (
                scans.map((s) => (
                  <tr key={s.scanId} className="border-t border-border">
                    <td className="px-4 py-3 font-mono text-xs">{s.target}</td>
                    <td className="px-4 py-3">{s.kind}</td>
                    <td className="px-4 py-3">
                      <span
                        className={
                          s.summary.passPercent >= 75
                            ? "text-emerald-600 dark:text-emerald-400"
                            : s.summary.passPercent >= 50
                              ? "text-amber-600"
                              : "text-red-600"
                        }
                      >
                        {s.summary.passPercent}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {s.session?.locationLabel ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">{s.createdAt}</td>
                    <td className="px-4 py-3">
                      <a href={`/api/export/${s.scanId}?format=csv`} className="text-accent hover:underline">
                        CSV
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}