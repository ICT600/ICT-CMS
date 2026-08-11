import type { Metadata } from "next";

import { UsersManager } from "@/components/admin/users-manager";
import { PageHeader } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/guard";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage() {
  // The actions guard themselves, but this also gives us who "you" is.
  const actor = await requireUser("/admin/users");

  const users = await db.user.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, name: true, createdAt: true },
  });

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Users"
        description="Who can sign in to this CMS, and your own password."
      />

      <UsersManager
        users={users.map((user) => ({
          id: user.id,
          email: user.email,
          name: user.name,
          // Formatted on the server so the list does not shift on hydration.
          createdAt: user.createdAt.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
          }),
          isYou: user.id === actor.id,
        }))}
      />
    </div>
  );
}
