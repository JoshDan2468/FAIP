import { redirect } from "@tanstack/react-router";
import { getServerSession } from "@/lib/session";

/** Public account entry screens always resume an established session. */
export async function redirectAuthenticatedUser() {
  const user = await getServerSession();
  if (user) throw redirect({ to: user.registration.required ? "/onboarding" : "/app" });
}
