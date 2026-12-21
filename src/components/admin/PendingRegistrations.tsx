"use client";

import { useActionState } from "react";
import { actionClass } from "@/components/auth/form-styles";
import { StatusBadge } from "@/components/student/ui";
import { approveStudent } from "@/actions/admin";
import type { PendingRegistration } from "@/lib/admin/registrations";
import { formatDateTime } from "@/lib/format";

export function PendingRegistrations({ registrations }: { registrations: PendingRegistration[] }) {
  const [state, formAction, pending] = useActionState(approveStudent, null);

  return (
    <section className="panel mt-5" aria-labelledby="pending-heading">
      <h2 id="pending-heading" className="section-title">Pending registrations</h2>
      {state && (
        <p
          role={state.status === "error" ? "alert" : "status"}
          className="feedback mt-3"
        >
          {state.message}
        </p>
      )}
      {registrations.length === 0 ? (
        <p className="mt-3 text-sm text-muted">There are no student registrations awaiting verification.</p>
      ) : (
        <form action={formAction} aria-busy={pending} className="mt-4">
          <table className="records" aria-labelledby="pending-heading">
            <thead>
              <tr>
                <th scope="col">Full name</th>
                <th scope="col">Student ID</th>
                <th scope="col">Email address</th>
                <th scope="col">Phone number</th>
                <th scope="col">Registered</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {registrations.map((registration) => (
                <tr key={registration.id}>
                  <th scope="row" className="font-semibold xl:min-w-28">{registration.name}</th>
                  <td>
                    <span aria-hidden="true" className="text-muted xl:hidden">Student ID</span>
                    {registration.student?.studentCode ?? "Unavailable"}
                  </td>
                  <td>
                    <span aria-hidden="true" className="text-muted xl:hidden">Email</span>
                    {registration.email}
                  </td>
                  <td className="xl:whitespace-nowrap">
                    <span aria-hidden="true" className="text-muted xl:hidden">Phone</span>
                    {registration.student?.phone ?? "Unavailable"}
                  </td>
                  <td>
                    <span aria-hidden="true" className="text-muted xl:hidden">Registered</span>
                    <time dateTime={registration.createdAt.toISOString()}>{formatDateTime(registration.createdAt)}</time>
                  </td>
                  <td className="xl:whitespace-nowrap">
                    <span aria-hidden="true" className="text-muted xl:hidden">Status</span>
                    <StatusBadge label="Pending" tone="warning" />
                  </td>
                  <td>
                    <button
                      type="submit"
                      name="userId"
                      value={registration.id}
                      disabled={pending}
                      aria-label={`Approve ${registration.name}`}
                      className={`${actionClass("decision")} w-full whitespace-nowrap xl:w-auto`}
                    >
                      Approve
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pending && <p role="status" className="mt-3 text-sm text-muted">Approving student account…</p>}
        </form>
      )}
    </section>
  );
}
