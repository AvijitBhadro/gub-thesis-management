"use server";

import { revalidatePath } from "next/cache";
import type { AcademicActionState } from "@/actions/continuing-theses";
import { requireUser } from "@/lib/auth/dal";
import { AcademicOperationError } from "@/lib/continuing-theses/academic-write";
import { sendThesisMessage, type ConversationTarget } from "@/lib/continuing-theses/communication";

export async function sendMessage(target: ConversationTarget, _: AcademicActionState, form: FormData): Promise<AcademicActionState> {
  const user = await requireUser();
  const entries = form.getAll("message");
  if (user.role === "ADMIN") return { ok: false, message: "This conversation is unavailable." };
  if (entries.length !== 1 || typeof entries[0] !== "string") return { ok: false, message: "Enter a text message." };
  try {
    await sendThesisMessage(user, target, entries[0]);
  } catch (error) {
    return { ok: false, message: error instanceof AcademicOperationError ? error.message : "The message could not be sent. Refresh and try again." };
  }
  revalidatePath("/student/communication");
  revalidatePath("/faculty/supervision/communication");
  return { ok: true, message: "Message sent." };
}
