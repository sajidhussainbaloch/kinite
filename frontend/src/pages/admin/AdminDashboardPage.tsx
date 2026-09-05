import { useEffect, useState } from 'react';
import { Users, Wifi, Users2, MessageSquare, FileUp, HardDrive, Video, Activity, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiGet } from '../../lib/api';
import { Avatar, EmptyState, Spinner, formatBytes, timeAgo } from '../../components/ui';
import type { AuditLog } from '../../lib/types';

interface Stats {
  totalEmployees: number;
  onlineEmployees: number;
  activeGroups: number;
  messagesToday: number;
  filesToday: number;
  upcomingMeetings: number;
  storageBytes: number;
  totalFiles: number;
}

interface DashboardData {
  totals: Stats;
  messagesByDay: { date: string; count: number }[];
  recentUsers: { id: string; fullName: string; email: string; role: string; status: string; createdAt: string; profilePicture?: string }[];
  recentActivity: AuditLog[];
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const d = await apiGet<DashboardData>('/api/admin/dashboard');
      setData(d);
    } catch {
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div className="flex justify-center py-24"><Spinner size={28} /></div>;
  if (!data) return <EmptyState title="Could not load admin dashboard" />;

  const stats = [
    { label: 'Total employees', value: data.totals.totalEmployees, icon: Users, color: '#4de5a0' },
    { label: 'Online now', value: data.totals.onlineEmployees, icon: Wifi, color: '#34d399' },
    { label: 'Active groups', value: data.totals.activeGroups, icon: Users2, color: '#67a5ff' },
    { label: 'Messages today', value: data.totals.messagesToday, icon: MessageSquare, color: '#a78bfa' },
    { label: 'Files today', value: data.totals.filesToday, icon: FileUp, color: '#e6c66d' },
    { label: 'Storage used', value: formatBytes(data.totals.storageBytes), icon: HardDrive, color: '#f59e0b' },
    { label: 'Upcoming meetings', value: data.totals.upcomingMeetings, icon: Video, color: '#ff8fa3' },
  ];

  const maxMsg = Math.max(1, ...data.messagesByDay.map((d) => d.count));

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto fade-in">
      <h1 className="text-2xl font-bold tracking-tight mb-1 flex items-center gap-2"><ShieldCheck size={24} /> Admin dashboard</h1>
      <p className="text-sm text-[#8ba399] mb-6">System overview and activity</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map((s) => (
          <div key={s.label} className="rounded-2xl border border-[#1e352b] bg-gradient-to-b from-[#0e1a15] to-[#09130f] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="w-9 h-9 rounded-xl grid place-items-center" style={{ background: `${s.color}22`, color: s.color }}><s.icon size={17} /></span>
              <span className="text-xl font-black">{s.value}</span>
            </div>
            <p className="text-[12px] text-[#8ba399]">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-5 mb-6">
        <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] p-5">
          <div className="flex items-center gap-2 mb-4">
            <Activity size={16} className="text-[#4de5a0]" />
            <h2 className="font-bold text-[15px]">Messages (last 7 days)</h2>
          </div>
          <div className="flex items-end gap-2 h-32">
            {data.messagesByDay.length === 0 && <p className="text-[#8ba399] text-sm">No message activity recorded yet</p>}
            {data.messagesByDay.map((d) => (
              <div key={d.date} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                <span className="text-[10px] text-[#8ba399]">{d.count}</span>
                <div className="w-full bg-gradient-to-t from-[#17432f] to-[#4de5a0]" style={{ height: `${Math.max(4, (d.count / maxMsg) * 100)}%` }} />
                <span className="text-[10px] text-[#6f887d]">{new Date(d.date).toLocaleDateString([], { weekday: 'short' })}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
            <h2 className="font-bold text-[15px]">Recent activity</h2>
            <Link to="/admin/audit" className="text-[12px] text-[#4de5a0] hover:underline">View logs</Link>
          </div>
          <div className="divide-y divide-[#12231c] max-h-72 overflow-y-auto scroll-slim">
            {data.recentActivity.map((a) => (
              <div key={a.id} className="flex gap-3 px-5 py-3">
                <Avatar name={a.user?.fullName ?? 'System'} src={a.user?.profilePicture} size={28} />
                <div className="min-w-0">
                  <p className="text-[13px]">
                    <span className="font-semibold">{a.user?.fullName ?? 'System'}</span>
                    <span className="text-[#8ba399]"> {a.action.toLowerCase().replace(/_/g, ' ')}</span>
                  </p>
                  <p className="text-[11px] text-[#6f887d]">{timeAgo(a.createdAt)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
          <h2 className="font-bold text-[15px]">Newest employees</h2>
          <Link to="/admin/employees" className="text-[12px] text-[#4de5a0] hover:underline">Manage employees</Link>
        </div>
        <div className="divide-y divide-[#12231c]">
          {data.recentUsers.map((u) => (
            <div key={u.id} className="flex items-center gap-3 px-5 py-3 hover:bg-[#0e1a15] transition-colors">
              <Avatar name={u.fullName} src={u.profilePicture} size={34} />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold">{u.fullName}</p>
                <p className="text-[11px] text-[#8ba399]">{u.email} · {u.role}</p>
              </div>
              <span className="text-[11px] text-[#6f887d]">{timeAgo(u.createdAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}