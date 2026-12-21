import Link from "next/link";
import type { ReactNode } from "react";

export function PortalLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} prefetch={false} className="portal-link">{children}</Link>;
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([name, value]) => (
        <div key={name} className="min-w-0 break-words">
          <dt className="text-muted">{name}</dt>
          <dd className="mt-0.5 font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function selectionLabel(method: "MINIMUM_CGPA" | "INTERVIEW" | "PROPOSAL_REVIEW") {
  return { MINIMUM_CGPA: "Minimum CGPA", INTERVIEW: "Interview", PROPOSAL_REVIEW: "Proposal review" }[method];
}

export function limitLabel(limit: number | null) {
  if (limit === null) return "No numerical limit configured";
  if (limit === 0) return "0 teams (no new allocations)";
  return `${limit} ${limit === 1 ? "team" : "teams"}`;
}
