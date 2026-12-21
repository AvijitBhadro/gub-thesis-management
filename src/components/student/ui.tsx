import { actionClass } from "@/components/auth/form-styles";
import type { ReactNode } from "react";
import type { ApplicationStatus } from "@/generated/prisma/enums";

export type Tone = "good" | "warning" | "neutral" | "info";

export const APPLICATION_STATUS: Record<ApplicationStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "Pending", tone: "warning" },
  UNDER_REVIEW: { label: "Under review", tone: "info" },
  ACCEPTED: { label: "Accepted by supervisor", tone: "good" },
  REJECTED: { label: "Not accepted", tone: "warning" },
  WITHDRAWN: { label: "Withdrawn", tone: "neutral" },
};

export const linkButtonClass = actionClass();

const TONE_CLASSES: Record<Tone, string> = {
  good: "border-brand/20 bg-positive text-brand-strong",
  warning: "border-amber-700/25 bg-caution text-amber-950",
  info: "border-decision/20 bg-info text-decision",
  neutral: "border-border bg-background text-foreground",
};

export function StatusBadge({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${TONE_CLASSES[tone]}`}
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {tone === "good" ? (
          <path d="m3 8.5 3.2 3.2L13 5" />
        ) : tone === "warning" ? (
          <path d="M8 3v6M8 12.5v.5" />
        ) : tone === "info" ? (
          <path d="M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Zm0 2.5V8l2.5 1.5" />
        ) : (
          <circle cx="8" cy="8" r="4.5" />
        )}
      </svg>
      {label}
    </span>
  );
}

export function Card({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="panel">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <h2 className="section-title">{title}</h2>
        {badge}
      </div>
      {children}
    </section>
  );
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="inset border border-dashed border-border py-4 text-center">
      <p className="font-medium">{title}</p>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </div>
  );
}
