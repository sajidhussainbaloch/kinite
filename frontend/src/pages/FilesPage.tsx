import { useEffect, useState } from 'react';
import { FolderOpen, Download, Trash2, Search, FileText, Image as ImageIcon, Film, Music, Archive, File as FileIcon } from 'lucide-react';
import { apiGet, apiDelete } from '../lib/api';
import { Badge, EmptyState, Spinner, cn, formatBytes, timeAgo } from '../components/ui';
import type { FileItem } from '../lib/types';
import { useAuthStore } from '../stores/auth';

export default function FilesPage() {
  const user = useAuthStore((s) => s.user);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<'all' | 'mine' | 'shared'>('all');
  const [search, setSearch] = useState('');
  const [mimeFilter, setMimeFilter] = useState('');

  useEffect(() => {
    load();
  }, [scope, search, mimeFilter]);

  async function load() {
    setLoading(true);
    try {
      const data = await apiGet<FileItem[]>('/api/files', {
        scope,
        search: search || undefined,
        mime: mimeFilter || undefined,
        limit: 100,
      });
      setFiles(data);
    } catch {
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }

  async function remove(id: string) {
    if (!confirm('Delete this file? This cannot be undone.')) return;
    try {
      await apiDelete(`/api/files/${id}`);
      setFiles((f) => f.filter((x) => x.id !== id));
    } catch {}
  }

  const fileIcon = (mime: string) => {
    if (mime.startsWith('image/')) return <ImageIcon size={18} className="text-[#4de5a0]" />;
    if (mime.startsWith('video/')) return <Film size={18} className="text-[#e6c66d]" />;
    if (mime.startsWith('audio/')) return <Music size={18} className="text-[#a78bfa]" />;
    if (mime.includes('zip') || mime.includes('rar')) return <Archive size={18} className="text-[#f59e0b]" />;
    if (mime.startsWith('text/') || mime.includes('pdf') || mime.includes('document') || mime.includes('sheet') || mime.includes('presentation')) return <FileText size={18} className="text-[#67a5ff]" />;
    return <FileIcon size={18} className="text-[#8ba399]" />;
  };

  return (
    <div className="p-5 lg:p-8 max-w-6xl mx-auto fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Files</h1>
          <p className="text-sm text-[#8ba399] mt-1">Shared documents and media</p>
        </div>
        <div className="flex gap-2">
          {(['all', 'mine', 'shared'] as const).map((s) => (
            <button key={s} onClick={() => setScope(s)} className={cn('px-4 py-1.5 rounded-lg text-[13px] font-semibold border transition-colors', scope === s ? 'bg-[#12251d] text-[#effaf4] border-[#345b49]' : 'text-[#8ba399] border-[#1e352b] hover:text-[#effaf4]')}>
              {s === 'all' ? 'All' : s === 'mine' ? 'My files' : 'Shared with me'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6f887d]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search files…" className="w-full bg-[#09150f] border border-[#1e352b] rounded-lg pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]" />
        </div>
        <select value={mimeFilter} onChange={(e) => setMimeFilter(e.target.value)} className="bg-[#09150f] border border-[#1e352b] rounded-lg px-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]">
          <option value="">All types</option>
          <option value="image/">Images</option>
          <option value="video/">Videos</option>
          <option value="audio/">Audio</option>
          <option value="application/pdf">PDF</option>
          <option value="text/">Text</option>
        </select>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner size={26} /></div>
      ) : files.length === 0 ? (
        <EmptyState icon={<FolderOpen size={26} />} title="No files found" subtitle="Files shared in conversations appear here" />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {files.map((f) => (
            <div key={f.id} className="rounded-2xl border border-[#1e352b] bg-gradient-to-b from-[#0e1a15] to-[#09130f] p-4 hover:border-[#345b49] transition-all group">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#12251d] grid place-items-center flex-none">
                  {f.mime.startsWith('image/') && f.url ? (
                    <img src={f.url} alt={f.name} className="w-full h-full object-cover rounded-xl" />
                  ) : fileIcon(f.mime)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[13px] truncate">{f.name}</p>
                  <p className="text-[11px] text-[#8ba399]">{formatBytes(f.size)} · {timeAgo(f.createdAt)}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <Badge color="muted">{f.mime.split('/')[1] ?? 'file'}</Badge>
                    <span className="text-[11px] text-[#6f887d]">by {f.uploadedBy?.fullName ?? 'unknown'}</span>
                  </div>
                </div>
                <div className="flex gap-1 flex-none opacity-0 group-hover:opacity-100 transition-opacity">
                  <a href={f.url} download title="Download" className="p-2 rounded-lg hover:bg-[#12251d] text-[#4de5a0]"><Download size={15} /></a>
                  {(user?.id === f.uploadedBy?.id || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') && (
                    <button onClick={() => remove(f.id)} title="Delete" className="p-2 rounded-lg hover:bg-[#2a1216] text-[#ff707c]"><Trash2 size={15} /></button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}