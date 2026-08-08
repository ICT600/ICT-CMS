/**
 * Creates a demo project so the dashboard has something to show before the
 * setup wizard exists.
 *
 * Safe to run more than once: if a project already exists it does nothing.
 *
 * Run with:  npm run db:seed
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const existing = await db.project.findFirst();

  if (existing) {
    console.log(`Project already exists: "${existing.name}" - nothing to do.`);
    return;
  }

  const project = await db.project.create({
    data: {
      name: "My Website",
      description: "A demo project created by npm run db:seed.",
      slug: "my-website",
      pages: {
        create: [
          {
            title: "Home",
            slug: "home",
            status: "PUBLISHED",
            content: {
              type: "page",
              children: [
                {
                  id: "hero-1",
                  type: "hero",
                  props: {
                    heading: "Welcome to your new site",
                    description: "Built with the AI CMS.",
                    buttonText: "Get started",
                    buttonUrl: "/contact",
                  },
                },
              ],
            },
          },
          {
            title: "About",
            slug: "about",
            status: "DRAFT",
            content: { type: "page", children: [] },
          },
        ],
      },
    },
    include: { pages: true },
  });

  console.log(`Created project "${project.name}" with ${project.pages.length} pages.`);
  console.log("Open http://localhost:3000/admin to see it.");
}

main()
  .catch((error) => {
    console.error("\nSEED FAILED\n");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
