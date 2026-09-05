import { useEffect, useState } from 'react';
import { Save, Plus, Building2 } from 'lucide-react';
import { apiGet, apiPost, apiPatch, getErrorMessage } from '../../lib/api';
import { Spinner } from '../../components/ui';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [departments, setDepartments] = useState<{ id: string; name: string; description?: string; _count?: { users: number } }[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    load();
  }, []);

  async function load() {
    try {
      const s = await apiGet<Record<string, string>>('/api/settings');
      setSettings(s);
      const d = await apiGet<{ id: string; name: string; description?: string; _count?: { users: number } }[]>('/api/departments');
      setDepartments(d);
    } catch {}
  }

  async function save() {
    setSaving(true);
    setError('');
    setMsg('');
    try {
      await apiPatch('/api/settings', settings);
      setMsg('Settings saved successfully');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  async function addDepartment() {
    const name = prompt('New department name:');
    if (!name) return;
    try {
      await apiPost('/api/departments', { name });
      await load();
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }

  function set(key: string, value: string) {
    setSettings((s) => ({ ...s, [key]: value }));
  }

  const fields: { key: string; label: string; type: string; hint?: string }[] = [
    { key: 'companyName', label: 'Company name', type: 'text' },
    { key: 'portalTitle', label: 'Portal title (browser tab title)', type: 'text' },
    { key: 'primaryColor', label: 'Primary color (hex)', type: 'text' },
    { key: 'timezone', label: 'Default timezone', type: 'text' },
    { key: 'allowedFileTypes', label: 'Allowed file extensions (comma separated)', type: 'text' },
    { key: 'maxUploadSizeMb', label: 'Max upload size (MB)', type: 'number' },
    { key: 'messageRetentionDays', label: 'Message retention (days, 0 = forever)', type: 'number' },
    { key: 'meetingReminderMinutes', label: 'Meeting reminder offsets (minutes, comma separated)', type: 'text' },
    { key: 'notificationEnabled', label: 'Notifications enabled', type: 'select', hint: 'true/false' },
  ];

  return (
    <div className="p-5 lg:p-8 max-w-3xl mx-auto fade-in">
      <h1 className="text-2xl font-bold tracking-tight mb-6">System settings</h1>

      <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] p-6 mb-5">
        <h2 className="font-bold mb-4">Company & branding</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">{f.label}</label>
              {f.type === 'select' ? (
                <select value={settings[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60">
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              ) : (
                <input type={f.type} value={settings[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b} rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" />
              )}
              {f.hint && <p className="text-[11px] text-[#6f887d] mt-1">{f.hint}</p>}
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3 mt-5">
          <button onClick={save} disabled={saving} className="flex items-center gap-2 bg-[#4de5a0] text-[#04120c] font-bold rounded-xl px-5 py-2.5 text-[14px] hover:bg-[#68efb1] transition-colors disabled:opacity-60">
            {saving && <Spinner size={15} />} <Save size={15} /> Save settings
          </button>
          {msg && <span className="text-[13px] text-[#4de5a0]">{msg}</span>}
          {error && <span className="text-[13px] text-[#ff707c]">{error}</span>}
        </div>
      </div>

      <div className="rounded-2xl border border-[#1e352b] bg-[#0a1310] overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b]">
          <h2 className="font-bold flex items-center gap-2"><Building2 size={16} /> Departments</h2>
          <button onClick={addDepartment} className="flex items-center gap-1.5 text-[12px] text-[#4de5a0] hover:underline"><Plus size={14} /> Add department</button>
        </div>
        <div className="divide-y divide-[#12231c]">
          {departments.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-3 px-5 py-3">
              <div>
                <p className="text-[14px] font-semibold">{d.name}</p>
                <p className="text-[11px] text-[#8ba399]">{d.description ?? 'No description'} · {d._count?.users ?? 0} members</p>
              </div>
              <button onClick={() => {
                const desc = prompt(`Description for ${d.name}:`, d.description ?? '');
                if (desc === null) return;
                apiPatch('/api/departments/' + d.id, { name: d.name, description: desc }).then(load).catch(() => {});
              }} className="text-[12px] text-[#8ba399] hover:text-white">Edit</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}