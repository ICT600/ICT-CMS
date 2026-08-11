/**
 * Reset an administrator's password from the command line.
 *
 * The roadmap allows either a one-time emailed link or a documented CLI reset.
 * This CMS sends no email and adding an SMTP dependency to recover a password
 * is a large amount of machinery for a self-hosted product whose operator has
 * a terminal. So: the terminal.
 *
 * Access to this script means shell access to the server, which already means
 * access to the database and the `.env.local` file. It grants nothing that was
 * not already available - it only makes it survivable.
 *
 *   npm run auth:reset -- someone@example.com
 *   npm run auth:reset -- someone@example.com "a new long password"
 *
 * With no password given, one is generated and printed.
 */
import { config } from "dotenv";
config({ path: ".env.local", quiet: true });

import { randomBytes } from "node:crypto";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { MIN_PASSWORD_LENGTH } from "../src/lib/auth/policy";

const [email, providedPassword] = process.argv.slice(2);

if (!email) {
  console.error("Usage: npm run auth:reset -- <email> [new password]");
  process.exit(1);
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error("DATABASE_URL is not set. Is .env.local present?");
  process.exit(1);
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

/** Readable and long, rather than short and cryptic. Length is the control. */
function generatePassword(): string {
  return randomBytes(15).toString("base64url");
}

const password = providedPassword ?? generatePassword();

if (password.length < MIN_PASSWORD_LENGTH) {
  console.error(
    `That password is ${password.length} characters. The minimum is ${MIN_PASSWORD_LENGTH}.`
  );
  process.exit(1);
}

async function main(): Promise<void> {
  const user = await db.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });

  if (!user) {
    console.error(`No account with the email "${email}".`);
    const all = await db.user.findMany({ select: { email: true } });
    if (all.length > 0) {
      console.error("Accounts that do exist:");
      for (const row of all) console.error(`  ${row.email}`);
    }
    process.exitCode = 1;
    return;
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password) },
  });

  // Every session for this account is revoked. A password reset that leaves
  // the old sessions working has not actually taken the account back.
  const revoked = await db.session.deleteMany({ where: { userId: user.id } });

  console.log(`\nPassword reset for ${user.email}.`);
  if (!providedPassword) console.log(`New password: ${password}`);
  console.log(
    `${revoked.count} session${revoked.count === 1 ? "" : "s"} revoked — any signed-in browser must sign in again.\n`
  );
}

main()
  .catch((error) => {
    console.error("Password reset failed:", error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
