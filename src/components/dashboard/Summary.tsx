import Link from "next/link";

type Metric = { label: string; value: string | number; href?: string };

export function Summary({ items }: { items: Metric[] }) {
  return <dl className="panel grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
    {items.map(({ label, value, href }) => (
      <div key={label} className="relative min-w-0 border-l-2 border-border pl-3 first:border-brand">
        <dt className="text-sm text-muted">
          {href ? <Link href={href} prefetch={false} className="underline decoration-border underline-offset-4 after:absolute after:inset-0 hover:decoration-brand">{label}</Link> : label}
        </dt>
        <dd className="mt-1 text-xl font-semibold text-brand tabular-nums sm:text-2xl">{value}</dd>
      </div>
    ))}
  </dl>;
}
