"use client";

export function ScanProgressBar({
  percent,
  label,
  active,
}: {
  percent: number;
  label: string;
  active: boolean;
}) {
  const clamped = Math.min(100, Math.max(0, Math.round(percent)));
  const barColor =
    clamped >= 90
      ? "bg-emerald-500"
      : clamped >= 70
        ? "bg-sky-500"
        : clamped >= 45
          ? "bg-amber-500"
          : "bg-red-500";

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className={active ? "text-foreground" : "text-muted"}>{label}</span>
        <span className={`font-mono tabular-nums ${active ? "text-emerald-600 dark:text-emerald-400" : "text-muted"}`}>
          {clamped}%
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-background ring-1 ring-border">
        <div
          className={`h-full rounded-full transition-all duration-500 ease-out ${barColor} ${
            active ? "opacity-100" : "opacity-50"
          }`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}