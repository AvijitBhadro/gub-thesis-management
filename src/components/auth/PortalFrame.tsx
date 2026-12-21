"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Destination, Section } from "./navigation";
import { LogoutButton } from "./LogoutButton";

export function PortalBrand() {
  return <p className="flex min-w-0 items-center gap-2.5 font-semibold tracking-tight">
    <svg aria-hidden="true" viewBox="0 0 28 28" className="hidden size-8 shrink-0 sm:block" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
      <path d="m2 10 12-6 12 6-12 6-12-6zM6 12v7q8 6 16 0v-7" />
      <path className="text-accent" d="M26 10v9" />
    </svg>
    <span className="text-sm leading-tight sm:text-lg">GUB Thesis Management</span>
  </p>;
}

function Navigation({ sections, active, dismiss }: {
  sections: Section[]; active?: Destination; dismiss?: () => void;
}) {
  return <nav aria-label="Portal" className="space-y-6 px-3 py-6">
    {sections.map(section => <div key={section.title}>
      <p className="mb-2 px-3 text-xs font-semibold tracking-wider text-muted uppercase">{section.title}</p>
      <ul className="space-y-1">
        {section.items.map(item => <li key={item.href}>
          <Link href={item.href} prefetch={false} onNavigate={dismiss}
            aria-current={active === item ? "page" : undefined}
            className="flex min-h-control items-center gap-3 rounded-control border-l-[3px] border-transparent px-3 py-2 text-sm font-medium text-foreground hover:bg-background focus-visible:outline-2 focus-visible:outline-brand aria-[current]:border-brand aria-[current]:bg-positive aria-[current]:font-semibold aria-[current]:text-brand">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d={item.path} />
            </svg>
            {item.label}
          </Link>
        </li>)}
      </ul>
    </div>)}
  </nav>;
}

function Drawer({ name, role, sections, active }: {
  name: string; role: string; sections: Section[]; active?: Destination;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const dismiss = () => dialog.current?.close();

  useEffect(() => {
    const element = dialog.current!;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const resize = () => {
      if (desktop.matches && element.open) {
        element.close();
        document.querySelector<HTMLElement>('aside nav a[aria-current="page"]')?.focus();
      }
    };
    desktop.addEventListener("change", resize);
    return () => {
      desktop.removeEventListener("change", resize);
      element.close();
    };
  }, []);

  return <>
    <button type="button" ref={trigger} aria-label="Open navigation" aria-expanded={open}
      aria-controls={id} aria-haspopup="dialog" className="grid size-control shrink-0 place-items-center rounded-control hover:bg-white/10 focus-visible:outline-2 lg:hidden"
      onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M3 6h18M3 12h18M3 18h18" />
      </svg>
    </button>
    <dialog ref={dialog} id={id} aria-label="Portal navigation"
      className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-80 max-w-[90vw] overflow-y-auto overscroll-contain bg-surface text-foreground shadow-xl backdrop:bg-black/40"
      onClose={() => { setOpen(false); trigger.current?.focus({ preventScroll: true }); }}
      onClick={event => { if (event.target === event.currentTarget && event.clientX >= event.currentTarget.getBoundingClientRect().right) dismiss(); }}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const controls = event.currentTarget.querySelectorAll<HTMLElement>("button, a");
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && event.target === first) { event.preventDefault(); last.focus(); }
        if (!event.shiftKey && event.target === last) { event.preventDefault(); first.focus(); }
      }}>
      <div className="flex items-center justify-between gap-2 border-b border-border bg-background py-3 pr-3 pl-6">
        <div className="min-w-0 text-sm">
          <p className="font-semibold wrap-anywhere">{name}</p>
          <p className="text-muted">{role}</p>
        </div>
        <button type="button" aria-label="Close navigation" onClick={dismiss}
          className="grid size-control shrink-0 place-items-center rounded-control text-brand hover:bg-positive focus-visible:outline-2">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="m6 6 12 12M6 18 18 6" />
          </svg>
        </button>
      </div>
      {open && <Navigation sections={sections} active={active} dismiss={dismiss} />}
    </dialog>
  </>;
}

function Breadcrumbs({ home, matches, pathname, role }: {
  home: Destination; matches: Destination[]; pathname: string; role: string;
}) {
  if (pathname === home.href) {
    return <p className="text-xs font-semibold tracking-widest text-brand uppercase">{role} portal</p>;
  }
  const trail = [{ ...home, label: "Dashboard" }, ...matches];
  return <nav aria-label="Breadcrumb">
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
      {trail.map(item => <li key={item.href} className="flex items-center gap-2">
        {item.href === pathname ? <span aria-current="page">{item.label}</span> : <>
          <Link href={item.href} prefetch={false} className="rounded-sm font-medium text-brand hover:underline">{item.label}</Link>
          <svg aria-hidden="true" className="size-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="m4 2 4 4-4 4" />
          </svg>
        </>}
      </li>)}
      {!matches.some(item => item.href === pathname) &&
        <li aria-current="page">{pathname.endsWith("/new") ? "New" : "Details"}</li>}
    </ol>
  </nav>;
}

export function PortalFrame({ name, role, heading, sections, children }: {
  name: string; role: string; heading: string; sections: Section[]; children: ReactNode;
}) {
  const pathname = usePathname();
  const mainId = useId();
  // Match complete segments. For a case detail, the case list wins over the thesis list.
  const matches = sections.flatMap(section => section.items)
    .filter(item => pathname === item.href || pathname.startsWith(item.href + "/"))
    .sort((a, b) => a.href.length - b.href.length);
  const active = matches.at(-1);
  const narrow = pathname.endsWith("/new") || pathname.endsWith("/edit") ||
    pathname.endsWith("/profile") || pathname === "/admin/eligibility";
  return <div className="portal-frame flex min-h-screen flex-1 flex-col">
    <a href={`#${mainId}`} className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-30 focus:rounded-control focus:bg-surface focus:p-3">Skip to content</a>
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 bg-brand px-3 text-white sm:px-6">
      <div className="flex min-w-0 items-center gap-1 sm:gap-3">
        <Drawer name={name} role={role} sections={sections} active={active} />
        <PortalBrand />
      </div>
      <div className="flex shrink-0 items-center gap-5">
        <div className="hidden max-w-64 text-right sm:block">
          <p className="truncate text-sm font-semibold" title={name}>{name}</p>
          <p className="text-xs text-white/85">{role}</p>
        </div>
        <LogoutButton />
      </div>
    </header>
    <div className="flex flex-1">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:block">
        <div className="sticky top-16 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain">
          <Navigation sections={sections} active={active} />
        </div>
      </aside>
      <main id={mainId} tabIndex={-1} className={`mx-auto min-w-0 flex-1 px-4 py-5 focus:outline-none sm:px-6 sm:py-7 xl:px-9 ${narrow ? "max-w-4xl" : "max-w-7xl"}`}>
        <Breadcrumbs home={sections[0].items[0]} matches={matches} pathname={pathname} role={role} />
        <h1 className="page-title mt-2 mb-5">{heading}</h1>
        {children}
      </main>
    </div>
  </div>;
}
