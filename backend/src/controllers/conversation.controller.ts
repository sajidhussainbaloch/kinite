import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { audit } from '../utils/audit';
import { getIO } from '../lib/socket';
import { isUserOnline } from '../sockets';

const startDirectSchema = z.object({
  userId: z.string().min(1),
});

export const listConversations = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;

  const memberships = await prisma.conversationMember.findMany({
    where: { userId },
    select: { conversationId: true, lastReadAt: true, isPinned: true, conversation: { select: { type: true } } },
  });

  const conversations = await prisma.conversation.findMany({
    where: { members: { some: { userId } } },
    include: {
      members: {
        include: { user: { select: {
          id: true, fullName: true, profilePicture: true, jobTitle: true, lastSeen: true, status: true, employeeId: true,
        } } },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        include: { sender: { select: { id: true, fullName: true, profilePicture: true } }, reads: { select: { userId: true } } },
      },
      _count: { select: { messages: true } },
    },
    orderBy: { updatedAt: 'desc' },
  });

  const data = await Promise.all(
    conversations.map(async (c) => {
      const lastReadAt = memberships.find((m) => m.conversationId === c.id)?.lastReadAt ?? null;
      const unread = await prisma.message.count({
        where: { conversationId: c.id, senderId: { not: userId }, deletedAt: null, ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}) },
      });

      let name = c.name;
      let picture = c.picture;
      let subtitle = c.type === 'GROUP' || c.type === 'CHANNEL' ? `${c._count.messages} messages` : undefined;
      let online = false;

      if (c.type === 'DIRECT') {
        const other = c.members.find((m) => m.user.id !== userId)?.user;
        name = other?.fullName ?? 'Unknown';
        picture = other?.profilePicture ?? null;
        online = isUserOnline(other?.id ?? '');
      }

      const last = c.messages[0];
      return {
        id: c.id,
        type: c.type,
        name,
        picture,
        subtitle,
        online,
        pinned: memberships.find((m) => m.conversationId === c.id)?.isPinned ?? false,
        unreadCount: unread,
        lastMessage: last
          ? {
              id: last.id,
              content: last.content,
              type: last.type,
              fileName: last.fileName,
              createdAt: last.createdAt,
              senderId: last.senderId,
              senderName: last.sender.fullName,
            }
          : null,
        updatedAt: c.updatedAt,
      };
    })
  );

  res.json({ data });
});

export const startDirect = asyncHandler(async (req: Request, res: Response) => {
  const { userId } = startDirectSchema.parse(req.body);
  const meId = req.userId!;
  if (userId === meId) throw ApiError.badRequest('Cannot message yourself');

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw ApiError.notFound('User not found');
  if (target.status === 'DISABLED') throw ApiError.forbidden('User is disabled');

  const existing = await prisma.conversation.findFirst({
    where: {
      type: 'DIRECT',
      AND: [
        { members: { some: { userId: meId } } },
        { members: { some: { userId } } },
      ],
    },
    select: { id: true },
  });

  if (existing) {
    return res.json({ data: { conversationId: existing.id, created: false } });
  }

  const conversation = await prisma.conversation.create({
    data: {
      type: 'DIRECT',
      createdById: meId,
      members: { create: [{ userId: meId }, { userId }] },
    },
  });

  await audit({ userId: meId, action: 'DIRECT_CREATED', entity: 'conversation', entityId: conversation.id });
  getIO().to(`user:${userId}`).emit('conversation:new', { conversationId: conversation.id });
  res.json({ data: { conversationId: conversation.id, created: true } });
});

export const getConversation = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const conversation = await prisma.conversation.findFirst({
    where: { id: req.params.id, members: { some: { userId } } },
    include: {
      members: { include: { user: { select: {
        id: true, fullName: true, profilePicture: true, jobTitle: true, lastSeen: true, status: true, employeeId: true, email: true,
      } } } },
    },
  });
  if (!conversation) throw ApiError.notFound('Conversation not found');

  res.json({
    data: {
      id: conversation.id,
      type: conversation.type,
      name: conversation.name,
      description: conversation.description,
      picture: conversation.picture,
      createdAt: conversation.createdAt,
      members: conversation.members.map((m) => ({
        ...m.user,
        memberRole: m.role,
        online: isUserOnline(m.user.id),
      })),
    },
  });
});

export const getMessages = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const conversationId = req.params.id;
  const before = req.query.before as string | undefined;
  const limit = Math.min(parseInt((req.query.limit as string) ?? '50', 10), 200);

  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!membership) throw ApiError.forbidden();

  const messages = await prisma.message.findMany({
    where: {
      conversationId,
      deletedAt: null,
      ...(before ? { createdAt: { lt: new Date(before) } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      sender: { select: { id: true, fullName: true, profilePicture: true, employeeId: true, role: true } },
      replyTo: { select: { id: true, content: true, type: true, sender: { select: { id: true, fullName: true } } } },
      reads: { select: { userId: true, readAt: true } },
      reactions: { include: { user: { select: { id: true, fullName: true } } } },
    },
  });

  res.json({ data: messages.reverse() });
});

export const markConversationRead = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const conversationId = req.params.id;

  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!membership) throw ApiError.forbidden();

  const unreadMessages = await prisma.message.findMany({
    where: { conversationId, senderId: { not: userId }, deletedAt: null, reads: { none: { userId } } },
    select: { id: true },
    take: 500,
  });
  if (unreadMessages.length > 0) {
    await prisma.messageRead.createMany({
      data: unreadMessages.map((m) => ({ messageId: m.id, userId })),
      skipDuplicates: true,
    });
  }
  await prisma.conversationMember.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: new Date() },
  });

  const otherSenders = await prisma.message.findMany({
    where: { conversationId, senderId: { not: userId } },
    select: { senderId: true },
    distinct: ['senderId'],
  });
  for (const s of otherSenders) {
    getIO().to(`user:${s.senderId}`).emit('message:read', { conversationId, readerId: userId });
  }

  res.json({ data: { ok: true } });
});