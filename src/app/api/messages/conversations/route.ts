
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const createConversationSchema = z.object({
  recipientId: z.string().trim().min(1).max(128),
});

export async function GET() {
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

    const conversations = await prisma.privateConversation.findMany({
      where: {
        OR: [
          { participantOneId: user.id },
          { participantTwoId: user.id },
        ],
      },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        lastMessageAt: true,
        participantOne: {
          select: {
            id: true,
            name: true,
            username: true,
            lastSeenAt: true,
          },
        },
        participantTwo: {
          select: {
            id: true,
            name: true,
            username: true,
            lastSeenAt: true,
          },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            content: true,
            senderId: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            messages: {
              where: {
                recipientId: user.id,
                readAt: null,
              },
            },
          },
        },
      },
      orderBy: [
        { lastMessageAt: "desc" },
        { createdAt: "desc" },
      ],
    });

    const result = conversations.map((conversation) => {
      const otherParticipant =
        conversation.participantOne.id === user.id
          ? conversation.participantTwo
          : conversation.participantOne;

      return {
        id: conversation.id,
        createdAt: conversation.createdAt,
        updatedAt: conversation.updatedAt,
        lastMessageAt: conversation.lastMessageAt,
        otherParticipant,
        lastMessage: conversation.messages[0] ?? null,
        unreadCount: conversation._count.messages,
      };
    });

    return NextResponse.json(
      { conversations: result },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Private conversation retrieval failed:", error);

    return NextResponse.json(
      { error: "Unable to retrieve conversations right now." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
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

    const body = await request.json().catch(() => null);
    const parsed = createConversationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "A valid recipient ID is required." },
        { status: 400 }
      );
    }

    const recipientId = parsed.data.recipientId;

    if (recipientId === user.id) {
      return NextResponse.json(
        { error: "You cannot start a conversation with yourself." },
        { status: 400 }
      );
    }

    const recipient = await prisma.user.findFirst({
      where: {
        id: recipientId,
        isActive: true,
        isDemo: false,
      },
      select: {
        id: true,
      },
    });

    if (!recipient) {
      return NextResponse.json(
        { error: "This member is unavailable for messaging." },
        { status: 404 }
      );
    }

    const [participantOneId, participantTwoId] = [
      user.id,
      recipient.id,
    ].sort();

    const conversation = await prisma.privateConversation.upsert({
      where: {
        participantOneId_participantTwoId: {
          participantOneId,
          participantTwoId,
        },
      },
      create: {
        participantOneId,
        participantTwoId,
      },
      update: {},
      select: {
        id: true,
        createdAt: true,
        lastMessageAt: true,
        participantOne: {
          select: {
            id: true,
            name: true,
            username: true,
          },
        },
        participantTwo: {
          select: {
            id: true,
            name: true,
            username: true,
          },
        },
      },
    });

    const otherParticipant =
      conversation.participantOne.id === user.id
        ? conversation.participantTwo
        : conversation.participantOne;

    return NextResponse.json(
      {
        conversation: {
          id: conversation.id,
          createdAt: conversation.createdAt,
          lastMessageAt: conversation.lastMessageAt,
          otherParticipant,
        },
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Private conversation creation failed:", error);

    return NextResponse.json(
      { error: "Unable to start this conversation right now." },
      { status: 500 }
    );
  }
}
