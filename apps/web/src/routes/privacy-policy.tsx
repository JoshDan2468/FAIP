import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthShell } from "@/components/auth/AuthShell";

export const Route = createFileRoute("/privacy-policy")({
  head: () => ({ meta: [{ title: "Privacy Policy — FAIP" }] }),
  component: PrivacyPolicy,
});

function PrivacyPolicy() {
  return (
    <AuthShell>
      <div className="auth-form-heading">
        <h1>Privacy Policy</h1>
        <p>
          FAIP's Privacy Policy is pending approval. Please wait for the published policy before
          registering outside of testing.
        </p>
      </div>
      <Link to="/signup" className="mt-6 inline-block underline">
        Return to registration
      </Link>
    </AuthShell>
  );
}
