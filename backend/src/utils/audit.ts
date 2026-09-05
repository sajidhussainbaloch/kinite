import { prisma } from '../lib/prisma';

interface AuditInput {
  userId?: string;
  action: string;
  entity?: string;
  entityId?: string;
  ip?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

export async function audit(entry: AuditInput): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: entry.userId,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        ip: entry.ip,
        userAgent: entry.userAgent,
        metadata: (entry.metadata ?? undefined) as any,
      },
    });
  } catch (err) {
    console.error('audit log failed', err);
  }
}