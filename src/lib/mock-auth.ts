/**
 * FAIP prototype mock authentication.
 *
 * The project brief specifies a frontend-first prototype with clearly
 * non-production auth: users live in localStorage, passwords are stored in
 * plain text and nothing here is secure. A real backend replaces this module
 * later; its exports are the seam to swap.
 */

export type FaipRole = "individual-engineer" | "researcher" | "organisation";

export interface FaipPlanChoice {
  plan: "Free" | "Professional Team" | "Enterprise";
  billing: "monthly" | "annual";
  seats: number;
}

export interface FaipUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** Demo only — never do this in production. */
  password: string;
  role: FaipRole;
  jobTitle?: string;
  organisation?: string;
  usage?: string[];
  workspaceName?: string;
  teamSize?: number;
  companyName?: string;
  plan?: FaipPlanChoice | null;
  onboarded?: boolean;
  createdAt: string;
}

const USERS_KEY = "faip.mock.users";
const SESSION_KEY = "faip.mock.session";

export class MockAuthError extends Error {}

function readUsers(): FaipUser[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(window.localStorage.getItem(USERS_KEY) ?? "[]") as FaipUser[];
  } catch {
    return [];
  }
}

function writeUsers(users: FaipUser[]) {
  window.localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getCurrentUser(): FaipUser | null {
  if (typeof window === "undefined") return null;
  const id = window.localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  return readUsers().find((u) => u.id === id) ?? null;
}

export function signUp(input: {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role: FaipRole;
  companyName?: string;
}): FaipUser {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new MockAuthError("Enter a valid email address.");
  }
  if (input.password.length < 8) {
    throw new MockAuthError("Password must be at least 8 characters.");
  }
  const users = readUsers();
  if (users.some((u) => u.email === email)) {
    throw new MockAuthError("An account with this email already exists. Sign in instead.");
  }
  const user: FaipUser = {
    id: crypto.randomUUID(),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    email,
    password: input.password,
    role: input.role,
    ...(input.companyName ? { companyName: input.companyName } : {}),
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  writeUsers(users);
  window.localStorage.setItem(SESSION_KEY, user.id);
  return user;
}

export function signIn(email: string, password: string): FaipUser {
  const user = readUsers().find((u) => u.email === email.trim().toLowerCase());
  if (!user || user.password !== password) {
    throw new MockAuthError("Email or password is incorrect.");
  }
  window.localStorage.setItem(SESSION_KEY, user.id);
  return user;
}

export function signOut() {
  window.localStorage.removeItem(SESSION_KEY);
}

export function updateCurrentUser(
  patch: Partial<Omit<FaipUser, "id" | "email" | "password">>,
): FaipUser {
  const current = getCurrentUser();
  if (!current) throw new MockAuthError("No signed-in user.");
  const users = readUsers();
  const idx = users.findIndex((u) => u.id === current.id);
  users[idx] = { ...current, ...patch };
  writeUsers(users);
  return users[idx];
}

/** Seeds (once) and signs in a demonstration account for reviewers. */
export function signInDemoUser(): FaipUser {
  const demoEmail = "demo@faip.example";
  const users = readUsers();
  let demo = users.find((u) => u.email === demoEmail);
  if (!demo) {
    demo = {
      id: crypto.randomUUID(),
      firstName: "Daniel",
      lastName: "Demo",
      email: demoEmail,
      password: "demo-flow-2026",
      role: "individual-engineer",
      jobTitle: "Flow Assurance Engineer",
      createdAt: new Date().toISOString(),
    };
    users.push(demo);
    writeUsers(users);
  }
  window.localStorage.setItem(SESSION_KEY, demo.id);
  return demo;
}
