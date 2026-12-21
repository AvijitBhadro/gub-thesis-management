import { DASHBOARD_BY_ROLE, type PortalRole } from "@/config/auth";

const icons = {
  dashboard: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  profile: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1",
  people: "M13 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 20a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 4 6",
  calendar: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4M17 3v4M3 10h18M7 15h3",
  cells: "M9 3h6v5H9zM2 16h7v5H2zM15 16h7v5h-7zM12 8v4M5.5 16v-4h13v4",
  settings: "M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z",
  thesis: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14",
  file: "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h4",
  message: "M6 4h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-8l-6 3v-4a3 3 0 0 1-1-2V7a3 3 0 0 1 3-3ZM8 9h8M8 13h5",
  transfer: "M3 7h17l-4-4M21 17H4l4 4",
  assign: "M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1M16 10l2 2 4-5",
  withdraw: "M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20a6 6 0 0 1 6-6h1a6 6 0 0 1 6 6M16 10h6",
  review: "M8 5H5v16h14V5h-3M8 3h8v4H8zM8 14l3 3 5-6",
  send: "M3 10 21 3l-7 18-4-7zM10 14 21 3",
};

export type Destination = { href: string; label: string; path: string };
export type Section = { title: string; items: Destination[] };

function item(href: string, label: string, icon: keyof typeof icons): Destination {
  return { href, label, path: icons[icon] };
}

// Constructed on the server from the authenticated role and current appointments.
export function portalSections(role: PortalRole, isHead: boolean): Section[] {
  const dashboard = item(DASHBOARD_BY_ROLE[role], "Dashboard", "dashboard");
  if (role === "ADMIN") return [
    { title: "Administration", items: [
      dashboard,
      item("/admin/verification", "Student verification", "assign"),
      item("/admin/faculty", "Faculty", "people"),
      item("/admin/research-cells", "Research cells", "cells"),
    ] },
    { title: "Academic settings", items: [
      item("/admin/academic-periods", "Academic periods", "calendar"),
      item("/admin/eligibility", "Thesis eligibility", "settings"),
    ] },
    { title: "Thesis management", items: [
      item("/admin/theses", "Continuing theses", "thesis"),
      item("/admin/theses/membership-changes", "Team transfers", "transfer"),
      item("/admin/theses/reassignments", "Reassignments", "assign"),
      item("/admin/theses/withdrawal-interventions", "Withdrawals", "withdraw"),
    ] },
  ];
  if (role === "STUDENT") return [
    { title: "Overview", items: [dashboard, item("/student/profile", "Profile", "profile")] },
    { title: "My thesis", items: [
      item("/student/team", "Team", "people"),
      item("/student/proposals", "Proposals", "file"),
      item("/student/thesis", "Current thesis", "thesis"),
      item("/student/communication", "Communication", "message"),
    ] },
    { title: "Supervision", items: [
      item("/student/research-cells", "Research cells", "cells"),
      item("/student/faculty", "Faculty directory", "people"),
      item("/student/applications", "Direct applications", "send"),
    ] },
  ];
  const sections = [
    { title: "Overview", items: [dashboard, item("/faculty/profile", "Faculty profile", "profile")] },
    { title: "Supervision", items: [
      item("/faculty/supervision", "Confirmed supervision", "thesis"),
      item("/faculty/supervision/communication", "Communication", "message"),
    ] },
  ];
  if (isHead) sections.push({ title: "Research Cell Head", items: [
    item("/faculty/review", "Review proposals", "review"),
    item("/faculty/review/reassignments", "Reassignments", "transfer"),
  ] });
  return sections;
}
