import { useEffect, useState } from 'react';
import { Video, Plus, Calendar as CalendarIcon, Clock, MapPin, Users, XIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { apiGet, apiPost, apiPatch, getErrorMessage } from '../lib/api';
import { Avatar, Badge, Modal, Spinner, EmptyState, cn, formatTime } from '../components/ui';
import type { Meeting, User } from '../lib/types';

export default function MeetingsPage() {
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [view, setView] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [error, setError] = useState('');

  useEffect(() => {
    loadMeetings();
    loadUsers();
  }, []);

  async function loadMeetings() {
    setLoading(true);
    try {
      const data = await apiGet<Meeting[]>('/api/meetings', { scope: 'all' });
      setMeetings(data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function loadUsers() {
    try {
      const data = await apiGet<User[]>('/api/users', { limit: 200 });
      setUsers(data);
    } catch {}
  }

  const now = new Date();
  const filtered = meetings.filter((m) => {
    if (view === 'upcoming') return m.status === 'SCHEDULED' || m.status === 'LIVE';
    if (view === 'past') return m.status === 'COMPLETED' || m.status === 'CANCELLED' || new Date(m.endTime) < now;
    return true;
  });

  return (
    <div className="p-5 lg:p-8 max-w-6xl mx-auto fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Meetings</h1>
          <p className="text-sm text-[#8ba399] mt-1">Schedule, join and manage meetings</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-[#4de5a0] text-[#04120c] font-semibold text-[13px] px-4 py-2.5 rounded-xl hover:bg-[#68efb1] transition-colors">
          <Plus size={16} /> Schedule meeting
        </button>
      </div>

      <div className="flex gap-2 mb-6">
        {(['upcoming', 'past', 'all'] as const).map((v) => (
          <button key={v} onClick={() => setView(v)} className={cn('px-4 py-1.5 rounded-lg text-[13px] font-semibold border transition-colors', view === v ? 'bg-[#12251d] text-[#effaf4] border-[#345b49]' : 'text-[#8ba399] border-[#1e352b] hover:text-[#effaf4]')}>
            {v.charAt(0).toUpperCase() + v.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Spinner size={26} /></div>
      ) : error ? (
        <EmptyState title={error} />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Video size={24} />} title="No meetings here" subtitle="Schedule a meeting to get started" />
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filtered.map((m) => {
            const date = new Date(m.startTime);
            const isLive = m.status === 'LIVE';
            const isPast = m.status === 'COMPLETED' || m.status === 'CANCELLED' || new Date(m.endTime) < now;
            return (
              <div key={m.id} className={cn('rounded-2xl border bg-gradient-to-b from-[#0e1a15] to-[#09130f] p-5 hover:border-[#345b49] transition-all', isLive ? 'border-[#4de5a0] shadow-lg shadow-[#4de5a0]/10' : 'border-[#1e352b]')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      {isLive && <span className="w-2 h-2 rounded-full bg-[#4de5a0] pulse-dot" />}
                      <Badge color={m.status === 'CANCELLED' ? 'danger' : isLive ? 'default' : 'muted'}>{m.status}</Badge>
                    </div>
                    <h3 className="font-bold text-[16px] leading-tight">{m.title}</h3>
                    {m.description && <p className="text-[12px] text-[#8ba399] mt-1 line-clamp-2">{m.description}</p>}
                  </div>
                  <div className="flex flex-col items-end gap-1 flex-none">
                    <span className="text-[22px] font-black">{date.getDate()}</span>
                    <span className="text-[10px] uppercase tracking-widest text-[#6f887d]">{date.toLocaleString('en', { month: 'short' })}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 mt-4 text-[12px] text-[#8ba399]">
                  <span className="flex items-center gap-1.5"><Clock size={13} /> {formatTime(m.startTime)} – {formatTime(m.endTime)}</span>
                  <span className="flex items-center gap-1.5"><Users size={13} /> {m.participants.length} participants</span>
                  <span className="flex items-center gap-1.5"><MapPin size={13} /> {m.timezone}</span>
                </div>

                <div className="flex items-center gap-2 mt-4">
                  {isLive || (!isPast && m.status !== 'CANCELLED') ? (
                    <button onClick={() => navigate(`/meetings/${m.id}/join`)} className="flex-1 bg-[#4de5a0] text-[#04120c] font-bold text-[13px] py-2.5 rounded-xl hover:bg-[#68efb1] transition-colors flex items-center justify-center gap-2">
                      <Video size={15} /> {isLive ? 'Join now' : 'Join meeting'}
                    </button>
                  ) : null}
                  {m.status === 'CANCELLED' && <span className="text-[12px] text-[#ff707c]">Cancelled</span>}
                  {m.status === 'SCHEDULED' && (
                    <button onClick={() => setStatus(m.id, 'CANCELLED')} className="p-2.5 rounded-xl border border-[#1e352b] text-[#ff707c] hover:bg-[#2a1216] transition-colors" title="Cancel meeting"><XIcon size={15} /></button>
                  )}
                  <button onClick={() => navigate(`/meetings/${m.id}/join`)} className="p-2.5 rounded-xl border border-[#1e352b] text-[#8ba399] hover:text-white hover:bg-[#12251d] transition-colors" title="Copy link">
                    <CalendarIcon size={15} />
                  </button>
                </div>

                <div className="flex items-center -space-x-2 mt-4">
                  {m.participants.slice(0, 5).map((p) => (
                    <Avatar key={p.userId} name={p.user.fullName} src={p.user.profilePicture} size={26} className="ring-2 ring-[#0e1a15]" />
                  ))}
                  {m.participants.length > 5 && (
                    <span className="w-7 h-7 rounded-full bg-[#12251d] grid place-items-center text-[10px] font-bold ring-2 ring-[#0e1a15]">+{m.participants.length - 5}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {createOpen && (
        <CreateMeetingModal
          users={users}
          onClose={() => setCreateOpen(false)}
          onCreated={() => { setCreateOpen(false); loadMeetings(); }}
        />
      )}
    </div>
  );

  async function setStatus(id: string, status: string) {
    try {
      await apiPatch(`/api/meetings/${id}`, { status });
      loadMeetings();
    } catch {}
  }
}

function CreateMeetingModal({ users, onClose, onCreated }: { users: User[]; onClose: () => void; onCreated: () => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:00');
  const [selected, setSelected] = useState<string[]>([]);
  const [canShare, setCanShare] = useState(true);
  const [canMic, setCanMic] = useState(true);
  const [canCam, setCanCam] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (!title.trim()) { setError('Meeting title is required'); return; }
    const startDate = new Date(`${date}T${startTime}`);
    const endDate = new Date(`${date}T${endTime}`);
    if (endDate <= startDate) { setError('End time must be after start time'); return; }
    setSaving(true);
    try {
      await apiPost('/api/meetings', {
        title, description, date, startTime: startDate.toISOString(), endTime: endDate.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        participantIds: selected,
        canShareScreen: canShare, canMic, canCam,
      });
      onCreated();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Schedule a meeting" wide>
      <div className="space-y-4">
        <div>
          <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Title</label>
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" placeholder="e.g. Weekly sync" />
        </div>
        <div>
          <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Description (optional)</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60 resize-none h-20" />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Start</label>
            <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">End</label>
            <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
        </div>
        <div>
          <p className="text-[13px] font-semibold mb-1.5 text-[#8ba399]">Invite participants ({selected.length})</p>
          <div className="max-h-40 overflow-y-auto scroll-slim space-y-1">
            {users.map((u) => (
              <label key={u.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#12251d] cursor-pointer">
                <input type="checkbox" checked={selected.includes(u.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, u.id] : s.filter((x) => x !== u.id))} className="accent-[#4de5a0]" />
                <Avatar name={u.fullName} src={u.profilePicture} size={28} />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium truncate">{u.fullName}</p>
                  <p className="text-[11px] text-[#8ba399]">{u.jobTitle ?? u.email}</p>
                </div>
              </label>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={canShare} onChange={(e) => setCanShare(e.target.checked)} className="accent-[#4de5a0]" /> Screen sharing</label>
          <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={canMic} onChange={(e) => setCanMic(e.target.checked)} className="accent-[#4de5a0]" /> Microphone</label>
          <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={canCam} onChange={(e) => setCanCam(e.target.checked)} className="accent-[#4de5a0]" /> Camera</label>
        </div>
        {error && <p className="text-[#ff707c] text-[13px]">{error}</p>}
        <button onClick={submit} disabled={saving} className="w-full bg-[#4de5a0] text-[#04120c] font-bold rounded-xl py-2.5 text-[14px] hover:bg-[#68efb1] transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
          {saving && <Spinner size={15} />} Schedule meeting
        </button>
      </div>
    </Modal>
  );
}