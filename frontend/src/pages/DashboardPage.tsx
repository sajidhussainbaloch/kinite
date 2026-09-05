import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MessageSquare, Video, FolderOpen, Bell, Users, ArrowRight } from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import { apiGet, apiPost } from '../lib/api';
import { Avatar, Badge, EmptyState, formatTime, greeting, timeAgo } from '../components/ui';
import type { Conversation, FileItem, Meeting, User } from '../lib/types';

interface DashboardData {
  stats: { unread: number; upcomingMeetings: number; files: number; online: number };
  recentConversations: Conversation[];
  upcomingMeetings: Meeting[];
  recentFiles: FileItem[];
  notifications: { id: string; title: string; body: string; createdAt: string; link?: string }[];
  onlineUsers: User[];
}

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const [conversations, meetings, files, notifications, users] = await Promise.all([
        apiGet<Conversation[]>('/api/conversations'),
        apiGet<Meeting[]>('/api/meetings', { scope: 'upcoming' }),
        apiGet<FileItem[]>('/api/files', { scope: 'all', limit: 6 }),
        apiGet<{ notifications: { id: string; title: string; body: string; createdAt: string; link?: string }[] }>('/api/notifications'),
        apiGet<User[]>('/api/users', { limit: 20 }),
      ]);

      const unread = conversations.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
      const online = users.filter((u) => u.id !== user?.id).slice(0, 12);

      setData({
        stats: {
          unread,
          upcomingMeetings: meetings.length,
          files: files.length,
          online: online.filter((u) => u.id === u.id).length,
        },
        recentConversations: conversations.slice(0, 5),
        upcomingMeetings: meetings.slice(0, 3),
        recentFiles: files,
        notifications: notifications.notifications.slice(0, 5),
        onlineUsers: online,
      });
    } catch {
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return <div className="flex h-full items-center justify-center text-[#8ba399] text-sm py-32">Loading dashboard…</div>;
  }

  if (!data) {
    return <EmptyState title="Could not load dashboard" subtitle="Check your connection and try again." />;
  }

  const statCards = [
    { label: 'Unread messages', value: data.stats.unread, icon: MessageSquare, color: '#4de5a0', to: '/chat' },
    { label: 'Upcoming meetings', value: data.stats.upcomingMeetings, icon: Video, color: '#e6c66d', to: '/meetings' },
    { label: 'Recent files', value: data.stats.files, icon: FolderOpen, color: '#67a5ff', to: '/files' },
    { label: 'Notifications', value: data.notifications.length, icon: Bell, color: '#a78bfa', to: '/notifications' },
  ];

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{greeting()}, {user?.fullName.split(' ')[0]} 👋</h1>
          <p className="text-sm text-[#8ba399] mt-1">{user?.jobTitle} · {user?.department?.name ?? 'No department'}</p>
        </div>
        <Link to="/chat" className="hidden sm:flex items-center gap-2 bg-[#4de5a0] text-[#04120c] font-semibold text-[13px] px-4 py-2.5 rounded-xl hover:bg-[#68efb1] transition-colors">
          New message <ArrowRight size={15} />
        </Link>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {statCards.map((s) => (
          <Link to={s.to} key={s.label} className="group rounded-2xl border border-[#1e352b] bg-gradient-to-b from-[#0e1a15] to-[#09130f] p-5 hover:border-[#345b49] hover:-translate-y-0.5 transition-all">
            <div className="flex items-center justify-between mb-4">
              <span className="w-9 h-9 rounded-xl grid place-items-center" style={{ background: `${s.color}22`, color: s.color }}>
                <s.icon size={17} />
              </span>
              <span className="text-2xl font-black">{s.value}</span>
            </div>
            <p className="text-[12px] text-[#8ba399] group-hover:text-[#effaf4] transition-colors">{s.label}</p>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Recent conversations */}
        <div className="lg:col-span-2 rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
            <h2 className="font-bold text-[15px]">Recent conversations</h2>
            <Link to="/chat" className="text-[12px] text-[#4de5a0] hover:underline">View all</Link>
          </div>
          {data.recentConversations.length === 0 ? (
            <EmptyState icon={<MessageSquare size={22} />} title="No conversations yet" subtitle="Start chatting with a colleague from Messages" />
          ) : (
            <div className="divide-y divide-[#12231c]">
              {data.recentConversations.map((c) => (
                <button key={c.id} onClick={() => navigate(`/chat/${c.id}`)} className="flex items-center gap-3 w-full px-5 py-3.5 hover:bg-[#0e1a15] text-left transition-colors">
                  <Avatar name={c.name ?? '?'} src={c.picture} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[14px] truncate">{c.name}</p>
                      {c.lastMessage && <span className="text-[11px] text-[#6f887d] flex-none">{timeAgo(c.lastMessage.createdAt)}</span>}
                    </div>
                    <p className="text-[12px] text-[#8ba399] truncate">
                      {c.lastMessage ? `${c.lastMessage.senderName}: ${c.lastMessage.content ?? `📎 ${c.lastMessage.fileName}`}` : 'No messages yet'}
                    </p>
                  </div>
                  {c.unreadCount > 0 && <Badge>{c.unreadCount}</Badge>}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Upcoming meetings */}
        <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
            <h2 className="font-bold text-[15px]">Upcoming meetings</h2>
            <Link to="/meetings" className="text-[12px] text-[#4de5a0] hover:underline">View all</Link>
          </div>
          {data.upcomingMeetings.length === 0 ? (
            <EmptyState icon={<Video size={22} />} title="No upcoming meetings" subtitle="Schedule a meeting to get started" />
          ) : (
            <div className="divide-y divide-[#12231c]">
              {data.upcomingMeetings.map((m) => (
                <button key={m.id} onClick={() => navigate('/meetings')} className="flex gap-3 w-full px-5 py-3.5 hover:bg-[#0e1a15] text-left transition-colors">
                  <div className="flex-none w-11 h-11 rounded-xl bg-[#12251d] grid place-items-center text-[#4de5a0] text-[11px] font-bold">
                    {new Date(m.startTime).getDate()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-[13px] truncate">{m.title}</p>
                    <p className="text-[11px] text-[#8ba399]">{formatTime(m.startTime)} · {m.status.toLowerCase()}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5 mt-5">
        {/* Recent files */}
        <div className="lg:col-span-2 rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
            <h2 className="font-bold text-[15px]">Recent files</h2>
            <Link to="/files" className="text-[12px] text-[#4de5a0] hover:underline">View all</Link>
          </div>
          {data.recentFiles.length === 0 ? (
            <EmptyState icon={<FolderOpen size={22} />} title="No files yet" subtitle="Files shared in conversations appear here" />
          ) : (
            <div className="divide-y divide-[#12231c]">
              {data.recentFiles.map((f) => (
                <a key={f.id} href={f.url} download className="flex items-center gap-3 px-5 py-3 hover:bg-[#0e1a15] transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-[#12251d] grid place-items-center text-[#4de5a0] text-[10px] font-black uppercase flex-none">
                    {f.mime.split('/')[1]?.slice(0, 4) ?? 'file'}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold truncate">{f.name}</p>
                    <p className="text-[11px] text-[#8ba399]">{f.uploadedBy?.fullName} · {timeAgo(f.createdAt)}</p>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Online colleagues */}
        <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
            <h2 className="font-bold text-[15px]">Colleagues</h2>
            <Users size={16} className="text-[#8ba399]" />
          </div>
          <div className="p-4">
            <div className="flex flex-wrap gap-2">
              {data.onlineUsers.map((u) => (
                <button key={u.id} onClick={() => startDirect(u.id)} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#1e352b] bg-[#0e1a15] hover:border-[#345b49] transition-colors">
                  <div className="relative">
                    <Avatar name={u.fullName} src={u.profilePicture} size={28} />
                    <span className={u.lastSeen && Date.now() - new Date(u.lastSeen).getTime() < 5 * 60000 ? 'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#4de5a0] border-2 border-[#0e1a15]' : 'hidden'} />
                  </div>
                  <span className="text-[12px] font-medium">{u.fullName.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Notifications preview */}
      {data.notifications.length > 0 && (
        <div className="mt-5 rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
            <h2 className="font-bold text-[15px]">Recent notifications</h2>
            <Link to="/notifications" className="text-[12px] text-[#4de5a0] hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-[#12231c]">
            {data.notifications.map((n) => (
              <button key={n.id} onClick={() => navigate(n.link ?? '/notifications')} className="flex gap-3 w-full px-5 py-3 hover:bg-[#0e1a15] text-left transition-colors">
                <span className="w-2 h-2 rounded-full mt-1.5 bg-[#4de5a0] flex-none" />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold">{n.title}</p>
                  <p className="text-[12px] text-[#8ba399] truncate">{n.body}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

async function startDirect(userId: string) {
  try {
    const data = await apiPost<{ conversationId: string }>('/api/conversations/direct', { userId });
    window.location.href = `/chat/${data.conversationId}`;
  } catch {
    window.location.href = '/chat';
  }
}