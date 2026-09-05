import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { asyncHandler } from '../utils/helpers';
import { env } from '../config/env';

export const globalSearch = asyncHandler(async (req: Request, res: Response) => {
  const q = (req.query.q as string) ?? '';
  const limit = Math.min(parseInt((req.query.limit as string) ?? '10', 10), 50);
  const userId = req.userId!;

  const [users, groups, messages, files, meetings] = await Promise.all([
    q
      ? prisma.user.findMany({
          where: {
            status: 'ACTIVE',
            OR: [
              { fullName: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { employeeId: { contains: q, mode: 'insensitive' } },
              { jobTitle: { contains: q, mode: 'insensitive' } },
            ],
          },
          select: { id: true, fullName: true, profilePicture: true, jobTitle: true, employeeId: true, email: true },
          take: limit,
        })
      : [],
    q
      ? prisma.conversation.findMany({
          where: { type: { in: ['GROUP', 'CHANNEL'] }, name: { contains: q, mode: 'insensitive' } },
          select: { id: true, name: true, type: true, picture: true, _count: { select: { members: true } } },
          take: limit,
        })
      : [],
    q
      ? prisma.message.findMany({
          where: {
            content: { contains: q, mode: 'insensitive' },
            deletedAt: null,
            conversation: { members: { some: { userId } } },
          },
          select: {
            id: true, content: true, type: true, createdAt: true, conversationId: true,
            sender: { select: { id: true, fullName: true } },
            conversation: { select: { type: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: limit,
        })
      : [],
    q
      ? prisma.file.findMany({
          where: {
            name: { contains: q, mode: 'insensitive' },
            ...(req.userRole !== 'ADMIN' && req.userRole !== 'SUPER_ADMIN'
              ? { OR: [{ uploadedById: userId }, { conversation: { members: { some: { userId } } } }] }
              : {}),
          },
          select: { id: true, name: true, mime: true, size: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: limit,
        })
      : [],
    q
      ? prisma.meeting.findMany({
          where: {
            title: { contains: q, mode: 'insensitive' },
            participants: { some: { userId } },
          },
          select: { id: true, title: true, date: true, startTime: true, status: true },
          orderBy: { startTime: 'desc' },
          take: limit,
        })
      : [],
  ]);

  res.json({
    data: {
      users,
      groups,
      messages: messages.map((m) => ({
        ...m,
        conversationName: m.conversation?.type === 'DIRECT' ? (m.sender ? m.sender.fullName : 'Direct') : m.conversation?.name,
      })),
      files: files.map((f) => ({ ...f, url: `${env.apiUrl}/api/files/${f.id}/download` })),
      meetings,
    },
  });
});