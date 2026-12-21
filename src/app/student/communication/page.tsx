import { Suspense } from "react";
import { DashboardLoading } from "@/components/auth/DashboardShell";
import { CommunicationView } from "@/components/continuing-theses/CommunicationView";
import { requireRole } from "@/lib/auth/dal";

export const metadata = { title: "Thesis communication" };

async function Content({ searchParams }: PageProps<"/student/communication">) {
  const user = await requireRole("STUDENT");
  return <CommunicationView user={user} params={await searchParams} />;
}

export default function Page(props: PageProps<"/student/communication">) {
  return <Suspense fallback={<DashboardLoading />}><Content {...props} /></Suspense>;
}
