import { Server, Socket } from 'socket.io';
import { prisma } from '../lib/prisma';
import { authenticateSocket } from '../lib/socket';
import { log } from '../lib/logger';

const onlineUsers = new Map<string, Set<string>>();

export function isUserOnline(userId: string): boolean {
  const sockets = onlineUsers.get(userId);
  return !!sockets && sockets.size > 0;
}

export function getOnlineUserIds(ids: string[]): string[] {
  return ids.filter(isUserOnline);
}

export function registerSocketHandlers(io: Server) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) return next(new Error('Authentication required'));
    const user = authenticateSocket(token);
    if (!user) return next(new Error('Invalid token'));
    socket.data.userId = user.userId;
    socket.data.role = user.role;
    next();
  });

  io.on('connection', async (socket: Socket) => {
    const userId = socket.data.userId as string;

    socket.join(`user:${userId}`);

    const sockets = onlineUsers.get(userId) ?? new Set<string>();
    sockets.add(socket.id);
    onlineUsers.set(userId, sockets);

    try {
      await prisma.user.update({
        where: { id: userId },
        data: { lastSeen: new Date() },
      });
    } catch {}

    if (sockets.size === 1) {
      io.emit('user:online', { userId });
    }

    socket.on('typing:start', (data) => {
      const target = data?.targetUserId as string | undefined;
      const conversationId = data?.conversationId as string | undefined;
      if (!target || target === userId) return;
      io.to(`user:${target}`).emit('typing:start', {
        userId,
        conversationId: conversationId ?? null,
      });
    });

    socket.on('typing:stop', (data) => {
      const target = data?.targetUserId as string | undefined;
      const conversationId = data?.conversationId as string | undefined;
      if (!target || target === userId) return;
      io.to(`user:${target}`).emit('typing:stop', {
        userId,
        conversationId: conversationId ?? null,
      });
    });

    socket.on('message:read', async (data) => {
      const conversationId = data?.conversationId as string | undefined;
      if (!conversationId) return;

      try {
        await prisma.message.updateMany({
          where: {
            conversationId,
            senderId: { not: userId },
            deletedAt: null,
          },
          data: {},
        });

        const messages = await prisma.message.findMany({
          where: {
            conversationId,
            senderId: { not: userId },
            reads: { none: { userId } },
          },
          select: { id: true },
          take: 200,
        });

        if (messages.length > 0) {
          await prisma.messageRead.createMany({
            data: messages.map((m) => ({ messageId: m.id, userId })),
            skipDuplicates: true,
          });
        }

        await prisma.conversationMember.updateMany({
          where: { conversationId, userId },
          data: { lastReadAt: new Date() },
        });

        const senders = await prisma.message.findMany({
          where: { conversationId, senderId: { not: userId } },
          select: { senderId: true },
          distinct: ['senderId'],
        });

        io.to(`user:${userId}`).emit('conversation:read', { conversationId });
        for (const s of senders) {
          io.to(`user:${s.senderId}`).emit('message:read', { conversationId, readerId: userId });
        }
      } catch (err) {
        console.error('message:read error', err);
      }
    });

    socket.on('conversation:join', (data) => {
      const conversationId = data?.conversationId as string | undefined;
      if (conversationId) socket.join(`conversation:${conversationId}`);
    });

    socket.on('disconnect', () => {
      const set = onlineUsers.get(userId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          onlineUsers.delete(userId);
          io.emit('user:offline', { userId });
          prisma.user
            .update({ where: { id: userId }, data: { lastSeen: new Date() } })
            .catch(() => {});
        }
      }
    });
  });

  log('Socket handlers registered');
}