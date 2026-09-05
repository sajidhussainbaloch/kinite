export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'EMPLOYEE';
export type UserStatus = 'ACTIVE' | 'DISABLED' | 'PENDING';
export type ConversationType = 'DIRECT' | 'GROUP' | 'CHANNEL';
export type MessageType = 'TEXT' | 'IMAGE' | 'FILE' | 'AUDIO' | 'VIDEO';
export type MeetingStatus = 'SCHEDULED' | 'LIVE' | 'COMPLETED' | 'CANCELLED';

export interface Department {
  id: string;
  name: string;
  description?: string | null;
  createdAt: string;
}

export interface User {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone?: string | null;
  departmentId?: string | null;
  department?: { id: string; name: string } | null;
  jobTitle?: string | null;
  role: Role;
  status: UserStatus;
  profilePicture?: string | null;
  bio?: string | null;
  location?: string | null;
  joiningDate?: string | null;
  lastSeen?: string | null;
  createdAt: string;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  name?: string | null;
  picture?: string | null;
  description?: string | null;
  online?: boolean;
  pinned?: boolean;
  unreadCount: number;
  members?: {
    userId: string;
    fullName: string;
    profilePicture?: string | null;
    jobTitle?: string | null;
    role: Role;
    memberRole?: string;
    online?: boolean;
    lastSeen?: string | null;
    status?: UserStatus;
  }[];
  lastMessage?: {
    id: string;
    content?: string | null;
    type: MessageType;
    fileName?: string | null;
    createdAt: string;
    senderId: string;
    senderName: string;
  } | null;
  updatedAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  type: MessageType;
  content?: string | null;
  mediaUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  fileMime?: string | null;
  replyToId?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  sender?: { id: string; fullName: string; profilePicture?: string | null };
  replyTo?: { id: string; content?: string | null; type: MessageType; sender?: { id: string; fullName: string } } | null;
  reads?: { userId: string; readAt: string }[];
  reactions?: { id: string; userId: string; emoji: string; user?: { id: string; fullName: string } }[];
}

export interface Meeting {
  id: string;
  title: string;
  description?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  timezone: string;
  status: MeetingStatus;
  jitsiRoom: string;
  meetingLink?: string | null;
  canShareScreen: boolean;
  canMic: boolean;
  canCam: boolean;
  createdById: string;
  createdAt: string;
  createdBy?: { id: string; fullName: string; profilePicture?: string | null };
  participants: { userId: string; status: string; user: User }[];
  isParticipant?: boolean;
  myStatus?: string | null;
}

export interface FileItem {
  id: string;
  name: string;
  size: number;
  mime: string;
  createdAt: string;
  uploadedBy?: { id: string; fullName: string; profilePicture?: string | null };
  conversation?: { id: string; type: ConversationType; name?: string | null } | null;
  url: string;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link?: string | null;
  readAt?: string | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
  createdAt: string;
  user?: { id: string; fullName: string; profilePicture?: string | null; email?: string | null } | null;
}