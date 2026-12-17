
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ conversationId: string }>;
};

const messageSchema = z.object({
  content: z.string().trim().min(1).max(5000),
});

export async function GET(
  _request: NextRequest,
  context: RouteContext,
) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { error: "Messaging is unavailable for demo accounts." },
        { status: 403 },
      );
    }

    const { conversationId } = await context.params;

    const conversation = await prisma.privateConversation.findFirst({
      where: {
        id: conversationId,
        OR: [
          { participantOneId: user.id },
          { participantTwoId: user.id },
        ],
      },
      select: { id: true },
    });

    if (!conversation) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 },
      );
    }

    const messages = await prisma.privateMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        content: true,
        senderId: true,
        recipientId: true,
        createdAt: true,
        readAt: true,
      },
    });

    return NextResponse.json(
      { messages: messages.reverse() },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("GET messages error:", error);
    return NextResponse.json(
      { error: "Unable to load messages." },
      { status: 500 },
    );
  }
}

export async function POST(
  request: NextRequest,
  context: RouteContext,
) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { error: "Messaging is unavailable for demo accounts." },
        { status: 403 },
      );
    }

    const { conversationId } = await context.params;

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 },
      );
    }

    const parsed = messageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Message must contain between 1 and 5000 characters." },
        { status: 400 },
      );
    }

    const conversation = await prisma.privateConversation.findFirst({
      where: {
        id: conversationId,
        OR: [
          { participantOneId: user.id },
          { participantTwoId: user.id },
        ],
      },
      select: {
        id: true,
        participantOneId: true,
        participantTwoId: true,
      },
    });

    if (!conversation) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 },
      );
    }

    const recipientId =
      conversation.participantOneId === user.id
        ? conversation.participantTwoId
        : conversation.participantOneId;

    const recipient = await prisma.user.findFirst({
      where: {
        id: recipientId,
        isActive: true,
        isDemo: false,
      },
      select: { id: true },
    });

    if (!recipient) {
      return NextResponse.json(
        { error: "This member is no longer available for messaging." },
        { status: 403 },
      );
    }

    const message = await prisma.$transaction(async (tx) => {
      const createdMessage = await tx.privateMessage.create({
        data: {
          conversationId,
          senderId: user.id,
          recipientId,
          content: parsed.data.content,
        },
        select: {
          id: true,
          content: true,
          senderId: true,
          recipientId: true,
          createdAt: true,
          readAt: true,
        },
      });

      await tx.privateConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: createdMessage.createdAt },
      });

      return createdMessage;
    });

    return NextResponse.json(
      { message },
      {
        status: 201,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("POST message error:", error);
    return NextResponse.json(
      { error: "Unable to send message." },
      { status: 500 },
    );
  }
}
