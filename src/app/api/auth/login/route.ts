import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth";

const schema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9]{1,10}$/),
  password: z.string().min(1).max(128),
});

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter your username and password." },
        { status: 400 },
      );
    }

    const username = parsed.data.username.trim();
    const password = parsed.data.password;
    const user = await prisma.user.findFirst({ where: { username: { equals: username, mode: "insensitive" } } });

    if (
      !user ||
      !user.isActive ||
      !(await bcrypt.compare(password, user.passwordHash))
    ) {
      return NextResponse.json(
        { error: "Invalid user name or password." },
        { status: 401 },
      );
    }

    const token = await createSession(user.id, user.role);
    const response = NextResponse.json({
      ok: true,
      redirectTo: user.mustChangePassword ? "/first-login-setup" : "/dashboard",
    });

    response.cookies.set(
      SESSION_COOKIE,
      token,
      sessionCookieOptions,
    );

    return response;
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    console.error("Login failed:", error);

    return NextResponse.json(
      { error: "Login could not be completed." },
      { status: 500 },
    );
  }
}