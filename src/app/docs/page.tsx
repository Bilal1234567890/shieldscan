export default function DocsPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 text-foreground lg:px-8">
      <header>
        <h1 className="text-3xl font-semibold">User guide</h1>
        <p className="mt-2 text-muted">
          BMS Alpha Tech Hub Shield Scan — Developed by THE WEB DEVELOPER
        </p>
      </header>

      <section className="space-y-3 rounded-lg border border-border bg-card p-5">
        <h2 className="text-xl font-semibold">How to use (no login)</h2>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-muted">
          <li>Open the scanner and choose a tab: paste code, upload files, URL, dependencies, or GitHub.</li>
          <li>Click <strong className="text-foreground">Run scan</strong> and watch the progress bar reach 100%.</li>
          <li>Review pass rate (green = strong, red = fix first), file paths, and line hints in findings.</li>
          <li>Open <strong className="text-foreground">My history</strong> — only scans from your browser/device appear.</li>
          <li>Export JSON or CSV for compliance records.</li>
        </ol>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Uploads</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>Choose multiple files, an entire folder, or a .zip archive (max 15MB).</li>
          <li>Skipped automatically: <code className="text-foreground">node_modules</code>,{" "}
            <code className="text-foreground">.git</code>, build output folders.</li>
          <li>Syntax checks detect unclosed HTML/JSX tags, braces, and suspicious string lines.</li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Privacy</h2>
        <p className="text-sm text-muted">
          We do not use accounts or passwords. A secure cookie identifies your browser; your public IP
          and approximate city/country are stored with each scan so you can recognize your sessions in
          history. Other visitors cannot see your results.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Administrator setup</h2>
        <p className="text-sm text-muted">
          Sensitive integration values are configured only on the server and are{" "}
          <strong className="text-foreground">not shown</strong> in this guide:
        </p>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li>AI provider key — variable prefix <code>OPENAI_…</code></li>
          <li>GitHub automation — variables <code>GITHUB_…</code> (never paste tokens in the UI)</li>
          <li>Rust worker URL — optional high-performance scanner service</li>
          <li>Dynamic scan worker URL — optional containerized DAST</li>
        </ul>
        <p className="text-xs text-muted">
          Contact your administrator to enable these features. Public documentation intentionally omits
          secret values and webhook signing material.
        </p>
      </section>

      <section className="space-y-3 border-t border-border pt-6">
        <h2 className="text-xl font-semibold">Hosting & database</h2>
        <p className="text-sm text-muted">
          Host the app and APIs on <strong className="text-foreground">Vercel</strong>. Optional Rust
          worker on Railway/Fly.io. For production scan history, create{" "}
          <strong className="text-foreground">Neon</strong> or Supabase Postgres and set{" "}
          <code className="text-foreground">DATABASE_URL</code> in Vercel — see{" "}
          <code className="text-foreground">DEPLOY.md</code> in the repo for step-by-step commands.
        </p>
      </section>

      <section className="space-y-2 text-xs text-muted">
        <p>Architecture summary: Next.js UI + APIs; optional Rust and dynamic scan workers.</p>
        <p>Authorized testing only on systems you own or have permission to assess.</p>
      </section>
    </div>
  );
}