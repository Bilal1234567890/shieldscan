"use client";

import Image from "next/image";
import Link from "next/link";
import { ThemeProvider, useTheme } from "./theme-provider";

function ShellChrome({ children }: { children: React.ReactNode }) {
  const { theme, toggle } = useTheme();

  return (
    <>
      <header className="border-b border-border bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <Image
              src="/bms-profile.jpg"
              alt="BMS Alpha Tech Hub"
              width={44}
              height={44}
              className="h-11 w-11 rounded-full border-2 border-emerald-500 object-cover object-top shadow-sm"
              priority
            />
            <span>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted">
                Alpha Tech Hub
              </span>
              <span className="text-lg font-semibold text-foreground">Shield Scan</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <nav className="flex flex-wrap items-center gap-4 text-sm text-muted">
              <Link href="/" className="hover:text-foreground">
                Scanner
              </Link>
              <Link href="/explain" className="hover:text-foreground">
                Explain code
              </Link>
              <Link href="/architecture" className="hover:text-foreground">
                3D map
              </Link>
              <Link href="/history" className="hover:text-foreground">
                My history
              </Link>
              <Link href="/docs" className="hover:text-foreground">
                Guide
              </Link>
            </nav>
            <button
              type="button"
              onClick={toggle}
              className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground"
              aria-label="Toggle theme"
            >
              {theme === "light" ? "Dark" : "Light"} mode
            </button>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-card px-4 py-6 text-center text-xs text-muted">
        <p>
          Developed by <span className="font-medium text-accent">THE WEB DEVELOPER</span>
        </p>
        <p className="mt-1">BMS Alpha Tech Hub · No login · Private history per device</p>
      </footer>
    </>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <ShellChrome>{children}</ShellChrome>
      </div>
    </ThemeProvider>
  );
}