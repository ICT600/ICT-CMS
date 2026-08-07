import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

// The Prisma CLI does NOT read .env.local on its own - only Next.js does.
// We load it here explicitly so both the app and the CLI use one single
// secrets file, instead of having to keep .env and .env.local in sync.
loadEnv({ path: ".env.local", quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
