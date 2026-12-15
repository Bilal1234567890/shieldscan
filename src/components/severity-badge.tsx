import type { Severity } from "@/lib/types";

const styles: Record<Severity, string> = {
  critical: "bg-red-500/15 text-red-300 ring-red-500/40",
  high: "bg-orange-500/15 text-orange-200 ring-orange-500/40",
  medium: "bg-amber-500/15 text-amber-200 ring-amber-500/40",
  low: "bg-sky-500/15 text-sky-200 ring-sky-500/40",
  info: "bg-zinc-500/15 text-zinc-300 ring-zinc-500/30",
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide ring-1 ring-inset ${styles[severity]}`}
    >
      {severity}
    </span>
  );
}