import { and, eq, gt, asc } from "drizzle-orm";
import type { ScopedDatabase } from "../../database/context.js";
import { memberships, organisations } from "../../database/schema.js";
export async function listOwnMemberships(
  db: ScopedDatabase,
  userId: string,
  limit: number,
  after?: string,
) {
  return db
    .select({
      id: memberships.id,
      organisationId: memberships.organisationId,
      userId: memberships.userId,
      role: memberships.role,
      status: memberships.status,
      acceptedAt: memberships.acceptedAt,
    })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), after ? gt(memberships.id, after) : undefined))
    .orderBy(asc(memberships.id))
    .limit(limit + 1);
}
export async function findOrganisation(db: ScopedDatabase, organisationId: string) {
  const [org] = await db
    .select({
      id: organisations.id,
      name: organisations.name,
      status: organisations.status,
      createdAt: organisations.createdAt,
      updatedAt: organisations.updatedAt,
    })
    .from(organisations)
    .where(eq(organisations.id, organisationId));
  return org;
}
