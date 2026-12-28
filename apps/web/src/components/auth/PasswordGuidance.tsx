/** Advisory guidance only: the authentication service requires 12 to 128 characters. */
export function PasswordGuidance({ password, id }: { password: string; id: string }) {
  if (!password) return null;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) =>
    pattern.test(password),
  ).length;
  const level = password.length < 12 ? 1 : password.length >= 16 && variety >= 3 ? 3 : 2;
  const guidance =
    level === 1
      ? `${12 - password.length} more characters required`
      : level === 3
        ? "Longer and varied"
        : "Consider a longer, varied password";
  return (
    <div
      id={id}
      className="rounded-md border border-border bg-muted/40 p-3 text-xs text-muted-foreground"
    >
      <p className="font-medium text-foreground">Password guidance: {guidance}</p>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {[1, 2, 3].map((segment) => (
          <span
            key={segment}
            className={`h-1.5 flex-1 rounded-full ${segment <= level ? "bg-teal-strong" : "bg-border"}`}
          />
        ))}
      </div>
      <p className="mt-2">
        Use a unique password. Guidance does not guarantee strength. Only 12 to 128 characters are
        required.
      </p>
    </div>
  );
}
