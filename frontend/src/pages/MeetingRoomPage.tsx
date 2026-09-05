import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Video, LogOut } from 'lucide-react';
import { apiGet, apiPost, getErrorMessage } from '../lib/api';
import { Spinner, EmptyState } from '../components/ui';
import type { Meeting } from '../lib/types';
import { useAuthStore } from '../stores/auth';

const JITSI_DOMAIN = import.meta.env.VITE_JITSI_DOMAIN ?? 'meet.jit.si';

declare global {
  interface Window {
    JitsiMeetExternalAPI?: any;
  }
}

export default function MeetingRoomPage() {
  const { meetingId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [joined, setJoined] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<any>(null);

  useEffect(() => {
    load();
    return () => {
      apiRef.current?.dispose();
    };
  }, []);

  async function load() {
    try {
      const data = await apiGet<Meeting>(`/api/meetings/${meetingId}`);
      setMeeting(data);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  async function join() {
    if (!meeting) return;
    try {
      await apiPost(`/api/meetings/${meeting.id}/join`, {});
      setJoined(true);
      setTimeout(() => initJitsi(), 100);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }

  function initJitsi() {
    const domain = JITSI_DOMAIN;
    const options = {
      roomName: meeting?.jitsiRoom,
      width: '100%',
      height: '100%',
      parentNode: containerRef.current,
      interfaceConfigOverwrite: {
        SHOW_JITSI_WATERMARK: false,
        SHOW_WATERMARK: false,
        SHOW_BRAND_WATERMARK: false,
        DEFAULT_REMOTE_DISPLAY_NAME: 'Colleague',
        TOOLBAR_BUTTONS: ['microphone', 'camera', 'closedcaptions', 'desktop', 'fullscreen', 'hangup', 'profile', 'chat', 'raisehand', 'videoquality', 'filmstrip', 'tileview', 'settings'],
      },
      configOverwrite: {
        disableDeepLinking: true,
        prejoinPageEnabled: false,
      },
      userInfo: {
        displayName: user?.fullName ?? 'Employee',
        email: user?.email ?? '',
      },
    };

    if (window.JitsiMeetExternalAPI) {
      apiRef.current = new window.JitsiMeetExternalAPI(domain, options);
      apiRef.current.on('videoConferenceLeft', () => navigate('/meetings'));
      apiRef.current.on('readyToClose', () => navigate('/meetings'));
    } else {
      setError('Jitsi API not loaded — the meeting link may be opened in a new tab instead.');
      window.open(`https://${domain}/${meeting?.jitsiRoom}`, '_blank');
      navigate('/meetings');
    }
  }

  if (loading) {
    return <div className="flex items-center justify-center h-screen"><Spinner size={30} /></div>;
  }

  if (error) {
    return <div className="flex items-center justify-center h-screen"><EmptyState title={error} /></div>;
  }

  if (!meeting) {
    return <div className="flex items-center justify-center h-screen"><EmptyState title="Meeting not found" /></div>;
  }

  return (
    <div className="flex flex-col h-screen bg-black">
      {!joined ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full text-center fade-in">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#4de5a0] to-[#188e5b] text-[#04120c] grid place-items-center mx-auto mb-5 text-2xl font-black">
              <Video size={26} />
            </div>
            <h1 className="text-2xl font-bold mb-1">{meeting.title}</h1>
            <p className="text-sm text-[#8ba399] mb-2">
              {new Date(meeting.startTime).toLocaleString()} · {meeting.timezone}
            </p>
            {meeting.description && <p className="text-sm text-[#8ba399] mb-4">{meeting.description}</p>}
            {meeting.status === 'CANCELLED' ? (
              <p className="text-[#ff707c] text-sm mb-4">This meeting has been cancelled.</p>
            ) : (
              <button onClick={join} className="w-full bg-[#4de5a0] text-[#04120c] font-bold rounded-xl py-3 text-[14px] hover:bg-[#68efb1] transition-colors flex items-center justify-center gap-2">
                <Video size={17} /> Join meeting
              </button>
            )}
            <button onClick={() => navigate('/meetings')} className="mt-3 text-[#8ba399] text-sm hover:text-white">Back to meetings</button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between px-4 py-2 bg-[#07100c] border-b border-[#1e352b]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#4de5a0] pulse-dot flex-none" />
              <p className="text-[13px] font-semibold truncate">{meeting.title}</p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => navigate('/meetings')} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#ff707c] text-white text-[12px] font-semibold hover:bg-[#ff8590] transition-colors">
                <LogOut size={14} /> Leave
              </button>
            </div>
          </div>
          <div ref={containerRef} className="flex-1" />
        </>
      )}
    </div>
  );
}