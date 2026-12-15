"use client";

import type { CategoryHealth } from "@/lib/types";

const toneStyles: Record<CategoryHealth["tone"], string> = {
  excellent: "bg-emerald-500",
  good: "bg-sky-500",
  warning: "bg-amber-500",
  critical: "bg-red-500",
};

const toneText: Record<CategoryHealth["tone"], string> = {
  excellent: "text-emerald-600 dark:text-emerald-400",
  good: "text-sky-600 dark:text-sky-400",
  warning: "text-amber-600 dark:text-amber-400",
  critical: "text-red-600 dark:text-red-400",
};

export function CategoryHealthBars({ categories }: { categories: CategoryHealth[] }) {
  if (categories.length === 0) return null;

  const poorest = categories[0];

  return (
    <div className="space-y-3">
      {poorest && poorest.passPercent < 75 ? (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          Weakest area: <strong>{poorest.label}</strong> at {poorest.passPercent}% — fix this
          first.
        </p>
      ) : null}
      <ul className="space-y-3">
        {categories.map((cat) => (
          <li key={cat.id}>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-foreground">{cat.label}</span>
              <span className={`font-mono tabular-nums ${toneText[cat.tone]}`}>
                {cat.passPercent}% pass
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-background">
              <div
                className={`h-full rounded-full transition-all ${toneStyles[cat.tone]}`}
                style={{ width: `${cat.passPercent}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}