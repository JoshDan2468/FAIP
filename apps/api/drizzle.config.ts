import { defineConfig } from "drizzle-kit";
// Generation is offline: no DB URL and no push command.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/database/schema.ts",
  out: "./migrations",
  strict: true,
  verbose: true,
});
