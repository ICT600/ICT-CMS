/**
 * Creates (or refreshes) a "Component showcase" page containing one of every
 * block type, so the renderer can be checked end to end.
 *
 * Run with:  npm run db:demo
 */
import { config as loadEnv } from "dotenv";

loadEnv({ path: ".env.local", quiet: true });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const SLUG = "component-showcase";

const content = {
  type: "page",
  children: [
    {
      id: "hero-demo01",
      type: "hero",
      props: {
        heading: "AI-Powered Logistics",
        description:
          "Move freight faster with automated planning, live tracking and fewer phone calls.",
        buttonText: "Get started",
        buttonUrl: "/contact",
        background: "neutral",
        paddingY: "xl",
        align: "center",
      },
    },
    {
      id: "features-demo01",
      type: "features",
      props: {
        title: "What we do",
        description: "Six services that cover the whole shipment lifecycle.",
        columns: "3",
        items: [
          { title: "Route planning", description: "Optimal routes in seconds, not hours." },
          { title: "Live tracking", description: "Every shipment, visible end to end." },
          { title: "Automated quotes", description: "Instant pricing from your rate cards." },
          { title: "Customs paperwork", description: "Documents prepared and checked." },
          { title: "Warehouse sync", description: "Stock levels that match reality." },
          { title: "Carrier network", description: "Vetted partners in 40 countries." },
        ],
        background: "white",
        paddingY: "lg",
        align: "center",
      },
    },
    {
      id: "stats-demo01",
      type: "stats",
      props: {
        title: "Measured results",
        items: [
          { value: "99.2%", label: "On-time delivery" },
          { value: "24/7", label: "Support coverage" },
          { value: "150+", label: "Active customers" },
          { value: "40", label: "Countries served" },
        ],
        background: "dark",
        paddingY: "lg",
        align: "center",
      },
    },
    {
      id: "heading-demo01",
      type: "heading",
      props: {
        text: "How it works",
        level: "h2",
        background: "white",
        paddingY: "md",
        align: "left",
      },
    },
    {
      id: "text-demo01",
      type: "text",
      props: {
        content:
          "Connect your existing systems and we handle the rest. No migration project, no rip and replace.\n\nMost customers are running live within a fortnight.",
        background: "white",
        paddingY: "none",
        align: "left",
      },
    },
    {
      id: "image-demo01",
      type: "image",
      props: {
        src: "",
        alt: "",
        caption: "Image blocks show this placeholder until a file is chosen.",
        width: "wide",
        background: "white",
        paddingY: "md",
        align: "center",
      },
    },
    {
      id: "button-demo01",
      type: "button",
      props: {
        text: "Read the documentation",
        url: "/docs",
        variant: "secondary",
        background: "white",
        paddingY: "md",
        align: "left",
      },
    },
    {
      id: "testimonials-demo01",
      type: "testimonials",
      props: {
        title: "What our customers say",
        items: [
          {
            quote: "We cut planning time by two thirds in the first month.",
            author: "Operations lead",
            role: "National haulier",
          },
          {
            quote: "The tracking alone paid for it.",
            author: "Logistics manager",
            role: "Retail group",
          },
        ],
        background: "neutral",
        paddingY: "lg",
        align: "center",
      },
    },
    {
      id: "cta-demo01",
      type: "cta",
      props: {
        heading: "Ready to see it on your routes?",
        description: "Book a walkthrough with your own shipment data.",
        buttonText: "Book a demo",
        buttonUrl: "/contact",
        background: "accent",
        paddingY: "lg",
        align: "center",
      },
    },
  ],
};

async function main() {
  const project = await db.project.findFirst({ orderBy: { createdAt: "asc" } });

  if (!project) {
    console.error("No project found. Run `npm run db:seed` first.");
    process.exitCode = 1;
    return;
  }

  const page = await db.page.upsert({
    where: { projectId_slug: { projectId: project.id, slug: SLUG } },
    update: { content, title: "Component showcase", status: "PUBLISHED" },
    create: {
      projectId: project.id,
      title: "Component showcase",
      slug: SLUG,
      status: "PUBLISHED",
      content,
    },
  });

  console.log(
    `Page "${page.title}" ready with ${content.children.length} components.`
  );
  console.log(`Preview: http://localhost:3000/preview/${page.id}`);
}

main()
  .catch((error) => {
    console.error("\nDEMO PAGE FAILED\n");
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
