import { useEffect, useState } from 'react';
import { Bell, CheckCheck, MailOpen } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiGet, apiPost } from '../lib/api';
import { EmptyState, Spinner, cn, timeAgo } from '../components/ui';
import type { NotificationItem } from '../lib/types';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const data = await apiGet<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(data.notifications);
    } catch {
    } finally {
      setLoading(false);
    }
  }

  async function markAll() {
    try {
      await apiPost('/api/notifications/read-all');
      setNotifications((n) => n.map((x) => ({ ...x, readAt: new Date().toISOString() })));
    } catch {}
  }

  async function markOne(id: string, link?: string | null) {
    try { await apiPost(`/api/notifications/${id}/read`); } catch {}
    setNotifications((n) => n.map((x) => (x.id === id ? { ...x, readAt: new Date().toISOString() } : x)));
    if (link) navigate(link);
  }

  return (
    <div className="p-5 lg:p-8 max-w-3xl mx-auto fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm text-[#8ba399] mt-1">Your activity and alerts</p>
        </div>
        <button onClick={markAll} className="flex items-center gap-2 text-[13px] text-[#4de5a0] hover:underline">
          <CheckCheck size={15} /> Mark all as read
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner size={26} /></div>
      ) : notifications.length === 0 ? (
        <EmptyState icon={<Bell size={26} />} title="No notifications" subtitle="Messages, mentions and meeting invites will appear here" />
      ) : (
        <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] divide-y divide-[#12231c] overflow-hidden">
          {notifications.map((n) => (
            <button key={n.id} onClick={() => markOne(n.id, n.link)} className={cn('flex gap-3 w-full px-5 py-4 text-left hover:bg-[#0e1a15] transition-colors', !n.readAt && 'bg-[#0f2018]')}>
              <div className="flex-none w-10 h-10 rounded-xl bg-[#12251d] grid place-items-center text-[#4de5a0]">
                <MailOpen size={17} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className={cn('text-[14px]', n.readAt ? 'font-medium' : 'font-bold')}>{n.title}</p>
                  <span className="text-[11px] text-[#6f887d] flex-none">{timeAgo(n.createdAt)}</span>
                </div>
                <p className="text-[13px] text-[#8ba399] truncate">{n.body}</p>
              </div>
              {!n.readAt && <span className="w-2 h-2 rounded-full bg-[#4de5a0] mt-1 flex-none" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}