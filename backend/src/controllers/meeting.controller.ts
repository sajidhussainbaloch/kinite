import { Request, Response } from 'express';
import { z } from 'zod';
import { nanoid } from 'nanoid';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { audit } from '../utils/audit';
import { getIO } from '../lib/socket';
import { env } from '../config/env';

const createMeetingSchema = z.object({
  title: z.string().min(2).max(200),
  description: z.string().max(2000).optional(),
  date: z.string().min(1),
  startTime: z.string().min(1),
  endTime: z.string().min(1),
  timezone: z.string().default('UTC'),
  participantIds: z.array(z.string()).max(5000).default([]),
  canShareScreen: z.boolean().default(true),
  canMic: z.boolean().default(true),
  canCam: z.boolean().default(true),
});

const updateMeetingSchema = createMeetingSchema.partial().extend({
  status: z.enum(['SCHEDULED', 'LIVE', 'COMPLETED', 'CANCELLED']).optional(),
});

export const createMeeting = asyncHandler(async (req: Request, res: Response) => {
  const data = createMeetingSchema.parse(req.body);
  const userId = req.userId!;

  const jitsiRoom = nanoid(12).toLowerCase();

  const meeting = await prisma.meeting.create({
    data: {
      title: data.title,
      description: data.description,
      date: new Date(data.date),
      startTime: new Date(data.startTime),
      endTime: new Date(data.endTime),
      timezone: data.timezone,
      jitsiRoom,
      meetingLink: `https://${env.jitsiDomain}/${jitsiRoom}`,
      createdById: userId,
      participants: {
        create: [
          { userId, status: 'ACCEPTED' as const },
          ...[...new Set(data.participantIds.filter((id) => id !== userId))].map((id) => ({
            userId: id,
            status: 'INVITED' as const,
            canShareScreen: data.canShareScreen,
            canMic: data.canMic,
            canCam: data.canCam,
          })),
        ],
      },
    },
    include: { createdBy: { select: { id: true, fullName: true, profilePicture: true } } },
  });

  await audit({ userId, action: 'MEETING_CREATED', entity: 'meeting', entityId: meeting.id, metadata: { title: data.title } });

  for (const pid of new Set(data.participantIds.filter((id) => id !== userId))) {
    getIO().to(`user:${pid}`).emit('notification:new', {
      type: 'MEETING',
      title: 'Meeting invitation',
      body: `${req.user!.fullName} invited you to "${data.title}"`,
      link: `/meetings/${meeting.id}`,
    });
    await prisma.notification.create({
      data: {
        userId: pid,
        type: 'MEETING',
        title: 'Meeting invitation',
        body: `${req.user!.fullName} invited you to "${data.title}"`,
        link: `/meetings/${meeting.id}`,
      },
    });
  }

  res.status(201).json({ data: meeting });
});

export const listMeetings = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const from = req.query.from as string | undefined;
  const to = req.query.to as string | undefined;
  const scope = (req.query.scope as string) ?? 'mine';

  const meetings = await prisma.meeting.findMany({
    where: {
      ...(from ? { startTime: { gte: new Date(from) } } : {}),
      ...(to ? { endTime: { lte: new Date(to) } } : {}),
      ...(scope === 'all'
        ? {}
        : scope === 'upcoming'
          ? { status: 'SCHEDULED', startTime: { gte: new Date() } }
          : { participants: { some: { userId } } }),
    },
    include: {
      createdBy: { select: { id: true, fullName: true, profilePicture: true } },
      participants: { include: { user: { select: { id: true, fullName: true, profilePicture: true, jobTitle: true } } } },
    },
    orderBy: { startTime: 'asc' },
    take: 200,
  });

  res.json({
    data: meetings.map((m) => ({
      ...m,
      isParticipant: m.participants.some((p) => p.userId === userId),
      myStatus: m.participants.find((p) => p.userId === userId)?.status ?? null,
    })),
  });
});

export const getMeeting = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const meeting = await prisma.meeting.findFirst({
    where: { id: req.params.id, participants: { some: { userId } } },
    include: {
      createdBy: { select: { id: true, fullName: true, profilePicture: true } },
      participants: { include: { user: { select: { id: true, fullName: true, profilePicture: true, jobTitle: true, email: true } } } },
    },
  });
  if (!meeting) throw ApiError.notFound('Meeting not found');

  res.json({
    data: {
      ...meeting,
      myStatus: meeting.participants.find((p) => p.userId === userId)?.status,
    },
  });
});

export const updateMeeting = asyncHandler(async (req: Request, res: Response) => {
  const data = updateMeetingSchema.parse(req.body);
  const userId = req.userId!;
  const meeting = await prisma.meeting.findUnique({ where: { id: req.params.id } });
  if (!meeting) throw ApiError.notFound('Meeting not found');
  const isCreator = meeting.createdById === userId;
  if (!isCreator && req.userRole !== 'ADMIN' && req.userRole !== 'SUPER_ADMIN') {
    throw ApiError.forbidden();
  }

  const updated = await prisma.meeting.update({
    where: { id: meeting.id },
    data: {
      title: data.title,
      description: data.description,
      date: data.date ? new Date(data.date) : undefined,
      startTime: data.startTime ? new Date(data.startTime) : undefined,
      endTime: data.endTime ? new Date(data.endTime) : undefined,
      timezone: data.timezone,
      status: data.status,
      canShareScreen: data.canShareScreen,
      canMic: data.canMic,
      canCam: data.canCam,
    },
  });

  await audit({ userId, action: 'MEETING_UPDATED', entity: 'meeting', entityId: meeting.id });

  if (data.status === 'CANCELLED') {
    const participants = await prisma.meetingParticipant.findMany({
      where: { meetingId: meeting.id, userId: { not: userId } },
      select: { userId: true },
    });
    for (const p of participants) {
      getIO().to(`user:${p.userId}`).emit('notification:new', {
        type: 'MEETING',
        title: 'Meeting cancelled',
        body: `"${meeting.title}" has been cancelled`,
        link: `/meetings/${meeting.id}`,
      });
    }
  }

  res.json({ data: updated });
});

export const setParticipantStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status } = z.object({ status: z.enum(['INVITED', 'ACCEPTED', 'DECLINED']) }).parse(req.body);
  const userId = req.userId!;
  const meetingId = req.params.id;

  const participant = await prisma.meetingParticipant.findUnique({
    where: { meetingId_userId: { meetingId, userId } },
  });
  if (!participant) throw ApiError.notFound('Not invited to this meeting');

  const updated = await prisma.meetingParticipant.update({
    where: { id: participant.id },
    data: { status, attendedAt: status === 'ACCEPTED' ? new Date() : participant.attendedAt },
  });

  res.json({ data: updated });
});

export const joinMeeting = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const meeting = await prisma.meeting.findFirst({
    where: { id: req.params.id, participants: { some: { userId } } },
  });
  if (!meeting) throw ApiError.notFound('Meeting not found');
  if (meeting.status === 'CANCELLED') throw ApiError.badRequest('Meeting has been cancelled');

  await prisma.meeting.update({ where: { id: meeting.id }, data: { status: 'LIVE' } });
  await prisma.meetingParticipant.update({
    where: { meetingId_userId: { meetingId: meeting.id, userId } },
    data: { attendedAt: new Date() },
  });

  res.json({
    data: {
      meetingId: meeting.id,
      room: meeting.jitsiRoom,
      url: `https://${env.jitsiDomain}/${meeting.jitsiRoom}`,
    },
  });
});