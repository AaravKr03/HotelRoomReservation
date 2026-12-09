import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ensureDatabaseSeeded } from "@/lib/seedDb";

export const DEMO_SANDBOX_EMAIL = "aarav@sandbox.avelo";

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  try {
    const expectedBuf = Buffer.from(hexHash, "hex");
    const candidateBuf = crypto.scryptSync(password, salt, 64);
    if (expectedBuf.length !== candidateBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, candidateBuf);
  } catch {
    return false;
  }
}

export async function ensureDemoGuestUser() {
  await ensureDatabaseSeeded();
  let demo = await prisma.guestUser.findUnique({
    where: { email: DEMO_SANDBOX_EMAIL },
  });

  if (!demo) {
    demo = await prisma.guestUser.create({
      data: {
        name: "Aarav",
        email: DEMO_SANDBOX_EMAIL,
        passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
        avatarUrl: "/images/aarav-avatar.jpg",
        isDemo: true,
      },
    });
  }

  // Bind the seeded sample reservation solely to the demo sandbox account
  await prisma.reservation.updateMany({
    where: { confirmationCode: "HTL-8492K", guestUserId: null },
    data: { guestUserId: demo.id },
  });

  return demo;
}
