/**
 * Phase 2 verification script.
 *
 * Proves end-to-end that: the app can reach PostgreSQL, the migration created
 * the tables, and reading/writing through Prisma works. It creates a throwaway
 * project + page, reads them back, then deletes them so your database is left
 * exactly as it was found.
 *
 * Run with:  npm run db:test
 */
import { config as loadEnv } from "dotenv";

// Plain `tsx` is not Next.js, so it does not load .env.local automatically.
loadEnv({ path: ".env.local", quiet: true });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// Prisma 7 talks to PostgreSQL through a real driver ("driver adapter")
// rather than a bundled engine, so we must supply one.
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  console.log("1. Connecting to PostgreSQL...");
  await db.$connect();
  console.log("   OK - connected\n");

  console.log("2. Checking the migration created our tables...");
  const tables = await db.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;
  console.log("   Tables found:", tables.map((t) => t.table_name).join(", "), "\n");

  console.log("3. Writing a temporary project + page...");
  const project = await db.project.create({
    data: {
      name: "Connection Test Project",
      description: "Created by npm run db:test - safe to ignore.",
      slug: `connection-test-${Date.now()}`,
      pages: {
        create: {
          title: "Test Home",
          slug: "test-home",
          content: {
            type: "page",
            children: [
              {
                id: "test-hero",
                type: "hero",
                props: { heading: "It works", description: "Prisma can write JSON." },
              },
            ],
          },
        },
      },
    },
    include: { pages: true },
  });
  console.log(`   OK - project id ${project.id} with ${project.pages.length} page\n`);

  console.log("4. Reading it back...");
  const found = await db.project.findUnique({
    where: { id: project.id },
    include: { pages: true },
  });
  const page = found?.pages[0];
  console.log(`   Project : ${found?.name}`);
  console.log(`   Page    : ${page?.title} (status: ${page?.status})`);
  console.log(`   Content : ${JSON.stringify(page?.content)}\n`);

  console.log("5. Cleaning up...");
  // Deleting the project cascades to its pages (onDelete: Cascade in the schema).
  await db.project.delete({ where: { id: project.id } });
  const remaining = await db.project.count();
  console.log(`   OK - deleted. Projects left in database: ${remaining}\n`);

  console.log("ALL CHECKS PASSED - PostgreSQL + Prisma are working.");
}

main()
  .catch((error) => {
    console.error("\nDATABASE TEST FAILED\n");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
