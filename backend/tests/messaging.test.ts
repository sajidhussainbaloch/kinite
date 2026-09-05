import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/lib/prisma';
import { createUser, loginAs, resetDb } from './helpers';

async function startDirect(token: string, userId: string) {
  return request(app)
    .post('/api/conversations/direct')
    .set('Authorization', `Bearer ${token}`)
    .send({ userId });
}

describe('Private messaging & permissions', () => {
  let aToken: string;
  let bToken: string;
  let cToken: string;
  let a: { id: string };
  let b: { id: string };

  beforeEach(async () => {
    await resetDb();
    a = await createUser({ employeeId: 'A1', email: 'a@kinite.test' });
    b = await createUser({ employeeId: 'B1', email: 'b@kinite.test' });
    await createUser({ employeeId: 'C1', email: 'c@kinite.test' });
    aToken = await loginAs('a@kinite.test');
    bToken = await loginAs('b@kinite.test');
    cToken = await loginAs('c@kinite.test');
  });

  it('starts a direct conversation between two users', async () => {
    const res = await startDirect(aToken, b.id);
    expect(res.status).toBe(200);
    expect(res.body.data.conversationId).toBeTruthy();
  });

  it('reuses an existing direct conversation', async () => {
    const first = await startDirect(aToken, b.id);
    const second = await startDirect(aToken, b.id);
    expect(second.body.data.conversationId).toBe(first.body.data.conversationId);
  });

  it('sends a message inside a conversation', async () => {
    const conv = await startDirect(aToken, b.id);
    const res = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${aToken}`)
      .send({ conversationId: conv.body.data.conversationId, content: 'Hello B' });
    expect(res.status).toBe(201);
    expect(res.body.data.content).toBe('Hello B');
  });

  it('blocks a non-member from reading conversation messages', async () => {
    const conv = await startDirect(aToken, b.id);
    const res = await request(app)
      .get(`/api/conversations/${conv.body.data.conversationId}/messages`)
      .set('Authorization', `Bearer ${cToken}`);
    expect(res.status).toBe(403);
  });

  it('blocks a non-member from sending into a conversation', async () => {
    const conv = await startDirect(aToken, b.id);
    const res = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${cToken}`)
      .send({ conversationId: conv.body.data.conversationId, content: 'intrusion' });
    expect(res.status).toBe(403);
  });

  it('only allows the sender to edit their own message', async () => {
    const conv = await startDirect(aToken, b.id);
    const sent = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${aToken}`)
      .send({ conversationId: conv.body.data.conversationId, content: 'original' });

    const editByB = await request(app)
      .patch(`/api/messages/${sent.body.data.id}`)
      .set('Authorization', `Bearer ${bToken}`)
      .send({ content: 'tampered' });
    expect(editByB.status).toBe(403);

    const editByA = await request(app)
      .patch(`/api/messages/${sent.body.data.id}`)
      .set('Authorization', `Bearer ${aToken}`)
      .send({ content: 'edited' });
    expect(editByA.status).toBe(200);
    expect(editByA.body.data.content).toBe('edited');
  });

  it('creates a group and only lets members message it', async () => {
    const group = await request(app)
      .post('/api/groups')
      .set('Authorization', `Bearer ${aToken}`)
      .send({ name: 'Team Group', memberIds: [b.id] });
    const groupId = group.body.data.id;
    expect(group.status).toBe(201);

    const sendAsMember = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${aToken}`)
      .send({ conversationId: groupId, content: 'hi team' });
    expect(sendAsMember.status).toBe(201);

    const sendAsOutsider = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${cToken}`)
      .send({ conversationId: groupId, content: 'sneaky' });
    expect(sendAsOutsider.status).toBe(403);
  });

  it('prevents an outsider from downloading a private file', async () => {
    const conv = await startDirect(aToken, b.id);
    const sent = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${aToken}`)
      .send({ conversationId: conv.body.data.conversationId, content: 'see file' });

    const file = await prisma.file.create({
      data: {
        name: 'private.pdf',
        key: `messages/${conv.body.data.conversationId}/private.pdf`,
        size: 10,
        mime: 'application/pdf',
        uploadedById: a.id,
        conversationId: conv.body.data.conversationId,
      },
    });

    const outsider = await request(app)
      .get(`/api/files/${file.id}/download`)
      .set('Authorization', `Bearer ${cToken}`);
    expect(outsider.status).toBe(403);

    const member = await request(app)
      .get(`/api/files/${file.id}/download`)
      .set('Authorization', `Bearer ${bToken}`);
    expect(member.status).toBe(404); // file bytes don't exist on storage
  });

  it('creates a meeting with participants and joins it', async () => {
    const meeting = await request(app)
      .post('/api/meetings')
      .set('Authorization', `Bearer ${aToken}`)
      .send({
        title: 'Sprint planning',
        date: '2026-08-21',
        startTime: new Date(Date.now() + 86400000).toISOString(),
        endTime: new Date(Date.now() + 90000000).toISOString(),
        participantIds: [b.id],
      });
    expect(meeting.status).toBe(201);

    const joinAsInvitee = await request(app)
      .post(`/api/meetings/${meeting.body.data.id}/join`)
      .set('Authorization', `Bearer ${bToken}`);
    expect(joinAsInvitee.status).toBe(200);
    expect(joinAsInvitee.body.data.room).toBeTruthy();

    const joinAsOutsider = await request(app)
      .post(`/api/meetings/${meeting.body.data.id}/join`)
      .set('Authorization', `Bearer ${cToken}`);
    expect(joinAsOutsider.status).toBe(404);
  });

  it('validates inputs and rejects invalid payloads', async () => {
    const res = await request(app)
      .post('/api/messages')
      .set('Authorization', `Bearer ${aToken}`)
      .send({ conversationId: 'not-a-uuid', content: '' });
    expect(res.status).toBe(400);
  });
});