import { Suspense } from "react";
import { DashboardLoading } from "@/components/auth/DashboardShell";
import { CommunicationView } from "@/components/continuing-theses/CommunicationView";
import { requireRole } from "@/lib/auth/dal";

export const metadata = { title: "Supervision communication" };

async function Content({ searchParams }: PageProps<"/faculty/supervision/communication">) {
  const user = await requireRole("FACULTY");
  return <CommunicationView user={user} params={await searchParams} />;
}

export default function Page(props: PageProps<"/faculty/supervision/communication">) {
  return <Suspense fallback={<DashboardLoading />}><Content {...props} /></Suspense>;
}
