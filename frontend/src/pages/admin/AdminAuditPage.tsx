import { useEffect, useState } from 'react';
import { Search, ScrollText, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiGet } from '../../lib/api';
import { Avatar, EmptyState, Spinner, cn, timeAgo } from '../../components/ui';
import type { AuditLog } from '../../lib/types';

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load(1);
  }, []);

  async function load(p: number) {
    setLoading(true);
    try {
      const d = await apiGet<{ logs: AuditLog[]; total: number }>('/api/admin/audit-logs', {
        page: p,
        pageSize: 25,
        q: search || undefined,
        action: actionFilter || undefined,
      });
      setLogs(d.logs);
      setTotal(d.total);
      setPage(p);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / 25));
  const actions = Array.from(new Set(logs.map((l) => l.action))).sort();

  return (
    <div className="p-5 lg:p-8 max-w-6xl mx-auto fade-in">
      <h1 className="text-2xl font-bold tracking-tight mb-1">Audit logs</h1>
      <p className="text-sm text-[#8ba399] mb-6">Tracked system events and admin actions</p>

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6f887d]" />
          <input value={search} onChange={(e) => { setSearch(e.target.value); load(1); }} placeholder="Search logs…" className="w-full bg-[#09150f] border border-[#1e352b] rounded-lg pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]" />
        </div>
        <select value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); load(1); }} className="bg-[#09150f] border border-[#1e352b] rounded-lg px-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]">
          <option value="">All actions</option>
          {actions.map((a) => <option key={a} value={a}>{a.toLowerCase().replace(/_/g, ' ')}</option>)}
        </select>
      </div>

      <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
        {loading ? (
          <div className="py-16 flex justify-center"><Spinner size={24} /></div>
        ) : logs.length === 0 ? (
          <EmptyState icon={<ScrollText size={24} />} title="No logs found" />
        ) : (
          <div className="divide-y divide-[#12231c] max-h-[70vh] overflow-y-auto scroll-slim">
            {logs.map((l) => (
              <div key={l.id} className="flex gap-3 px-5 py-3 hover:bg-[#0e1a15] transition-colors">
                <div className="flex-none mt-0.5">
                  <Avatar name={l.user?.fullName ?? 'System'} src={l.user?.profilePicture} size={30} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px]">
                    <span className="font-semibold">{l.user?.fullName ?? 'System'}</span>
                    <span className="text-[#8ba399]"> {l.action.toLowerCase().replace(/_/g, ' ')}</span>
                    {l.entity && <span className="text-[#6f887d]"> · {l.entity} {l.entityId?.slice(0, 8) ?? ''}</span>}
                  </p>
                  <p className="text-[11px] text-[#6f887d] mt-0.5">{timeAgo(l.createdAt)} · {l.ip ?? 'no ip'}</p>
                  {l.metadata && Object.keys(l.metadata).length > 0 && (
                    <pre className="text-[10px] text-[#8ba399] mt-1 bg-[#0e1a15] rounded-lg p-2 overflow-x-auto max-w-full">
                      {JSON.stringify(l.metadata, null, 1)}
                    </pre>
                  )}
                </div>
                <span className={cn('flex-none text-[10px] font-bold uppercase tracking-widest text-[#4de5a0]')}>#{l.id.slice(0, 6)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-[12px] text-[#8ba399]">Page {page} of {totalPages} · {total} logs</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => load(page - 1)} className="p-2 rounded-lg border border-[#1e352b] text-[#8ba399] hover:text-white disabled:opacity-40"><ChevronLeft size={15} /></button>
            <button disabled={page >= totalPages} onClick={() => load(page + 1)} className="p-2 rounded-lg border border-[#1e352b] text-[#8ba399} hover:text-white disabled:opacity-40"><ChevronRight size={15} /></button>
          </div>
        </div>
      )}
    </div>
  );
}