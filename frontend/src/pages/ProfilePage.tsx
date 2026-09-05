import { useRef, useState } from 'react';
import { Camera, Save, KeyRound } from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import { apiPatch, apiPost, getErrorMessage } from '../lib/api';
import { Avatar, Badge, Spinner, formatDate } from '../components/ui';
import type { User } from '../lib/types';

export default function ProfilePage() {
  const { user, setUser } = useAuthStore();
  const [form, setForm] = useState({
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
    jobTitle: user?.jobTitle ?? '',
    bio: user?.bio ?? '',
    location: user?.location ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function saveProfile() {
    setSaving(true);
    setError('');
    setMsg('');
    try {
      const data = await apiPatch<User>('/api/users/profile/me', form);
      setUser(data);
      setMsg('Profile updated successfully');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const currentPassword = data.get('currentPassword') as string;
    const newPassword = data.get('newPassword') as string;
    const confirm = data.get('confirm') as string;
    setError('');
    setMsg('');
    if (newPassword !== confirm) { setError('New passwords do not match'); return; }
    setPwSaving(true);
    try {
      await apiPost('/api/users/profile/me/password', { currentPassword, newPassword });
      setMsg('Password changed successfully');
      e.currentTarget.reset();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setPwSaving(false);
    }
  }

  async function uploadPicture(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      const data = await apiPost<User>('/api/users/profile/me/picture', fd);
      setUser(data);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }

  if (!user) return null;

  return (
    <div className="p-5 lg:p-8 max-w-3xl mx-auto fade-in">
      <h1 className="text-2xl font-bold tracking-tight mb-6">My profile</h1>

      <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] p-6 mb-5">
        <div className="flex items-center gap-4 mb-6">
          <div className="relative">
            <Avatar name={user.fullName} src={user.profilePicture} size={72} />
            <button onClick={() => fileInputRef.current?.click()} className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-[#12251d] border border-[#1e352b] grid place-items-center text-[#4de5a0] hover:bg-[#12251d] transition-colors" title="Change photo">
              <Camera size={14} />
            </button>
            <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={uploadPicture} />
          </div>
          <div>
            <h2 className="text-xl font-bold">{user.fullName}</h2>
            <p className="text-sm text-[#8ba399]">{user.jobTitle ?? 'No title'} · {user.department?.name ?? 'No department'}</p>
            <div className="flex gap-2 mt-2">
              <Badge color={user.role === 'SUPER_ADMIN' ? 'gold' : user.role === 'ADMIN' ? 'blue' : 'default'}>{user.role}</Badge>
              <Badge color={user.status === 'ACTIVE' ? 'default' : 'muted'}>{user.status}</Badge>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Full name</label>
            <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Job title</label>
            <input value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Location</label>
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Bio</label>
            <textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60 resize-none h-24" />
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 mt-5">
          <div className="rounded-xl bg-[#0e1a15] border border-[#1e352b] p-3.5">
            <p className="text-[11px] text-[#6f887d] uppercase tracking-widest font-bold">Employee ID</p>
            <p className="font-mono text-[14px] mt-1">{user.employeeId}</p>
          </div>
          <div className="rounded-xl bg-[#0e1a15] border border-[#1e352b] p-3.5">
            <p className="text-[11px] text-[#6f887d] uppercase tracking-widest font-bold">Email</p>
            <p className="text-[14px] mt-1 truncate">{user.email}</p>
          </div>
          <div className="rounded-xl bg-[#0e1a15] border border-[#1e352b] p-3.5">
            <p className="text-[11px] text-[#6f887d] uppercase tracking-widest font-bold">Joined</p>
            <p className="text-[14px] mt-1">{user.joiningDate ? formatDate(user.joiningDate) : '—'}</p>
          </div>
        </div>

        <div className="flex items-center gap-3 mt-5">
          <button onClick={saveProfile} disabled={saving} className="flex items-center gap-2 bg-[#4de5a0] text-[#04120c] font-bold rounded-xl px-5 py-2.5 text-[14px] hover:bg-[#68efb1] transition-colors disabled:opacity-60">
            {saving && <Spinner size={15} />} <Save size={15} /> Save changes
          </button>
          {msg && <span className="text-[13px] text-[#4de5a0]">{msg}</span>}
          {error && <span className="text-[13px] text-[#ff707c]">{error}</span>}
        </div>
      </div>

      <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] p-6">
        <h2 className="font-bold mb-4 flex items-center gap-2"><KeyRound size={16} /> Change password</h2>
        <form onSubmit={changePassword} className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Current password</label>
            <input name="currentPassword" type="password" required className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">New password</label>
            <input name="newPassword" type="password" required minLength={8} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Confirm new password</label>
            <input name="confirm" type="password" required minLength={8} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div className="sm:col-span-3">
            <button type="submit" disabled={pwSaving} className="flex items-center gap-2 bg-[#12251d] border border-[#2b5544] text-[#4de5a0] font-bold rounded-xl px-5 py-2.5 text-[14px] hover:bg-[#17432f] transition-colors disabled:opacity-60">
              {pwSaving && <Spinner size={15} />} Update password
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}