import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AccountStatus } from "@/generated/prisma/enums";
import {
  getSessionCookieOptions,
  signSessionToken,
  verifyDummyPassword,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation/auth";

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return NextResponse.json(
      {
        error: "Please enter a valid email address and password.",
        fieldErrors,
      },
      { status: 400 }
    );
  }

  const { email, password } = parsed.data;

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        passwordHash: true,
        createdAt: true,
      },
    });

    if (!user) {
      await verifyDummyPassword(password);
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.status === AccountStatus.PENDING || !user.role) {
      return NextResponse.json(
        { error: "Your account is waiting for Admin approval." },
        { status: 403 }
      );
    }

    if (user.status === AccountStatus.REJECTED) {
      return NextResponse.json(
        {
          error:
            "Your registration request was rejected. Please contact an administrator.",
        },
        { status: 403 }
      );
    }

    const token = await signSessionToken({
      sub: user.id,
      email: user.email,
      name: user.name,
    });

    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          status: user.status,
          createdAt: user.createdAt,
        },
      },
      { status: 200 }
    );

    response.cookies.set({
      ...getSessionCookieOptions(request),
      value: token,
    });

    return response;
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { error: "Unable to sign in right now. Please try again." },
      { status: 500 }
    );
  }
}
