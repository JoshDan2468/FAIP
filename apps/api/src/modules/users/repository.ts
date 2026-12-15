import { eq } from "drizzle-orm";
import type { ScopedDatabase } from "../../database/context.js";
import { users } from "../../database/schema.js";
export async function findCurrentUser(db: ScopedDatabase, userId: string) {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      displayName: users.displayName,
      status: users.status,
      emailVerifiedAt: users.emailVerifiedAt,
      discipline: users.discipline,
      jobTitle: users.jobTitle,
      companyName: users.companyName,
      onboardingKind: users.onboardingKind,
      onboardingProjectName: users.onboardingProjectName,
      onboardingProjectId: users.onboardingProjectId,
      onboardingRequired: users.onboardingRequired,
      profileCompletedAt: users.profileCompletedAt,
    })
    .from(users)
    .where(eq(users.id, userId));
  return user;
}
