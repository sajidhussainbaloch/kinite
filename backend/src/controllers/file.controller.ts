import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { ApiError, asyncHandler } from '../utils/helpers';
import { getStorage } from '../lib/storage';
import { audit } from '../utils/audit';
import { env } from '../config/env';

export const listFiles = asyncHandler(async (req: Request, res: Response) => {
  const userId = req.userId!;
  const scope = (req.query.scope as string) ?? 'all';
  const search = (req.query.search as string) ?? '';
  const mime = req.query.mime as string | undefined;
  const limit = Math.min(parseInt((req.query.limit as string) ?? '50', 10), 200);

  let where: any = {};

  if (scope === 'mine') {
    where.uploadedById = userId;
  } else if (scope === 'shared') {
    where.uploadedById = { not: userId };
  } else if (scope === 'conversation') {
    const conversationId = req.query.conversationId as string;
    const membership = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!membership) throw ApiError.forbidden();
    where.conversationId = conversationId;
  }

  if (search) {
    where.name = { contains: search, mode: 'insensitive' };
  }
  if (mime) {
    where.mime = { startsWith: mime };
  }

  const files = await prisma.file.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      uploadedBy: { select: { id: true, fullName: true, profilePicture: true } },
      conversation: { select: { id: true, type: true, name: true } },
    },
  });

  const filesWithUrl = files.map((f) => ({
    id: f.id,
    name: f.name,
    size: f.size,
    mime: f.mime,
    createdAt: f.createdAt,
    uploadedBy: f.uploadedBy,
    conversation: f.conversation,
    url: `${env.apiUrl}/api/files/${f.id}/download`,
  }));

  res.json({ data: filesWithUrl });
});

async function canAccessFile(fileId: string, userId: string, userRole: string): Promise<boolean> {
  const file = await prisma.file.findUnique({ where: { id: fileId } });
  if (!file) return false;
  if (file.uploadedById === userId) return true;
  if (userRole === 'SUPER_ADMIN' || userRole === 'ADMIN') return true;
  if (file.conversationId) {
    const membership = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: file.conversationId, userId } },
    });
    return !!membership;
  }
  return false;
}

export const downloadFile = asyncHandler(async (req: Request, res: Response) => {
  const file = await prisma.file.findUnique({ where: { id: req.params.id } });
  if (!file) throw ApiError.notFound('File not found');

  const allowed = await canAccessFile(file.id, req.userId!, req.userRole!);
  if (!allowed) throw ApiError.forbidden();

  if (!(await getStorage().exists(file.key))) {
    throw ApiError.notFound('File data missing on storage');
  }

  const stream = await getStorage().download(file.key);
  res.setHeader('Content-Type', file.mime || 'application/octet-stream');
  res.setHeader('Content-Length', file.size);
  const safeName = file.name.replace(/[^\w.\- ]/g, '_');
  const encoded = encodeURIComponent(safeName);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encoded}`);
  stream.pipe(res);
});

export const previewFile = asyncHandler(async (req: Request, res: Response) => {
  const file = await prisma.file.findUnique({ where: { id: req.params.id } });
  if (!file) throw ApiError.notFound('File not found');
  const allowed = await canAccessFile(file.id, req.userId!, req.userRole!);
  if (!allowed) throw ApiError.forbidden();
  if (!(await getStorage().exists(file.key))) throw ApiError.notFound('File data missing');

  res.setHeader('Content-Type', file.mime || 'application/octet-stream');
  const safeName = file.name.replace(/[^\w.\- ]/g, '_');
  const encoded = encodeURIComponent(safeName);
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encoded}`);
  (await getStorage().download(file.key)).pipe(res);
});

export const serveFileByKey = asyncHandler(async (req: Request, res: Response) => {
  const key = req.params[0];
  const file = await prisma.file.findFirst({ where: { key } });
  if (!file) throw ApiError.notFound('File not found');
  const allowed = await canAccessFile(file.id, req.userId!, req.userRole!);
  if (!allowed) throw ApiError.forbidden();
  if (!(await getStorage().exists(key))) throw ApiError.notFound('File data missing');

  res.setHeader('Content-Type', file.mime || 'application/octet-stream');
  (await getStorage().download(key)).pipe(res);
});

export const deleteFile = asyncHandler(async (req: Request, res: Response) => {
  const file = await prisma.file.findUnique({ where: { id: req.params.id } });
  if (!file) throw ApiError.notFound('File not found');

  const isUploader = file.uploadedById === req.userId;
  const isAdmin = req.userRole === 'SUPER_ADMIN' || req.userRole === 'ADMIN';
  if (!isUploader && !isAdmin) throw ApiError.forbidden();

  await getStorage().delete(file.key).catch(() => {});
  await prisma.file.delete({ where: { id: file.id } });
  await prisma.message.deleteMany({ where: { mediaKey: file.key } });
  await audit({ userId: req.userId, action: 'FILE_DELETED', entity: 'file', entityId: file.id, metadata: { name: file.name } });

  res.json({ data: { ok: true } });
});

export const storageStats = asyncHandler(async (_req: Request, res: Response) => {
  const agg = await prisma.file.aggregate({
    _sum: { size: true },
    _count: true,
  });
  res.json({
    data: {
      totalBytes: agg._sum.size ?? 0,
      totalFiles: agg._count,
    },
  });
});