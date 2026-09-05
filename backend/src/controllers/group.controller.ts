import { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { audit } from '../utils/audit';
import { getIO } from '../lib/socket';

const createGroupSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  memberIds: z.array(z.string()).max(2000).default([]),
});

const addMemberSchema = z.object({
  userIds: z.array(z.string()).min(1).max(2000),
});

const updateGroupSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(500).optional(),
});

async function getGroupForUser(groupId: string, userId: string) {
  const conv = await prisma.conversation.findFirst({
    where: { id: groupId, type: { in: ['GROUP', 'CHANNEL'] } },
    include: {
      members: { include: { user: { select: { id: true, fullName: true, profilePicture: true, jobTitle: true, employeeId: true, email: true, status: true } } } },
      createdBy: { select: { id: true, fullName: true } },
    },
  });
  if (!conv) throw ApiError.notFound('Group not found');
  const membership = conv.members.find((m) => m.userId === userId);
  if (!membership) throw ApiError.forbidden();
  return { conv, membership };
}

function canManage(membership: { role: string }, createdById: string | null, userId: string, userRole: string) {
  return (
    membership.role === 'OWNER' ||
    membership.role === 'ADMIN' ||
    userRole === 'ADMIN' ||
    userRole === 'SUPER_ADMIN' ||
    createdById === userId
  );
}

export const createGroup = asyncHandler(async (req: Request, res: Response) => {
  const { name, description, memberIds } = createGroupSchema.parse(req.body);
  const userId = req.userId!;
  const uniqueMembers = [...new Set([userId, ...memberIds])];

  const conv = await prisma.conversation.create({
    data: {
      type: 'GROUP',
      name,
      description,
      createdById: userId,
      members: {
        create: [
          { userId, role: 'OWNER' },
          ...uniqueMembers.filter((id) => id !== userId).map((id) => ({ userId: id, role: 'MEMBER' as const })),
        ],
      },
    },
  });

  await audit({ userId, action: 'GROUP_CREATED', entity: 'conversation', entityId: conv.id, metadata: { name } });

  for (const memberId of uniqueMembers.filter((id) => id !== userId)) {
    getIO().to(`user:${memberId}`).emit('conversation:new', { conversationId: conv.id });
    getIO().to(`user:${memberId}`).emit('notification:new', {
      type: 'GROUP',
      title: `Added to group`,
      body: `You were added to "${name}"`,
      link: `/chat/${conv.id}`,
    });
    await prisma.notification.create({
      data: { userId: memberId, type: 'GROUP', title: 'Added to group', body: `You were added to "${name}"`, link: `/chat/${conv.id}` },
    });
  }

  res.status(201).json({ data: { id: conv.id } });
});

export const getGroup = asyncHandler(async (req: Request, res: Response) => {
  const { conv } = await getGroupForUser(req.params.id, req.userId!);
  res.json({
    data: {
      id: conv.id,
      type: conv.type,
      name: conv.name,
      description: conv.description,
      picture: conv.picture,
      createdAt: conv.createdAt,
      createdBy: conv.createdBy,
      members: conv.members.map((m) => ({
        ...m.user,
        memberRole: m.role,
        joinedAt: m.joinedAt,
      })),
    },
  });
});

export const addMembers = asyncHandler(async (req: Request, res: Response) => {
  const { userIds } = addMemberSchema.parse(req.body);
  const userId = req.userId!;
  const { conv, membership } = await getGroupForUser(req.params.id, userId);
  if (!canManage(membership, conv.createdById, userId, req.userRole!)) {
    throw ApiError.forbidden();
  }

  const existing = new Set(conv.members.map((m) => m.user.id));
  const toAdd = [...new Set(userIds)].filter((id) => !existing.has(id));

  if (toAdd.length > 0) {
    await prisma.conversationMember.createMany({
      data: toAdd.map((id) => ({ conversationId: conv.id, userId: id, role: 'MEMBER' as const })),
      skipDuplicates: true,
    });
  }

  await audit({ userId, action: 'GROUP_MEMBERS_ADDED', entity: 'conversation', entityId: conv.id, metadata: { userIds: toAdd } });

  for (const id of toAdd) {
    getIO().to(`user:${id}`).emit('conversation:new', { conversationId: conv.id });
    getIO().to(`user:${id}`).emit('notification:new', {
      type: 'GROUP',
      title: `Added to group`,
      body: `You were added to "${conv.name}"`,
      link: `/chat/${conv.id}`,
    });
  }

  res.json({ data: { added: toAdd.length } });
});

export const removeMember = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const targetId = req.params.userId;
  const { conv, membership } = await getGroupForUser(convId(req), userId);
  if (!canManage(membership, conv.createdById, userId, req.userRole!)) {
    throw ApiError.forbidden();
  }
  const target = conv.members.find((m) => m.user.id === targetId);
  if (!target) throw ApiError.notFound('Member not found');
  if (target.role === 'OWNER') throw ApiError.badRequest('Cannot remove the owner');

  await prisma.conversationMember.delete({
    where: { conversationId_userId: { conversationId: conv.id, userId: targetId } },
  });
  await audit({ userId, action: 'GROUP_MEMBER_REMOVED', entity: 'conversation', entityId: conv.id, metadata: { userId: targetId } });

  getIO().to(`user:${targetId}`).emit('group:removed', { conversationId: conv.id });

  res.json({ data: { ok: true } });
});

export const promoteMember = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const targetId = req.params.userId;
  const { conv, membership } = await getGroupForUser(convId(req), userId);
  if (!canManage(membership, conv.createdById, userId, req.userRole!)) {
    throw ApiError.forbidden();
  }
  const target = conv.members.find((m) => m.user.id === targetId);
  if (!target) throw ApiError.notFound('Member not found');

  const newRole = target.role === 'ADMIN' ? 'MEMBER' : 'ADMIN';
  await prisma.conversationMember.update({
    where: { conversationId_userId: { conversationId: conv.id, userId: targetId } },
    data: { role: newRole },
  });
  await audit({ userId, action: 'GROUP_MEMBER_PROMOTED', entity: 'conversation', entityId: conv.id, metadata: { userId: targetId, role: newRole } });

  res.json({ data: { ok: true, role: newRole } });
});

export const updateGroup = asyncHandler(async (req: Request, res: Response) => {
  const data = updateGroupSchema.parse(req.body);
  const userId = req.userId!;
  const { conv, membership } = await getGroupForUser(convId(req), userId);
  if (!canManage(membership, conv.createdById, userId, req.userRole!)) {
    throw ApiError.forbidden();
  }
  const updated = await prisma.conversation.update({
    where: { id: conv.id },
    data: {
      name: data.name,
      description: data.description,
      ...(req.file
        ? { picture: `/api/files/serve/group-pictures/${conv.id}/${Date.now()}${ext(req.file.originalname)}` }
        : {}),
    },
  });
  await audit({ userId, action: 'GROUP_UPDATED', entity: 'conversation', entityId: conv.id });

  for (const m of conv.members) {
    getIO().to(`user:${m.user.id}`).emit('conversation:updated', {
      conversationId: conv.id,
      name: updated.name,
      description: updated.description,
      picture: updated.picture,
    });
  }

  res.json({ data: { id: conv.id, name: updated.name, description: updated.description, picture: updated.picture } });
});

export const leaveGroup = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const { conv, membership } = await getGroupForUser(convId(req), userId);

  if (membership.role === 'OWNER') {
    const otherAdmin = conv.members.find((m) => m.user.id !== userId && (m.role === 'ADMIN' || m.role === 'OWNER'));
    if (!otherAdmin) throw ApiError.badRequest('Transfer ownership or delete the group before leaving');
  }

  await prisma.conversationMember.delete({
    where: { conversationId_userId: { conversationId: conv.id, userId } },
  });

  res.json({ data: { ok: true } });
});

function convId(req: Request): string {
  return req.params.id;
}

function ext(name: string): string {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}