import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type RouteContext = {
  params: Promise<{ conversationId: string }>;
};

export async function POST(
  _request: Request,
  context: RouteContext
) {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in first." },
        { status: 401 }
      );
    }

    if (user.isDemo) {
      return NextResponse.json(
        { error: "Messaging is not available for demo accounts." },
        { status: 403 }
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
      select: {
        id: true,
      },
    });

    if (!conversation) {
      return NextResponse.json(
        { error: "Conversation not found." },
        { status: 404 }
      );
    }

    const result = await prisma.privateMessage.updateMany({
      where: {
        conversationId: conversation.id,
        recipientId: user.id,
        readAt: null,
      },
      data: {
        readAt: new Date(),
      },
    });

    return NextResponse.json(
      {
        success: true,
        markedAsRead: result.count,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Private message read receipt update failed:", error);

    return NextResponse.json(
      { error: "Unable to update message read status." },
      { status: 500 }
    );
  }
}