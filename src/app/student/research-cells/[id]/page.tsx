import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { Facts, limitLabel, PortalLink, selectionLabel } from "@/components/research-cells/Details";
import { Card, EmptyState } from "@/components/student/ui";
import { toInterests } from "@/lib/applications/applicant";
import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Research cell details" };

async function Content({ params }: PageProps<"/student/research-cells/[id]">) {
  const user = await requireRole("STUDENT");
  const { id } = await params;
  const cell = await prisma.researchCell.findUnique({
    where: { id, isActive: true }, select: {
      name: true, code: true, description: true,
      faculty: {
        where: { faculty: { user: { isActive: true, role: "FACULTY" } } },
        orderBy: { faculty: { user: { name: "asc" } } },
        select: { facultyId: true, isHead: true, faculty: { select: {
          user: { select: { name: true } }, designation: true, department: true, researchInterests: true,
          selectionMethod: true, minCgpa: true, revisedTeamLimit: true,
        } } },
      },
    },
  });
  if (!cell) notFound();
  return (
    <DashboardShell role="STUDENT" name={user.name} heading={cell.name}>
      <div className="mt-6 space-y-4">
        <p className="break-words text-sm">{cell.description || cell.code}</p>
        <p className="text-sm text-muted"><PortalLink href="/student/proposals">View proposals and check team readiness</PortalLink>. Team limits show the maximum number of teams a supervisor can take. Places are checked at assignment.</p>
        {!cell.faculty.some(item => item.isHead) && <p className="text-sm text-muted">This cell cannot receive new proposals until an active Head is appointed.</p>}
        <h2 className="text-xl font-semibold">Affiliated faculty</h2>
        {cell.faculty.length ? cell.faculty.map(({ facultyId, faculty, isHead }) => (
          <Card key={facultyId} title={faculty.user.name} badge={isHead ? <span className="text-sm text-brand">Cell Head</span> : undefined}>
            <Facts items={[
              ["Designation", faculty.designation], ["Department", faculty.department],
              ["Research interests", toInterests(faculty.researchInterests).join(", ") || "Not listed"],
              ["Direct application selection method", selectionLabel(faculty.selectionMethod)],
              ...(faculty.selectionMethod === "MINIMUM_CGPA" ? [["Direct application minimum CGPA", faculty.minCgpa.toFixed(2)] as [string, string]] : []),
              ["Team limit for thesis proposals", limitLabel(faculty.revisedTeamLimit)],
            ]} />
            {faculty.revisedTeamLimit === 0 && <p className="mt-3 text-sm text-muted">Unavailable for new preferred-supervisor selections.</p>}
          </Card>
        )) : <EmptyState title="No active affiliated faculty">Faculty will appear here when active accounts are affiliated.</EmptyState>}
      </div>
    </DashboardShell>
  );
}

export default function Page(props: PageProps<"/student/research-cells/[id]">) {
  return <Suspense fallback={<DashboardLoading />}><Content {...props} /></Suspense>;
}
