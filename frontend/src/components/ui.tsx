import { useState } from 'react';
import { X } from 'lucide-react';

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

const AVATAR_COLORS = ['#4de5a0', '#e6c66d', '#67a5ff', '#ff8fa3', '#a78bfa', '#f59e0b', '#34d399', '#f472b6'];

export function Avatar({
  name,
  src,
  size = 38,
  className,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
}) {
  const initials = name
    .split(' ')
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  const colorIdx = name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length;

  if (src) {
    return (
      <img
        src={src}
        alt={name}
        style={{ width: size, height: size }}
        className={cn('rounded-full object-cover flex-none', className)}
      />
    );
  }

  return (
    <div
      style={{ width: size, height: size, background: AVATAR_COLORS[colorIdx], fontSize: size * 0.36, color: '#06130e' }}
      className={cn('rounded-full grid place-items-center font-extrabold flex-none select-none', className)}
    >
      {initials}
    </div>
  );
}

export function Badge({ children, color = 'default' }: { children: React.ReactNode; color?: string }) {
  const colors: Record<string, string> = {
    default: 'bg-[#1b4938] text-[#82efbe]',
    gold: 'bg-[#4a3f1a] text-[#e6c66d]',
    danger: 'bg-[#4a1f24] text-[#ff707c]',
    muted: 'bg-[#1e352b] text-[#8ba399]',
    blue: 'bg-[#1b2f4a] text-[#9fc3ff]',
  };
  return (
    <span className={cn('px-2 py-0.5 rounded-full text-[10px] font-bold', colors[color])}>{children}</span>
  );
}

export function Spinner({ size = 20 }: { size?: number }) {
  return (
    <div
      className="inline-block rounded-full border-2 border-[#1e352b] border-t-[#4de5a0] animate-spin"
      style={{ width: size, height: size }}
    />
  );
}

export function EmptyState({ icon, title, subtitle }: { icon?: React.ReactNode; title: string; subtitle?: string }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      {icon && <div className="mb-3 opacity-60">{icon}</div>}
      <p className="text-sm font-semibold text-[#effaf4]">{title}</p>
      {subtitle && <p className="text-xs text-[#8ba399] mt-1">{subtitle}</p>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={cn(
          'relative w-full rounded-2xl border border-[#1e352b] bg-[#0a1310] shadow-2xl fade-in max-h-[90vh] overflow-y-auto scroll-slim',
          wide ? 'max-w-3xl' : 'max-w-md'
        )}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e352b] sticky top-0 bg-[#0a1310]/95 backdrop-blur z-10">
          <h3 className="font-bold text-[15px]">{title}</h3>
          <button onClick={onClose} className="text-[#8ba399] hover:text-[#effaf4] transition-colors" aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function ConnectionBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; color: string; dot: string }> = {
    connected: { label: 'Connected', color: 'text-[#4de5a0]', dot: 'bg-[#4de5a0]' },
    connecting: { label: 'Connecting…', color: 'text-[#e6c66d]', dot: 'bg-[#e6c66d] pulse-dot' },
    reconnecting: { label: 'Reconnecting…', color: 'text-[#e6c66d]', dot: 'bg-[#e6c66d] pulse-dot' },
    disconnected: { label: 'Disconnected', color: 'text-[#ff707c]', dot: 'bg-[#ff707c]' },
  };
  const s = map[status] ?? map.disconnected;
  return (
    <span className={cn('inline-flex items-center gap-2 text-[11px] font-semibold', s.color)}>
      <span className={cn('w-2 h-2 rounded-full', s.dot)} />
      {s.label}
    </span>
  );
}

export function Tooltip({ text, x, y }: { text: string; x: number; y: number }) {
  return (
    <div
      className="pointer-events-none fixed z-[60] px-2.5 py-1.5 rounded-lg border border-[#3b604f] bg-[#0c1813] text-[#e9f7ef] text-[11px] shadow-xl opacity-0 transition-opacity duration-150 max-w-[240px]"
      style={{ left: x, top: y }}
    >
      {text}
    </div>
  );
}

export function useTooltip() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const attach = (el: HTMLElement | null, text: string) => {
    if (!el) return;
    el.addEventListener('mouseenter', (e) => {
      setTip({ text, x: (e as MouseEvent).clientX + 14, y: (e as MouseEvent).clientY + 14 });
    });
    el.addEventListener('mousemove', (e) => {
      setTip({ text, x: (e as MouseEvent).clientX + 14, y: (e as MouseEvent).clientY + 14 });
    });
    el.addEventListener('mouseleave', () => setTip(null));
  };
  return { tip, attach };
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function timeAgo(date: string): string {
  const diff = Date.now() - new Date(date).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(date).toLocaleDateString();
}

export function formatTime(date: string): string {
  return new Date(date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(date: string): string {
  return new Date(date).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}