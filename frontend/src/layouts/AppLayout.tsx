import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, MessageSquare, Video, FolderOpen, Bell, UserCircle, ShieldCheck,
  Menu, X, LogOut, Search, Settings2, ScrollText,
} from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import { useChatStore } from '../stores/chat';
import { apiGet, apiPost } from '../lib/api';
import { Avatar, Badge, ConnectionBadge, cn } from '../components/ui';
import type { NotificationItem } from '../lib/types';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/chat', label: 'Messages', icon: MessageSquare },
  { to: '/meetings', label: 'Meetings', icon: Video },
  { to: '/files', label: 'Files', icon: FolderOpen },
  { to: '/notifications', label: 'Notifications', icon: Bell },
  { to: '/profile', label: 'Profile', icon: UserCircle },
];

const ADMIN_NAV = [
  { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck },
  { to: '/admin/employees', label: 'Employees', icon: UserCircle },
  { to: '/admin/audit', label: 'Audit Logs', icon: ScrollText },
  { to: '/admin/settings', label: 'Settings', icon: Settings2 },
];

interface SearchResult {
  users: { id: string; fullName: string; profilePicture?: string | null; jobTitle?: string | null; email?: string }[];
  groups: { id: string; name?: string | null; type: string }[];
  messages: { id: string; content?: string | null; conversationId: string; sender?: { fullName: string } }[];
  files: { id: string; name: string; url: string }[];
  meetings: { id: string; title: string; startTime: string }[];
}

export default function AppLayout() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [search, setSearch] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    loadNotifications();
    const t = setInterval(loadNotifications, 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const delay = setTimeout(async () => {
      if (!search.trim()) {
        setSearchResults(null);
        return;
      }
            try {
        const res = await apiGet<SearchResult>('/api/search', { q: search, limit: 6 });
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      }
    }, 350);
    return () => clearTimeout(delay);
  }, [search]);

  async function loadNotifications() {
    try {
      const data = await apiGet<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setNotifications(data.notifications);
      setUnreadNotif(data.unreadCount);
    } catch {}
  }

  async function markAllRead() {
    try {
      await fetch('/api/notifications/read-all', { method: 'POST' }).then((r) => r.json());
      setUnreadNotif(0);
      setNotifications((n) => n.map((x) => ({ ...x, readAt: new Date().toISOString() })));
    } catch {}
  }

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  return (
    <div className="flex min-h-screen bg-[#050b08] text-[#effaf4]">
      {/* Sidebar (desktop) */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-[#1e352b] bg-[#07100c] sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-5 h-16 border-b border-[#1e352b]">
          <div className="w-9 h-9 rounded-xl grid place-items-center bg-gradient-to-br from-[#4de5a0] to-[#188e5b] text-[#04120c] font-black text-sm">
            K
          </div>
          <span className="font-bold tracking-tight">Kinite</span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 scroll-slim space-y-1">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-colors relative',
                  isActive ? 'bg-[#12251d] text-[#effaf4]' : 'text-[#8ba399] hover:bg-[#0d1a15] hover:text-[#effaf4]'
                )
              }
            >
              <item.icon size={17} />
              <span className="flex-1">{item.label}</span>
              {item.to === '/chat' && <UnreadBadge />}
            </NavLink>
          ))}

          {isAdmin && (
            <>
              <div className="px-3 pt-4 pb-1 text-[10px] font-black uppercase tracking-[0.12em] text-[#6f887d]">
                Administration
              </div>
              {ADMIN_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/admin'}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-colors',
                      isActive ? 'bg-[#12251d] text-[#effaf4]' : 'text-[#8ba399] hover:bg-[#0d1a15] hover:text-[#effaf4]'
                    )
                  }
                >
                  <item.icon size={17} />
                  <span className="flex-1">{item.label}</span>
                </NavLink>
              ))}
            </>
          )}
        </nav>

        <div className="border-t border-[#1e352b] p-3">
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-[#0d1a15] transition-colors cursor-pointer" onClick={() => navigate('/profile')}>
            <Avatar name={user?.fullName ?? 'U'} src={user?.profilePicture} size={34} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold truncate">{user?.fullName}</p>
              <p className="text-[11px] text-[#8ba399] truncate">{user?.jobTitle ?? user?.role}</p>
            </div>
            <button onClick={handleLogout} title="Logout" className="text-[#8ba399] hover:text-[#ff707c] transition-colors">
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-40 flex items-center justify-between h-14 px-4 border-b border-[#1e352b] bg-[#07100c]/95 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <button onClick={() => setMobileOpen(true)} aria-label="Open menu" className="text-[#8ba399] hover:text-white">
            <Menu size={20} />
          </button>
          <div className="w-8 h-8 rounded-lg grid place-items-center bg-gradient-to-br from-[#4de5a0] to-[#188e5b] text-[#04120c] font-black text-xs">K</div>
          <span className="font-bold">Kinite</span>
        </div>
        <ConnectionBadge status={connectionStatus} />
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-[#07100c] border-r border-[#1e352b] p-4 fade-in">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg grid place-items-center bg-gradient-to-br from-[#4de5a0] to-[#188e5b] text-[#04120c] font-black text-xs">K</div>
                <span className="font-bold">Kinite</span>
              </div>
              <button onClick={() => setMobileOpen(false)} aria-label="Close menu" className="text-[#8ba399] hover:text-white">
                <X size={18} />
              </button>
            </div>
            <nav className="space-y-1">
              {[...NAV, ...(isAdmin ? ADMIN_NAV : [])].map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/' || item.to === '/admin'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-lg text-[14px]',
                      isActive ? 'bg-[#12251d] text-white' : 'text-[#8ba399]'
                    )
                  }
                >
                  <item.icon size={17} />
                  {item.label}
                </NavLink>
              ))}
            </nav>
            <div className="absolute bottom-4 inset-x-4 border-t border-[#1e352b] pt-3">
              <div className="flex items-center gap-3">
                <Avatar name={user?.fullName ?? 'U'} src={user?.profilePicture} size={32} />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold truncate">{user?.fullName}</p>
                  <p className="text-[11px] text-[#8ba399]">{user?.role}</p>
                </div>
                <button onClick={handleLogout} className="text-[#8ba399] hover:text-[#ff707c]"><LogOut size={16} /></button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-0">
        {/* Topbar */}
        <header className="hidden lg:flex items-center gap-4 h-16 px-6 border-b border-[#1e352b] bg-[#0a1310]/80 backdrop-blur sticky top-0 z-30">
          <div className="relative flex-1 max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6f887d]" />
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people, messages, files, meetings…"
              className="w-full bg-[#09150f] border border-[#1e352b] rounded-lg pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[#2c5b47] transition-colors"
            />
            {searchResults && (
              <div className="absolute top-full mt-2 w-full bg-[#0c1813] border border-[#1e352b] rounded-xl shadow-2xl overflow-hidden fade-in">
                <div className="max-h-96 overflow-y-auto scroll-slim">
                  {searchResults.users.length > 0 && (
                    <div className="p-2">
                      <p className="px-2 py-1 text-[10px] font-black uppercase tracking-widest text-[#6f887d]">People</p>
                      {searchResults.users.map((u) => (
                        <button key={u.id} onClick={() => { startChat(u.id); setSearch(''); }} className="flex items-center gap-3 w-full px-2 py-2 rounded-lg hover:bg-[#12251d] text-left">
                          <Avatar name={u.fullName} src={u.profilePicture} size={30} />
                          <div>
                            <p className="text-[13px] font-semibold">{u.fullName}</p>
                            <p className="text-[11px] text-[#8ba399]">{u.jobTitle ?? u.email}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.groups.length > 0 && (
                    <div className="p-2 border-t border-[#1e352b]">
                      <p className="px-2 py-1 text-[10px] font-black uppercase tracking-widest text-[#6f887d]">Groups</p>
                      {searchResults.groups.map((g) => (
                        <button key={g.id} onClick={() => { navigate(`/chat/${g.id}`); setSearch(''); }} className="flex items-center gap-3 w-full px-2 py-2 rounded-lg hover:bg-[#12251d] text-left">
                          <Avatar name={g.name ?? 'G'} size={30} />
                          <p className="text-[13px] font-semibold">{g.name}</p>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.messages.length > 0 && (
                    <div className="p-2 border-t border-[#1e352b]">
                      <p className="px-2 py-1 text-[10px] font-black uppercase tracking-widest text-[#6f887d]">Messages</p>
                      {searchResults.messages.map((m) => (
                        <button key={m.id} onClick={() => { navigate(`/chat/${m.conversationId}`); setSearch(''); }} className="flex items-center gap-3 w-full px-2 py-2 rounded-lg hover:bg-[#12251d] text-left">
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold truncate">{m.sender?.fullName}</p>
                            <p className="text-[12px] text-[#8ba399] truncate">{m.content}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.files.length > 0 && (
                    <div className="p-2 border-t border-[#1e352b]">
                      <p className="px-2 py-1 text-[10px] font-black uppercase tracking-widest text-[#6f887d]">Files</p>
                      {searchResults.files.map((f) => (
                        <a key={f.id} href={f.url} className="flex items-center gap-3 w-full px-2 py-2 rounded-lg hover:bg-[#12251d] text-left" download>
                          <FolderOpen size={16} className="text-[#4de5a0] flex-none" />
                          <p className="text-[13px] font-semibold truncate">{f.name}</p>
                        </a>
                      ))}
                    </div>
                  )}
                  {searchResults.meetings.length > 0 && (
                    <div className="p-2 border-t border-[#1e352b]">
                      <p className="px-2 py-1 text-[10px] font-black uppercase tracking-widest text-[#6f887d]">Meetings</p>
                      {searchResults.meetings.map((m) => (
                        <button key={m.id} onClick={() => { navigate(`/meetings`); setSearch(''); }} className="flex items-center gap-3 w-full px-2 py-2 rounded-lg hover:bg-[#12251d] text-left">
                          <Video size={16} className="text-[#e6c66d] flex-none" />
                          <p className="text-[13px] font-semibold">{m.title}</p>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.users.length === 0 && searchResults.groups.length === 0 && searchResults.messages.length === 0 && searchResults.files.length === 0 && searchResults.meetings.length === 0 && (
                    <p className="px-4 py-4 text-[12px] text-[#8ba399]">No results for "{search}"</p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="ml-auto flex items-center gap-3">
            <ConnectionBadge status={connectionStatus} />
            <div className="relative">
              <button onClick={() => { setNotifOpen(!notifOpen); if (!notifOpen) markAllRead(); }} className="relative p-2 rounded-lg hover:bg-[#12251d] text-[#8ba399] hover:text-white transition-colors" aria-label="Notifications">
                <Bell size={18} />
                {unreadNotif > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#4de5a0] text-[#04120c] text-[10px] font-bold grid place-items-center">
                    {unreadNotif > 99 ? '99+' : unreadNotif}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-80 bg-[#0c1813] border border-[#1e352b] rounded-xl shadow-2xl overflow-hidden fade-in">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#1e352b]">
                    <p className="font-bold text-[13px]">Notifications</p>
                    <button onClick={() => navigate('/notifications')} className="text-[11px] text-[#4de5a0] hover:underline">View all</button>
                  </div>
                  <div className="max-h-80 overflow-y-auto scroll-slim">
                    {notifications.length === 0 && <p className="px-4 py-6 text-center text-[12px] text-[#8ba399]">No notifications yet</p>}
                    {notifications.map((n) => (
                      <button key={n.id} onClick={() => { navigate(n.link ?? '/notifications'); setNotifOpen(false); }} className={cn('flex gap-3 w-full px-4 py-3 text-left hover:bg-[#12251d] transition-colors', !n.readAt && 'bg-[#0f2018]')}>
                        <span className={cn('w-2 h-2 rounded-full mt-1.5 flex-none', n.readAt ? 'bg-[#2b4d3d]' : 'bg-[#4de5a0]')} />
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#effaf4]">{n.title}</p>
                          <p className="text-[12px] text-[#8ba399] truncate">{n.body}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 min-w-0 pt-14 lg:pt-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function UnreadBadge() {
  const conversations = useChatStore((s) => s.conversations);
  const total = conversations.reduce((sum, c) => sum + (c.unreadCount ?? 0), 0);
  if (total === 0) return null;
  return <Badge color="default">{total > 99 ? '99+' : total}</Badge>;
}

async function startChat(userId: string) {
  try {
    const data = await apiPost<{ conversationId: string }>('/api/conversations/direct', { userId });
    window.location.href = `/chat/${data.conversationId}`;
  } catch {
    window.location.href = '/chat';
  }
}