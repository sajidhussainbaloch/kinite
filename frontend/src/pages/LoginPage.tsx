import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../stores/auth';
import { getErrorMessage } from '../lib/api';
import { Spinner } from '../components/ui';

export default function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(identifier, password);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-grid">
      <div className="w-full max-w-md fade-in">
        <div className="flex justify-center mb-8">
          <div className="w-14 h-14 rounded-2xl grid place-items-center bg-gradient-to-br from-[#4de5a0] to-[#188e5b] text-[#04120c] text-xl font-black shadow-lg shadow-[#4de5a0]/20">
            K
          </div>
        </div>
        <h1 className="text-center text-2xl font-bold tracking-tight mb-1">Kinite Portal</h1>
        <p className="text-center text-sm text-[#8ba399] mb-8">Sign in with your company account</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Employee ID or Email</label>
            <input
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. ahmed@kinite.local"
              className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-4 py-3 text-[14px] outline-none focus:border-[#4de5a0]/60 transition-colors"
              autoFocus
            />
          </div>
          <div>
            <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Your password"
              className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-4 py-3 text-[14px] outline-none focus:border-[#4de5a0]/60 transition-colors"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#4a1f24] bg-[#1a0c0e] text-[#ff707c] text-[13px] px-4 py-3 fade-in">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#4de5a0] text-[#04120c] font-bold rounded-xl py-3 text-[14px] hover:bg-[#68efb1] transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
          >
            {loading && <Spinner size={16} />}
            Sign in
          </button>
        </form>

        <div className="mt-8 rounded-xl border border-[#1e352b] bg-[#0a1310] p-4">
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#6f887d] mb-2">Demo accounts (password: Admin@1234)</p>
          <ul className="text-[12px] text-[#8ba399] space-y-1">
            <li>Super Admin — super@kinite.local</li>
            <li>Admin — ayesha@kinite.local</li>
            <li>Employee — ahmed@kinite.local</li>
          </ul>
        </div>
      </div>
    </div>
  );
}