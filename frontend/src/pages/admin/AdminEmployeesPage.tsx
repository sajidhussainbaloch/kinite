import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Trash2, KeyRound, ChevronLeft, ChevronRight } from 'lucide-react';
import { apiGet, apiPost, apiPatch, apiDelete, getErrorMessage } from '../../lib/api';
import { Avatar, Badge, EmptyState, Modal, Spinner, cn, timeAgo } from '../../components/ui';
import type { User } from '../../lib/types';
import { useAuthStore } from '../../stores/auth';

interface PageData {
  users: User[];
  total: number;
  page: number;
  pageSize: number;
}

export default function AdminEmployeesPage() {
  const me = useAuthStore((s) => s.user);
  const [data, setData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [editUser, setEditUser] = useState<User | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState<string | null>(null);

  useEffect(() => {
    load(page);
  }, [page, search, roleFilter, statusFilter]);

  async function load(p: number) {
    setLoading(true);
    try {
      const d = await apiGet<PageData>('/api/admin/employees', {
        page: p,
        pageSize: 15,
        search: search || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
      });
      setData(d);
    } catch {
      setData({ users: [], total: 0, page: 1, pageSize: 15 });
    } finally {
      setLoading(false);
    }
  }

  async function toggleStatus(u: User) {
    try {
      await apiPatch(`/api/admin/employees/${u.id}`, { status: u.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' });
      load(page);
    } catch {}
  }

  async function remove(u: User) {
    if (!confirm(`Delete ${u.fullName}? Their account will be disabled.`)) return;
    try {
      await apiDelete(`/api/admin/employees/${u.id}`);
      load(page);
    } catch {}
  }

  const totalPages = Math.max(1, Math.ceil((data?.total ?? 0) / 15));

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Employees</h1>
          <p className="text-sm text-[#8ba399] mt-1">{data?.total ?? 0} accounts</p>
        </div>
        <button onClick={() => setCreateOpen(true)} className="flex items-center gap-2 bg-[#4de5a0] text-[#04120c] font-semibold text-[13px] px-4 py-2.5 rounded-xl hover:bg-[#68efb1] transition-colors">
          <Plus size={16} /> Create employee
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6f887d]" />
          <input value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} placeholder="Search name, email, ID…" className="w-full bg-[#09150f] border border-[#1e352b] rounded-lg pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]" />
        </div>
        <select value={roleFilter} onChange={(e) => { setPage(1); setRoleFilter(e.target.value); }} className="bg-[#09150f] border border-[#1e352b] rounded-lg px-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]">
          <option value="">All roles</option>
          <option value="SUPER_ADMIN">Super Admin</option>
          <option value="ADMIN">Admin</option>
          <option value="EMPLOYEE">Employee</option>
        </select>
        <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="bg-[#09150f] border border-[#1e352b] rounded-lg px-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="DISABLED">Disabled</option>
          <option value="PENDING">Pending</option>
        </select>
      </div>

      <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#1e352b] text-[11px] uppercase tracking-widest text-[#6f887d]">
                <th className="px-5 py-3 font-bold">Employee</th>
                <th className="px-4 py-3 font-bold">ID</th>
                <th className="px-4 py-3 font-bold">Department</th>
                <th className="px-4 py-3 font-bold">Role</th>
                <th className="px-4 py-3 font-bold">Status</th>
                <th className="px-4 py-3 font-bold">Last seen</th>
                <th className="px-4 py-3 font-bold">Created</th>
                <th className="px-4 py-3 font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#12231c]">
              {loading ? (
                <tr><td colSpan={8} className="py-12 text-center"><Spinner size={24} /></td></tr>
              ) : data!.users.length === 0 ? (
                <tr><td colSpan={8}><EmptyState title="No employees found" /></td></tr>
              ) : data!.users.map((u) => (
                <tr key={u.id} className="hover:bg-[#0e1a15] transition-colors">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.fullName} src={u.profilePicture} size={34} />
                      <div className="min-w-0">
                        <p className="font-semibold truncate">{u.fullName} {u.id === me?.id && <span className="text-[10px] text-[#4de5a0]">(you)</span>}</p>
                        <p className="text-[11px] text-[#8ba399] truncate">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-[12px]">{u.employeeId}</td>
                  <td className="px-4 py-3">{u.department?.name ?? '—'}</td>
                  <td className="px-4 py-3"><Badge color={u.role === 'SUPER_ADMIN' ? 'gold' : u.role === 'ADMIN' ? 'blue' : 'default'}>{u.role}</Badge></td>
                  <td className="px-4 py-3">
                    <span className={cn('inline-flex items-center gap-1.5 text-[12px]', u.status === 'ACTIVE' ? 'text-[#4de5a0]' : u.status === 'DISABLED' ? 'text-[#ff707c]' : 'text-[#e6c66d]')}>
                      <span className={cn('w-1.5 h-1.5 rounded-full', u.status === 'ACTIVE' ? 'bg-[#4de5a0]' : u.status === 'DISABLED' ? 'bg-[#ff707c]' : 'bg-[#e6c66d]')} />
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#8ba399]">{u.lastSeen ? timeAgo(u.lastSeen) : 'Never'}</td>
                  <td className="px-4 py-3 text-[#8ba399]">{timeAgo(u.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button onClick={() => setEditUser(u)} className="p-1.5 rounded-lg hover:bg-[#12251d] text-[#4de5a0]" title="Edit"><Pencil size={14} /></button>
                      <button onClick={() => setResetOpen(u.id)} className="p-1.5 rounded-lg hover:bg-[#12251d} text-[#e6c66d]" title="Reset password"><KeyRound size={14} /></button>
                      <button onClick={() => toggleStatus(u)} className={cn('p-1.5 rounded-lg hover:bg-[#12251d]', u.status === 'ACTIVE' ? 'text-[#e6c66d]' : 'text-[#4de5a0]')} title={u.status === 'ACTIVE' ? 'Disable' : 'Enable'}>
                        <Pencil size={0} className="hidden" />
                        {u.status === 'ACTIVE' ? '⏸' : '▶'}
                      </button>
                      <button onClick={() => remove(u)} className="p-1.5 rounded-lg hover:bg-[#2a1216] text-[#ff707c]" title="Delete"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-[12px] text-[#8ba399]">Page {page} of {totalPages}</span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="p-2 rounded-lg border border-[#1e352b] text-[#8ba399] hover:text-white disabled:opacity-40"><ChevronLeft size={15} /></button>
            <button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="p-2 rounded-lg border border-[#1e352b] text-[#8ba399] hover:text-white disabled:opacity-40"><ChevronRight size={15} /></button>
          </div>
        </div>
      )}

      {createOpen && <EmployeeForm onClose={() => setCreateOpen(false)} onSaved={() => { setCreateOpen(false); load(1); }} />}
      {editUser && <EmployeeForm user={editUser} onClose={() => setEditUser(null)} onSaved={() => { setEditUser(null); load(page); }} />}
      {resetOpen && <ResetPasswordModal userId={resetOpen} onClose={() => setResetOpen(null)} onSaved={() => { setResetOpen(null); load(page); }} />}
    </div>
  );
}

function EmployeeForm({ user, onClose, onSaved }: { user?: User | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    fullName: user?.fullName ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    jobTitle: user?.jobTitle ?? '',
    employeeId: user?.employeeId ?? '',
    role: user?.role ?? 'EMPLOYEE',
    password: '',
    bio: user?.bio ?? '',
    location: user?.location ?? '',
    departmentId: user?.departmentId ?? '',
    joiningDate: user?.joiningDate?.slice(0, 10) ?? '',
  });
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiGet<{ id: string; name: string }[]>('/api/departments').then((d) => setDepartments(d)).catch(() => {});
  }, []);

  async function submit() {
    if (!form.fullName || !form.email) { setError('Name and email are required'); return; }
    setSaving(true);
    setError('');
    try {
      if (user) {
        await apiPatch(`/api/admin/employees/${user.id}`, form);
      } else {
        await apiPost('/api/admin/employees', form);
      }
      onSaved();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={user ? 'Edit employee' : 'Create employee'} wide>
      <div className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Full name</label>
            <input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Email</label>
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Employee ID</label>
            <input value={form.employeeId} onChange={(e) => setForm({ ...form, employeeId: e.target.value })} placeholder="auto" className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60 font-mono" />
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
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Department</label>
            <select value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60">
              <option value="">None</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Role</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as User['role'] })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60">
              <option value="EMPLOYEE">Employee</option>
              <option value="ADMIN">Admin</option>
              <option value="SUPER_ADMIN">Super Admin</option>
            </select>
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Joining date</label>
            <input type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Location</label>
            <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
        </div>
        {!user && (
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Password (leave empty for auto-generated)</label>
            <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
          </div>
        )}
        <div>
          <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Bio</label>
          <textarea value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60 resize-none h-20" />
        </div>
        {error && <p className="text-[#ff707c] text-[13px]">{error}</p>}
        <button onClick={submit} disabled={saving} className="w-full bg-[#4de5a0] text-[#04120c] font-bold rounded-xl py-2.5 text-[14px] hover:bg-[#68efb1] transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
          {saving && <Spinner size={15} />} {user ? 'Save changes' : 'Create employee'}
        </button>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ userId, onClose, onSaved }: { userId: string; onClose: () => void; onSaved: () => void }) {
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    setSaving(true);
    try {
      await apiPost(`/api/admin/employees/${userId}/reset-password`, { password });
      onSaved();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Reset password">
      <div className="space-y-4">
        <div>
          <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">New password</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="text" className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60 font-mono" />
          <p className="text-[11px] text-[#6f887d] mt-1">Share this password securely with the employee.</p>
        </div>
        {error && <p className="text-[#ff707c] text-[13px]">{error}</p>}
        <button onClick={submit} disabled={saving} className="w-full bg-[#4de5a0] text-[#04120c] font-bold rounded-xl py-2.5 text-[14px] hover:bg-[#68efb1] transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
          {saving && <Spinner size={15} />} Reset password
        </button>
      </div>
    </Modal>
  );
}