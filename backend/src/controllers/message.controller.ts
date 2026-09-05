import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { getIO } from '../lib/socket';

const sendSchema = z.object({
  conversationId: z.string().min(1),
  content: z.string().min(1).max(10000),
  replyToId: z.string().optional(),
  mentions: z.array(z.string()).optional(),
});

const mediaSchema = z.object({
  conversationId: z.string().min(1),
  type: z.enum(['IMAGE', 'FILE', 'AUDIO', 'VIDEO']),
  content: z.string().max(10000).optional(),
  replyToId: z.string().optional(),
});

const editSchema = z.object({
  content: z.string().min(1).max(10000),
});

const reactionSchema = z.object({
  emoji: z.string().min(1).max(16),
});

const forwardSchema = z.object({
  conversationId: z.string().min(1),
});

async function resolveConversation(userId: string, conversationId: string) {
  const membership = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!membership) throw ApiError.forbidden();
  return membership;
}

function messagePayload(msg: any) {
  return {
    id: msg.id,
    conversationId: msg.conversationId,
    senderId: msg.senderId,
    type: msg.type,
    content: msg.content,
    mediaUrl: msg.mediaUrl,
    fileName: msg.fileName,
    fileSize: msg.fileSize,
    fileMime: msg.fileMime,
    replyToId: msg.replyToId,
    createdAt: msg.createdAt,
    updatedAt: msg.updatedAt,
    sender: msg.sender
      ? { id: msg.sender.id, fullName: msg.sender.fullName, profilePicture: msg.sender.profilePicture }
      : undefined,
    replyTo: msg.replyTo
      ? { id: msg.replyTo.id, content: msg.replyTo.content, type: msg.replyTo.type, sender: msg.replyTo.sender ? { id: msg.replyTo.sender.id, fullName: msg.replyTo.sender.fullName } : undefined }
      : undefined,
  };
}

async function emitMessage(msg: any) {
  const members = await prisma.conversationMember.findMany({
    where: { conversationId: msg.conversationId },
    select: { userId: true },
  });

  for (const m of members) {
    getIO().to(`user:${m.userId}`).emit('message:new', messagePayload(msg));
  }

  const targets = members.filter((m) => m.userId !== msg.senderId).map((m) => m.userId);
  if (targets.length > 0) {
    const conversation = await prisma.conversation.findUnique({
      where: { id: msg.conversationId },
      include: { members: { include: { user: { select: { id: true, fullName: true, profilePicture: true } } } } },
    });
    const sender = conversation?.members.find((m) => m.userId === msg.senderId)?.user;
    const title = conversation?.type === 'DIRECT' ? 'New message' : `${conversation?.name ?? 'Group'}`;
    const body =
      msg.type === 'TEXT'
        ? (msg.content ?? '').slice(0, 120)
        : `Sent ${msg.type.toLowerCase()} file`;

    await prisma.notification.createMany({
      data: targets.map((userId) => ({
        userId,
        type: 'MESSAGE',
        title,
        body,
        link: `/chat/${msg.conversationId}`,
      })),
      skipDuplicates: false,
    });

    for (const userId of targets) {
      getIO().to(`user:${userId}`).emit('notification:new', {
        type: 'MESSAGE',
        title,
        body,
        link: `/chat/${msg.conversationId}`,
        senderName: sender?.fullName,
      });
    }
  }
}

export const sendMessage = asyncHandler(async (req: Request, res: Response) => {
  const { conversationId, content, replyToId, mentions } = sendSchema.parse(req.body);
  const userId = req.userId!;
  await resolveConversation(userId, conversationId);

  const msg = await prisma.message.create({
    data: {
      conversationId,
      senderId: userId,
      type: 'TEXT',
      content,
      replyToId,
    },
    include: { sender: { select: { id: true, fullName: true, profilePicture: true } }, replyTo: { include: { sender: { select: { id: true, fullName: true } } } } },
  });

  await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
  await emitMessage(msg);

  if (mentions && mentions.length > 0) {
    await notifyMentions(conversationId, msg, mentions, userId);
  }

  res.status(201).json({ data: messagePayload(msg) });
});

export const sendMediaMessage = asyncHandler(async (req: Request, res: Response) => {
  const { conversationId, type, content, replyToId } = mediaSchema.parse(req.body);
  const userId = req.userId!;
  await resolveConversation(userId, conversationId);

  const file = req.file;
  if (!file) throw ApiError.badRequest('No file uploaded');

  const { getStorage } = await import('../lib/storage');
  const { nanoid } = await import('nanoid');
  const key = `messages/${conversationId}/${nanoid(16)}${ext(file.originalname)}`;
  const stored = await getStorage().save(file.path, key, file.mimetype);

  const fileRecord = await prisma.file.create({
    data: {
      name: file.originalname,
      key,
      size: file.size,
      mime: file.mimetype,
      uploadedById: userId,
      conversationId,
    },
  });

  const mediaUrl = stored.url ?? `/api/files/serve/${key}`;

  const msg = await prisma.message.create({
    data: {
      conversationId,
      senderId: userId,
      type,
      content,
      replyToId,
      mediaUrl,
      mediaKey: key,
      fileName: file.originalname,
      fileSize: file.size,
      fileMime: file.mimetype,
    },
    include: { sender: { select: { id: true, fullName: true, profilePicture: true } }, replyTo: { include: { sender: { select: { id: true, fullName: true } } } } },
  });

  await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
  await emitMessage(msg);

  res.status(201).json({ data: { ...messagePayload(msg), fileId: fileRecord.id } });
});

export const editMessage = asyncHandler(async (req: Request, res: Response) => {
  const { content } = editSchema.parse(req.body);
  const userId = req.userId!;

  const msg = await prisma.message.findUnique({ where: { id: req.params.id } });
  if (!msg) throw ApiError.notFound('Message not found');
  if (msg.senderId !== userId) throw ApiError.forbidden();
  if (msg.deletedAt) throw ApiError.badRequest('Message was deleted');
  if (msg.type !== 'TEXT') throw ApiError.badRequest('Only text messages can be edited');

  const updated = await prisma.message.update({
    where: { id: msg.id },
    data: { content },
    include: { sender: { select: { id: true, fullName: true, profilePicture: true } } },
  });

  getIO().to(`conversation:${msg.conversationId}`).emit('message:updated', messagePayload(updated));
  const members = await prisma.conversationMember.findMany({ where: { conversationId: msg.conversationId }, select: { userId: true } });
  for (const m of members) getIO().to(`user:${m.userId}`).emit('message:updated', messagePayload(updated));

  res.json({ data: messagePayload(updated) });
});

export const deleteMessage = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const msg = await prisma.message.findUnique({ where: { id: req.params.id } });
  if (!msg) throw ApiError.notFound('Message not found');
  if (msg.senderId !== userId && req.userRole !== 'ADMIN' && req.userRole !== 'SUPER_ADMIN') {
    throw ApiError.forbidden();
  }

  await prisma.message.update({
    where: { id: msg.id },
    data: { deletedAt: new Date(), content: null, mediaUrl: null },
  });

  const payload = { id: msg.id, conversationId: msg.conversationId, deletedAt: new Date() };
  const members = await prisma.conversationMember.findMany({ where: { conversationId: msg.conversationId }, select: { userId: true } });
  for (const m of members) getIO().to(`user:${m.userId}`).emit('message:deleted', payload);

  res.json({ data: payload });
});

export const addReaction = asyncHandler(async (req: Request, res: Response) => {
  const { emoji } = reactionSchema.parse(req.body);
  const userId = req.userId!;
  const msg = await prisma.message.findUnique({ where: { id: req.params.id } });
  if (!msg || msg.deletedAt) throw ApiError.notFound('Message not found');

  const existing = await prisma.messageReaction.findUnique({
    where: { messageId_userId_emoji: { messageId: msg.id, userId, emoji } },
  });

  let reaction;
  if (existing) {
    await prisma.messageReaction.delete({ where: { id: existing.id } });
    reaction = null;
  } else {
    reaction = await prisma.messageReaction.create({
      data: { messageId: msg.id, userId, emoji },
    });
  }

  const payload = {
    messageId: msg.id,
    conversationId: msg.conversationId,
    userId,
    emoji,
    removed: reaction === null,
  };
  const members = await prisma.conversationMember.findMany({ where: { conversationId: msg.conversationId }, select: { userId: true } });
  for (const m of members) getIO().to(`user:${m.userId}`).emit('message:reaction', payload);

  res.json({ data: payload });
});

export const forwardMessage = asyncHandler(async (req: Request, res: Response) => {
  const { conversationId } = forwardSchema.parse(req.body);
  const userId = req.userId!;
  await resolveConversation(userId, conversationId);

  const msg = await prisma.message.findUnique({
    where: { id: req.params.id },
    include: { sender: { select: { id: true, fullName: true, profilePicture: true } } },
  });
  if (!msg || msg.deletedAt) throw ApiError.notFound('Message not found');

  const forwarded = await prisma.message.create({
    data: {
      conversationId,
      senderId: userId,
      type: msg.type,
      content: msg.content,
      mediaUrl: msg.mediaUrl,
      mediaKey: msg.mediaKey,
      fileName: msg.fileName,
      fileSize: msg.fileSize,
      fileMime: msg.fileMime,
      forwardedFromId: msg.id,
    },
    include: { sender: { select: { id: true, fullName: true, profilePicture: true } } },
  });

  await prisma.conversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } });
  await emitMessage(forwarded);

  res.status(201).json({ data: messagePayload(forwarded) });
});

async function notifyMentions(conversationId: string, msg: any, mentions: string[], senderId: string) {
  const unique = [...new Set(mentions.filter((id) => id !== senderId))];
  if (unique.length === 0) return;

  await prisma.notification.createMany({
    data: unique.map((userId) => ({
      userId,
      type: 'MENTION',
      title: `${msg.sender?.fullName ?? 'Someone'} mentioned you`,
      body: (msg.content ?? '').slice(0, 120),
      link: `/chat/${conversationId}`,
    })),
  });

  for (const userId of unique) {
    getIO().to(`user:${userId}`).emit('notification:new', {
      type: 'MENTION',
      title: `${msg.sender?.fullName ?? 'Someone'} mentioned you`,
      body: (msg.content ?? '').slice(0, 120),
      link: `/chat/${conversationId}`,
    });
  }
}

function ext(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}