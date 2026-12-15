import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/register-company")({
  beforeLoad: () => {
    throw redirect({ to: "/signup", search: { type: "company" } });
  },
});
