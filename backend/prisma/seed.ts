import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding Kinite database...');

  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@1234';
  const hash = await bcrypt.hash(password, 10);
  const superEmail = (process.env.SEED_ADMIN_EMAIL ?? 'super@kinite.local').toLowerCase();

  await prisma.auditLog.deleteMany();
  await prisma.session.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.messageReaction.deleteMany();
  await prisma.messageRead.deleteMany();
  await prisma.message.deleteMany();
  await prisma.conversationMember.deleteMany();
  await prisma.conversation.deleteMany();
  await prisma.meetingParticipant.deleteMany();
  await prisma.meeting.deleteMany();
  await prisma.file.deleteMany();
  await prisma.user.deleteMany();
  await prisma.department.deleteMany();
  await prisma.setting.deleteMany();

  const departments = await Promise.all(
    ['Management', 'Marketing', 'Development', 'HR', 'Finance'].map((name) =>
      prisma.department.create({ data: { name, description: `${name} department` } })
    )
  );

  const usersData: Array<{
    employeeId: string; fullName: string; email: string; role: Role; departmentId?: string;
    jobTitle: string; phone?: string; bio?: string; location?: string;
  }> = [
    { employeeId: 'SUP-001', fullName: 'Sajid Hussain', email: superEmail, role: 'SUPER_ADMIN', departmentId: departments[0].id, jobTitle: 'System Administrator', phone: '+92 300 0000001', bio: 'Super administrator of the Kinite portal.', location: 'Karachi' },
    { employeeId: 'ADM-001', fullName: 'Ayesha Khan', email: 'ayesha@kinite.local', role: 'ADMIN', departmentId: departments[1].id, jobTitle: 'Marketing Manager', phone: '+92 300 0000002', location: 'Lahore' },
    { employeeId: 'ADM-002', fullName: 'Bilal Ahmed', email: 'bilal@kinite.local', role: 'ADMIN', departmentId: departments[2].id, jobTitle: 'Lead Developer', phone: '+92 300 0000003', location: 'Karachi' },
    { employeeId: 'EMP-101', fullName: 'Ahmed Hassan', email: 'ahmed@kinite.local', role: 'EMPLOYEE', departmentId: departments[1].id, jobTitle: 'Marketing Executive', phone: '+92 300 0000101', bio: 'Focus on digital campaigns.', location: 'Karachi' },
    { employeeId: 'EMP-102', fullName: 'Ali Raza', email: 'ali@kinite.local', role: 'EMPLOYEE', departmentId: departments[2].id, jobTitle: 'Frontend Developer', phone: '+92 300 0000102', location: 'Lahore' },
    { employeeId: 'EMP-103', fullName: 'Sara Khan', email: 'sara@kinite.local', role: 'EMPLOYEE', departmentId: departments[3].id, jobTitle: 'HR Officer', phone: '+92 300 0000103', location: 'Islamabad' },
    { employeeId: 'EMP-104', fullName: 'Hamza Malik', email: 'hamza@kinite.local', role: 'EMPLOYEE', departmentId: departments[4].id, jobTitle: 'Accountant', phone: '+92 300 0000104', location: 'Karachi' },
    { employeeId: 'EMP-105', fullName: 'Zara Ali', email: 'zara@kinite.local', role: 'EMPLOYEE', departmentId: departments[2].id, jobTitle: 'Backend Developer', phone: '+92 300 0000105', location: 'Lahore' },
  ];

  const users: any[] = [];
  for (const u of usersData) {
    const user = await prisma.user.create({
      data: {
        ...u,
        email: u.email.toLowerCase(),
        passwordHash: hash,
        joiningDate: new Date(),
      },
    });
    users.push(user);
    console.log(`  Created ${u.role}  ${u.fullName}  (${u.email})`);
  }

  const groupDefs = [
    { name: 'Marketing Team', description: 'All marketing campaigns and creative work', memberIndexes: [1, 3, 5] },
    { name: 'Development Team', description: 'Engineering and product development', memberIndexes: [2, 4, 7] },
    { name: 'Company Announcements', description: 'Official company-wide announcements', memberIndexes: [0, 1, 2, 3, 4, 5, 6, 7] },
  ];

  const groups: any[] = [];
  for (const g of groupDefs) {
    const conv = await prisma.conversation.create({
      data: {
        type: 'GROUP',
        name: g.name,
        description: g.description,
        createdById: users[0].id,
        members: {
          create: g.memberIndexes.map((i, idx) => ({
            userId: users[i].id,
            role: idx === 0 ? 'OWNER' : idx === 1 ? 'ADMIN' : 'MEMBER',
          })),
        },
      },
    });
    groups.push(conv);
  }
  console.log('  Created 3 demo groups');

  const chats: Array<{ a: number; b: number }> = [
    { a: 3, b: 4 }, { a: 3, b: 2 }, { a: 4, b: 7 }, { a: 6, b: 3 },
  ];
  const directChats: any[] = [];
  for (const c of chats) {
    const conv = await prisma.conversation.create({
      data: {
        type: 'DIRECT',
        createdById: users[c.a].id,
        members: { create: [{ userId: users[c.a].id }, { userId: users[c.b].id }] },
      },
    });
    directChats.push(conv);
  }
  console.log('  Created 4 direct conversations');

  const demoMessages = [
    { conv: groups[0], from: 3, content: 'Good morning team! Here is the updated campaign plan for this week.' },
    { conv: groups[0], from: 1, content: 'Thanks Ahmed, looks great. Please share the revised budget numbers.' },
    { conv: groups[0], from: 3, content: 'Sure, I will send the file in a moment.' },
    { conv: groups[0], from: 5, content: 'I will circulate it to the rest of the team.' },
    { conv: groups[1], from: 4, content: 'The portal deployment is ready for LAN testing today.' },
    { conv: groups[1], from: 2, content: 'Perfect. I will test the login flow on my machine.' },
    { conv: groups[1], from: 7, content: 'I fixed the notification bug. Will push shortly.' },
    { conv: groups[2], from: 0, content: 'Welcome everyone to the new company portal! Your accounts are active.' },
    { conv: directChats[3], from: 6, content: 'Ahmed, can you join the HR meeting at 4 PM?' },
    { conv: directChats[3], from: 3, content: 'Yes, I will be there. Sending you the report now.' },
  ];

  for (const m of demoMessages) {
    await prisma.message.create({
      data: {
        conversationId: m.conv.id,
        senderId: users[m.from].id,
        type: 'TEXT',
        content: m.content,
      },
    });
  }
  console.log('  Created demo messages');

  const now = new Date();
  const meetings = [
    {
      title: 'Weekly Standup',
      description: 'Quick sync on project status',
      start: new Date(now.getTime() + 2 * 3600 * 1000),
      end: new Date(now.getTime() + 2 * 3600 * 1000 + 30 * 60 * 1000),
      participantIndexes: [2, 4, 7],
    },
    {
      title: 'Marketing Campaign Review',
      description: 'Review Q3 campaign performance',
      start: new Date(now.getTime() + 26 * 3600 * 1000),
      end: new Date(now.getTime() + 26 * 3600 * 1000 + 60 * 60 * 1000),
      participantIndexes: [1, 3, 5],
    },
    {
      title: 'Portal Demo to Management',
      description: 'Live demo of the company portal',
      start: new Date(now.getTime() + 3 * 24 * 3600 * 1000),
      end: new Date(now.getTime() + 3 * 24 * 3600 * 1000 + 45 * 60 * 1000),
      participantIndexes: [0, 2, 4],
    },
  ];

  for (const mt of meetings) {
    const room = Math.random().toString(36).slice(2, 14);
    await prisma.meeting.create({
      data: {
        title: mt.title,
        description: mt.description,
        date: mt.start,
        startTime: mt.start,
        endTime: mt.end,
        timezone: 'Asia/Karachi',
        jitsiRoom: room,
        meetingLink: `https://meet.jit.si/${room}`,
        createdById: users[2].id,
        participants: {
          create: mt.participantIndexes.map((i) => ({ userId: users[i].id, status: 'INVITED' })),
        },
      },
    });
  }
  console.log('  Created 3 demo meetings');

  const defaultSettings: Record<string, string> = {
    companyName: 'Kinite',
    companyLogo: '',
    primaryColor: '#4de5a0',
    portalTitle: 'Kinite Portal',
    timezone: 'Asia/Karachi',
    allowedFileTypes: 'pdf,doc,docx,xls,xlsx,ppt,pptx,txt,zip,rar,png,jpg,jpeg,webp,mp4,mov,mp3,wav',
    maxUploadSizeMb: '50',
    messageRetentionDays: '0',
    meetingReminderMinutes: '1440,60,10',
  };
  for (const [key, value] of Object.entries(defaultSettings)) {
    await prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } });
  }

  console.log('\nSeed complete.');
  console.log('--------------------------------------------');
  console.log('DEMO ACCOUNTS (all passwords):');
  console.log(`  SUPER ADMIN  ${superEmail}  /  ${password}`);
  console.log('  ADMIN        ayesha@kinite.local  /  Admin@1234');
  console.log('  ADMIN        bilal@kinite.local  /  Admin@1234');
  console.log('  EMPLOYEE     ahmed@kinite.local  /  Admin@1234');
  console.log('  EMPLOYEE     ali@kinite.local  /  Admin@1234');
  console.log('  EMPLOYEE     sara@kinite.local  /  Admin@1234');
  console.log('  EMPLOYEE     hamza@kinite.local  /  Admin@1234');
  console.log('  EMPLOYEE     zara@kinite.local  /  Admin@1234');
  console.log('--------------------------------------------');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());