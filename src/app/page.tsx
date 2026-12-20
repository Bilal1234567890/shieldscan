import Link from "next/link";
import { ScannerWorkspace } from "@/components/scanner-workspace";

export default function Home() {
  return (
    <div>
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-10 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="max-w-2xl text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                Security analysis for code, uploads, and live applications
              </h1>
              <p className="mt-3 max-w-2xl text-base text-muted">
                BMS Alpha Tech Hub Shield Scan checks your source for vulnerabilities, scans uploaded
                folders and zip archives, validates syntax (including missing HTML tags), and reports
                pass rates with clear priorities.
              </p>
            </div>
            <Link href="/explain" className="explain-cta inline-flex items-center justify-center rounded-full bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-lg hover:bg-emerald-500">
              Explain your code here
            </Link>
          </div>
          <dl className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-md border border-border bg-background p-4">
              <dt className="text-xs font-semibold uppercase text-muted">Uploads</dt>
              <dd className="mt-1 text-sm">Files, folders, .zip</dd>
            </div>
            <div className="rounded-md border border-border bg-background p-4">
              <dt className="text-xs font-semibold uppercase text-muted">Syntax</dt>
              <dd className="mt-1 text-sm">Tags, brackets, strings</dd>
            </div>
            <div className="rounded-md border border-border bg-background p-4">
              <dt className="text-xs font-semibold uppercase text-muted">Architecture</dt>
              <dd className="mt-1 text-sm">
                <a href="/architecture" className="text-accent hover:underline">
                  Live 3D system map
                </a>
              </dd>
            </div>
          </dl>
        </div>
      </section>
      <ScannerWorkspace />
    </div>
  );
}