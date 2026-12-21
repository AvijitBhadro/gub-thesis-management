import { DISPLAY_TIME_ZONE } from "@/config/academic";

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: DISPLAY_TIME_ZONE,
});

export function formatDateTime(date: Date) {
  return DATE_TIME.format(date);
}

// Keep the full reference recognizable in invitations, search and history.
export function teamReference(name: string) {
  return name.replace(/^Team ([A-F0-9]{8}-[A-F0-9]{4})$/, "Team ref. $1");
}

export function formatAcademicPeriodName(period: { semester: string; academicYear: number }) {
  return `${period.semester[0]}${period.semester.slice(1).toLowerCase()} ${period.academicYear}`;
}
