
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE = "digital_world_session";
const SESSION_SECONDS = 60 * 60 * 24 * 7;

function getSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be configured with at least 32 characters.");
  }

  return new TextEncoder().encode(secret);
}

export async function createSession(userId: string, role: UserRole) {
  const user = await prisma.user.findUnique({ where: { id: userId, isActive: true }, select: { authVersion: true } });
  if (!user) throw new Error("Cannot create session for missing or inactive user.");
  return new SignJWT({ role, av: user.authVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_SECONDS}s`)
    .sign(getSecret());
}

export async function getAuthenticatedUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.av !== "number") return null;
    const user = await prisma.user.findUnique({ where: { id: payload.sub, isActive: true }, select: { id: true, name: true, email: true, role: true, emailVerified: true, createdAt: true, isDemo: true, authVersion: true, mustChangePassword: true, termsAccepted: true, termsAcceptedAt: true, termsVersion: true } });
    if (!user || user.authVersion !== payload.av) return null;
    const { authVersion: _authVersion, ...currentUser } = user;
    return currentUser;
  } catch { return null; }
}

export async function getCurrentUser() {
  const user = await getAuthenticatedUser();
  if (!user || user.mustChangePassword) return null;
  return user;
}

export async function requireUser() {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/first-login-setup");
  return user;
}
export async function requireRole(roles: UserRole[]) {
  const user = await requireUser();

  if (user.isDemo || !roles.includes(user.role)) {
    redirect("/dashboard");
  }

  return user;
}

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_SECONDS,
};
