import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Search, Plus, Phone, Video, Paperclip, Send, MoreVertical, Smile, X, Pencil, Trash2, Reply, Forward, Copy, Check, CheckCheck, MessageCircle,
} from 'lucide-react';
import { useAuthStore } from '../stores/auth';
import { useChatStore } from '../stores/chat';
import { apiGet, apiPost, apiDelete, mediaUrl } from '../lib/api';
import { emitTyping, emitMessageRead, getSocket, joinConversationRoom } from '../lib/socket';
import { Avatar, Badge, EmptyState, Modal, Spinner, cn, formatTime, formatBytes } from '../components/ui';
import type { Conversation, Message, User } from '../lib/types';

const EMOJIS = ['👍', '❤️', '😂', '✅', '🔥', '👏', '🎉', '😮'];

export default function ChatPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const {
    conversations, setConversations, activeConversationId, setActiveConversation,
    messagesByConversation, setMessages, appendMessage, updateMessage, removeMessage,
    typingUsers, onlineUsers, setOnline, setTyping,
  } = useChatStore();

  const [active, setActive] = useState<Conversation | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [loadError, setLoadError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; message: Message } | null>(null);

  useEffect(() => {
    loadConversations();
    loadUsers();
  }, []);

  useEffect(() => {
    if (conversationId) {
      setActiveConversation(conversationId);
      loadMessages(conversationId);
      joinConversationRoom(conversationId);
      emitMessageRead(conversationId);
    } else {
      setActiveConversation(null);
    }
  }, [conversationId]);

  useEffect(() => {
    const conv = conversations.find((c) => c.id === activeConversationId) ?? null;
    setActive(conv);
  }, [conversations, activeConversationId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [messagesByConversation[activeConversationId ?? '']]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket.connected) return;

    const onMessageNew = (msg: Message) => {
      if (msg.senderId !== user?.id && msg.conversationId === activeConversationId) {
        emitMessageRead(msg.conversationId);
      }
      appendMessage(msg);
      if (!activeConversationId) loadConversations();
    };
    const onMessageUpdated = (msg: Message) => updateMessage(msg);
    const onMessageDeleted = (payload: { id: string; conversationId: string }) => {
      removeMessage(payload.id, payload.conversationId);
    };
    const onReaction = (payload: { messageId: string; userId: string; conversationId: string; emoji: string; removed: boolean }) => {
      addReactionLocal(payload);
    };
    const onTypingStart = (payload: { userId: string; conversationId: string }) => {
      if (payload.userId === user?.id) return;
      const sender = users.find((u) => u.id === payload.userId);
      setTyping({ userId: payload.userId, conversationId: payload.conversationId, fullName: sender?.fullName ?? 'Someone' }, true);
    };
    const onTypingStop = (payload: { userId: string; conversationId: string }) => {
      setTyping({ userId: payload.userId, conversationId: payload.conversationId, fullName: '' }, false);
    };
    const onUserOnline = (payload: { userId: string }) => setOnline(payload.userId, true);
    const onUserOffline = (payload: { userId: string }) => setOnline(payload.userId, false);
    const onConversationNew = () => loadConversations();
    const onConversationUpdated = () => loadConversations();

    socket.on('message:new', onMessageNew);
    socket.on('message:updated', onMessageUpdated);
    socket.on('message:deleted', onMessageDeleted);
    socket.on('message:reaction', onReaction);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('user:online', onUserOnline);
    socket.on('user:offline', onUserOffline);
    socket.on('conversation:new', onConversationNew);
    socket.on('conversation:updated', onConversationUpdated);

    return () => {
      socket.off('message:new', onMessageNew);
      socket.off('message:updated', onMessageUpdated);
      socket.off('message:deleted', onMessageDeleted);
      socket.off('message:reaction', onReaction);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('user:online', onUserOnline);
      socket.off('user:offline', onUserOffline);
      socket.off('conversation:new', onConversationNew);
      socket.off('conversation:updated', onConversationUpdated);
    };
  }, [users, user?.id, activeConversationId]);

  async function loadConversations() {
    try {
      const data = await apiGet<Conversation[]>('/api/conversations');
      setConversations(data);
    } catch {}
  }

  async function loadUsers() {
    try {
      const data = await apiGet<User[]>('/api/users', { limit: 200 });
      setUsers(data);
    } catch {}
  }

  async function loadMessages(convId: string) {
    try {
      const data = await apiGet<Message[]>('/api/conversations/' + convId + '/messages', { limit: 100 });
      setMessages(convId, data);
    } catch {
      setLoadError('Could not load messages');
    }
  }

  function handleSend() {
    if (!activeConversationId || !draft.trim() || sending) return;
    setSending(true);
    const content = draft.trim();
    setDraft('');
    const mentions = extractMentions(content, users);
    apiPost('/api/messages', { conversationId: activeConversationId, content, mentions })
      .catch(() => {
        setDraft(content);
        setLoadError('Message failed to send — reconnecting…');
      })
      .finally(() => setSending(false));
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !activeConversationId) return;
    const type = file.type.startsWith('image/') ? 'IMAGE' : file.type.startsWith('audio/') ? 'AUDIO' : file.type.startsWith('video/') ? 'VIDEO' : 'FILE';
    const form = new FormData();
    form.append('file', file);
    form.append('conversationId', activeConversationId);
    form.append('type', type);
    setSending(true);
    apiPost('/api/messages/media', form)
      .catch(() => setLoadError('File upload failed'))
      .finally(() => setSending(false));
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function handleTyping() {
    if (!activeConversationId) return;
    const other = active?.members?.find((m) => m.userId !== user?.id);
    if (!other) return;
    emitTyping(other.userId, activeConversationId, true);
    if (typingTimeout.current) clearTimeout(typingTimeout.current);
    typingTimeout.current = setTimeout(() => {
      emitTyping(other.userId, activeConversationId, false);
    }, 2000);
  }

  const filteredConversations = conversations.filter((c) => {
    if (!search.trim()) return true;
    return (c.name ?? '').toLowerCase().includes(search.toLowerCase());
  });

  const messages = messagesByConversation[activeConversationId ?? ''] ?? [];
  const typing = typingUsers[activeConversationId ?? ''] ?? [];

  return (
    <div className="flex h-[calc(100vh-56px)] lg:h-screen">
      {/* Conversation list */}
      <div className={cn('w-full lg:w-80 shrink-0 border-r border-[#1e352b] flex flex-col bg-[#07100c]', activeConversationId && 'hidden lg:flex')}>
        <div className="p-3 border-b border-[#1e352b]">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6f887d]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search conversations…"
              className="w-full bg-[#09150f] border border-[#1e352b] rounded-lg pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[#2c5b47]"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto scroll-slim p-2">
          <button onClick={() => setNewGroupOpen(true)} className="w-full flex items-center gap-2 px-3 py-2.5 mb-2 rounded-lg border border-dashed border-[#2b5544] text-[#4de5a0] text-[13px] font-semibold hover:bg-[#12251d] transition-colors">
            <Plus size={16} /> New group
          </button>
          {filteredConversations.length === 0 && (
            <EmptyState title="No conversations" subtitle="Search or start a new chat" />
          )}
          {filteredConversations.map((c) => (
            <button
              key={c.id}
              onClick={() => navigate(`/chat/${c.id}`)}
              className={cn(
                'flex items-center gap-3 w-full p-3 rounded-xl transition-colors mb-0.5',
                c.id === activeConversationId ? 'bg-[#12251d]' : 'hover:bg-[#0e1a15]'
              )}
            >
              <div className="relative">
                <Avatar name={c.name ?? '?'} src={c.picture} size={42} />
                {c.type === 'DIRECT' && c.online && (
                  <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-[#4de5a0] border-2 border-[#07100c]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[13px] truncate">{c.name}</p>
                  {c.lastMessage && <span className="text-[10px] text-[#6f887d] flex-none">{formatTime(c.lastMessage.createdAt)}</span>}
                </div>
                <p className="text-[12px] text-[#8ba399] truncate">
                  {c.lastMessage ? `${c.lastMessage.senderName}: ${c.lastMessage.content ?? `📎 ${c.lastMessage.fileName}`}` : 'No messages yet'}
                </p>
              </div>
              {c.unreadCount > 0 && <Badge>{c.unreadCount}</Badge>}
            </button>
          ))}
        </div>
      </div>

      {/* Chat window */}
      <div className={cn('flex-1 min-w-0 flex flex-col', !activeConversationId && 'hidden lg:flex')}>
        {!active ? (
          <div className="flex-1 grid place-items-center">
            <EmptyState icon={<MessageCircle size={30} />} title="Select a conversation" subtitle="Choose a conversation on the left to start messaging" />
          </div>
        ) : (
          <>
            {/* Chat header */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#1e352b] bg-[#0a1310]/90 backdrop-blur">
              <div className="flex items-center gap-3 min-w-0">
                <button onClick={() => navigate('/chat')} className="lg:hidden text-[#8ba399] hover:text-white mr-1"><X size={18} /></button>
                <Avatar name={active.name ?? '?'} src={active.picture} size={38} />
                <div className="min-w-0">
                  <p className="font-semibold text-[14px] truncate">{active.name}</p>
                  <p className="text-[11px] text-[#8ba399]">
                    {active.type === 'DIRECT'
                      ? (onlineUsers[active.members?.find((m) => m.userId !== user?.id)?.userId ?? ''] ? 'Online' : 'Offline')
                      : `${active.members?.length ?? 0} members`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {active.type === 'DIRECT' && (
                  <>
                    <button className="p-2 rounded-lg hover:bg-[#12251d] text-[#8ba399] hover:text-white transition-colors" title="Voice call" onClick={() => startCall(active)}><Phone size={17} /></button>
                    <button className="p-2 rounded-lg hover:bg-[#12251d] text-[#8ba399] hover:text-white transition-colors" title="Video call" onClick={() => startMeet(active)}><Video size={17} /></button>
                  </>
                )}
                <button className="p-2 rounded-lg hover:bg-[#12251d] text-[#8ba399} hover:text-white transition-colors" title="Members" onClick={() => setMembersOpen(true)}><MoreVertical size={17} /></button>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto scroll-slim px-4 py-4 space-y-3 bg-gradient-to-b from-[rgba(6,15,11,0.2)] to-[rgba(11,28,21,0.42)]">
              {loadError && (
                <div className="text-center text-[12px] text-[#e6c66d] bg-[#1a150c] border border-[#4a3f1a] rounded-lg px-3 py-2">{loadError}</div>
              )}
              {messages.length === 0 && (
                <EmptyState title="No messages yet" subtitle="Say hello! 👋" />
              )}
              {messages.map((m) => (
                <MessageBubble
                  key={m.id}
                  msg={m}
                  me={m.senderId === user?.id}
                  showSender={active.type !== 'DIRECT'}
                  onContextMenu={(e, message) => {
                    e.preventDefault();
                    setContextMenu({ x: e.clientX, y: e.clientY, message });
                  }}
                />
              ))}
              {typing.length > 0 && (
                <div className="flex items-center gap-2 text-[12px] text-[#8ba399] px-1">
                  <span className="flex gap-1">
                    <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#8ba399]" />
                    <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#8ba399]" />
                    <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#8ba399]" />
                  </span>
                  {typing.map((t) => t.fullName).join(', ')} is typing…
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer */}
            <div className="border-t border-[#1e352b] p-3 bg-[#0a1310]">
              <div className="flex items-end gap-2">
                <button className="p-2 rounded-lg hover:bg-[#12251d] text-[#8ba399] hover:text-white transition-colors" title="Attach file" onClick={() => fileInputRef.current?.click()}>
                  <Paperclip size={19} />
                </button>
                <input ref={fileInputRef} type="file" className="hidden" onChange={handleFileSelect} />
                <div className="flex-1 relative">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    onKeyUp={handleTyping}
                    placeholder={`Message ${active.name ?? '...'}`}
                    className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-4 py-3 text-[14px] outline-none focus:border-[#2c5b47] transition-colors resize-none"
                  />
                  {showEmoji && (
                    <div className="absolute bottom-full mb-2 left-0 bg-[#0c1813] border border-[#1e352b] rounded-xl p-2 flex gap-1 shadow-2xl fade-in">
                      {EMOJIS.map((e) => (
                        <button key={e} className="p-1.5 hover:bg-[#12251d] rounded-lg text-lg transition-colors" onClick={() => { setDraft((d) => d + e); setShowEmoji(false); }}>{e}</button>
                      ))}
                    </div>
                  )}
                </div>
                <button className="p-2 rounded-lg hover:bg-[#12251d] text-[#8ba399} hover:text-white transition-colors" title="Emoji" onClick={() => setShowEmoji(!showEmoji)}><Smile size={19} /></button>
                <button onClick={handleSend} disabled={!draft.trim() || sending} className="bg-[#4de5a0] text-[#04120c] p-2.5 rounded-xl hover:bg-[#68efb1] transition-colors disabled:opacity-40 flex items-center justify-center">
                  {sending ? <Spinner size={16} /> : <Send size={17} />}
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Context menu */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          message={contextMenu.message}
          me={contextMenu.message.senderId === user?.id}
          onClose={() => setContextMenu(null)}
          onReply={() => { setDraft(`@${contextMenu.message.sender?.fullName ?? 'user'} `); setContextMenu(null); }}
          onEdit={() => { setDraft(contextMenu.message.content ?? ''); setContextMenu(null); }}
          onDelete={async () => {
            try { await apiDelete('/api/messages/' + contextMenu.message.id); removeMessage(contextMenu.message.id, contextMenu.message.conversationId); } catch {}
            setContextMenu(null);
          }}
          onCopy={() => { navigator.clipboard.writeText(contextMenu.message.content ?? ''); setContextMenu(null); }}
          onForward={async () => {
            await apiPost('/api/messages/' + contextMenu.message.id + '/forward', { conversationId: activeConversationId });
            setContextMenu(null);
          }}
          onReact={(emoji) => { apiPost('/api/messages/' + contextMenu.message.id + '/reactions', { emoji }).catch(() => {}); setContextMenu(null); }}
        />
      )}

      {/* New group modal */}
      <Modal open={newGroupOpen} onClose={() => setNewGroupOpen(false)} title="Create group">
        <NewGroupForm
          users={users}
          onClose={() => setNewGroupOpen(false)}
          onCreate={() => loadConversations()}
        />
      </Modal>

      {/* Members modal */}
      <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title={active?.name ?? 'Details'} wide>
        {active && (
          <div className="space-y-3">
            <p className="text-[13px] text-[#8ba399]">{active.description ?? 'No description'}</p>
            <p className="text-[12px] font-bold uppercase tracking-widest text-[#6f887d]">Members ({active.members?.length ?? 0})</p>
            <div className="space-y-2">
              {active.members?.map((m) => (
                <div key={m.userId} className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#12251d]">
                  <Avatar name={m.fullName} src={m.profilePicture} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold">{m.fullName} {m.userId === user?.id && '(you)'}</p>
                    <p className="text-[11px] text-[#8ba399]">{m.jobTitle ?? m.role}</p>
                  </div>
                  <Badge color={m.memberRole === 'OWNER' ? 'gold' : m.memberRole === 'ADMIN' ? 'blue' : 'muted'}>{m.memberRole}</Badge>
                </div>
              ))}
            </div>
            {active.type !== 'DIRECT' && (
              <div className="pt-2 border-t border-[#1e352b]">
                <button onClick={() => apiPost(`/api/groups/${active.id}/leave`).then(() => { setMembersOpen(false); loadConversations(); navigate('/chat'); })} className="text-[#ff707c] text-[13px] hover:underline">
                  Leave group
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function addReactionLocal(payload: { messageId: string; userId: string; conversationId: string; emoji: string; removed: boolean }) {
  useChatStore.getState().addReaction(payload);
}

function extractMentions(text: string, users: User[]): string[] {
  const mentions = text.match(/@(\w+)/g) ?? [];
  const ids: string[] = [];
  for (const m of mentions) {
    const name = m.slice(1).toLowerCase();
    const match = users.find((u) => u.fullName.toLowerCase().split(' ').some((part) => part.startsWith(name)));
    if (match && !ids.includes(match.id)) ids.push(match.id);
  }
  return ids;
}

async function startCall(conv: Conversation) {
  const me = useAuthStore.getState().user;
  const other = conv.members?.find((m) => m.userId !== me?.id);
  const name = other?.fullName ?? 'Colleague';
  try {
    const data = await apiPost<{ id: string }>('/api/meetings', {
      title: `Call with ${name}`,
      date: new Date().toISOString().slice(0, 10),
      startTime: new Date().toISOString(),
      endTime: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      participantIds: other ? [other.userId] : [],
    });
    window.location.href = `/meetings/${data.id}/join`;
  } catch {
    window.location.href = '/meetings';
  }
}

function startMeet(conv: Conversation) {
  startCall(conv);
}

function MessageBubble({ msg, me, showSender, onContextMenu }: { msg: Message; me: boolean; showSender: boolean; onContextMenu: (e: React.MouseEvent, msg: Message) => void }) {

  function renderContent() {
    if (msg.deletedAt) return <span className="italic text-[#8ba399]">This message was deleted</span>;
    if (msg.type === 'IMAGE' && msg.mediaUrl) {
      return (
        <a href={mediaUrl(msg.mediaUrl)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          <img src={mediaUrl(msg.mediaUrl)} alt={msg.content ?? 'image'} className="max-w-[260px] max-h-64 rounded-xl border border-[#2b5544] cursor-pointer" />
        </a>
      );
    }
    if (msg.type === 'AUDIO' && msg.mediaUrl) {
      return (
        <div className="space-y-2">
          <audio controls src={mediaUrl(msg.mediaUrl)} className="max-w-[220px]" />
          {msg.content && <p className="text-[13px]">{msg.content}</p>}
        </div>
      );
    }
    if (msg.type === 'VIDEO' && msg.mediaUrl) {
      return (
        <div className="space-y-2">
          <video controls src={mediaUrl(msg.mediaUrl)} className="max-w-[320px] max-h-64 rounded-xl" />
          {msg.content && <p className="text-[13px]">{msg.content}</p>}
        </div>
      );
    }
    if ((msg.type === 'FILE' || msg.type === 'IMAGE') && msg.fileName && msg.mediaUrl) {
      return (
        <div className="space-y-1">
          <a href={mediaUrl(msg.mediaUrl)} download className="flex items-center gap-2.5 p-2.5 rounded-lg border border-[#2b5544] bg-[#0d1a15] hover:bg-[#12251d] transition-colors">
            <div className="w-8 h-8 rounded-lg bg-[#0a130f] text-[#4de5a0] grid place-items-center text-[10px] font-black uppercase flex-none">📎</div>
            <div className="min-w-0">
              <p className="text-[12px] font-semibold truncate">{msg.fileName}</p>
              <p className="text-[10px] text-[#8ba399]">{msg.fileSize ? formatBytes(msg.fileSize) : ''}</p>
            </div>
          </a>
          {msg.content && <p className="text-[13px]">{msg.content}</p>}
        </div>
      );
    }
    return <p className="text-[13.5px] whitespace-pre-wrap break-words">{msg.content}</p>;
  }

  return (
    <div className={cn('flex fade-in', me ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[78%]', showSender && !me && 'ml-10')}>
        {showSender && !me && (
          <p className="text-[11px] text-[#4de5a0] font-semibold mb-1 px-1">{msg.sender?.fullName}</p>
        )}
        <div
          onContextMenu={(e) => onContextMenu(e, msg)}
          className={cn(
            'relative px-3.5 py-2.5 rounded-2xl border text-[#effaf4] group hover:border-[#3b604f] transition-colors cursor-pointer',
            me ? 'bg-[#17432f] border-[#27694f] rounded-br-md' : 'bg-[#11211b] border-[#1e352b] rounded-bl-md'
          )}
        >
          {msg.replyTo && (
            <div className="mb-1.5 px-2 py-1.5 rounded-lg bg-black/20 border-l-2 border-[#4de5a0] text-[11px] text-[#8ba399]">
              <span className="font-semibold text-[#9fc3ff]">{msg.replyTo.sender?.fullName}: </span>
              {msg.replyTo.content ?? 'Attachment'}
            </div>
          )}
          {renderContent()}
          <div className={cn('flex items-center gap-1 mt-1 text-[10px] text-[#6f887d]', me && 'justify-end')}>
            <span>{formatTime(msg.createdAt)}</span>
            {me && (msg.reads && msg.reads.length > 0 ? <CheckCheck size={12} className="text-[#4de5a0]" /> : <Check size={12} />)}
          </div>
          {msg.reactions && msg.reactions.length > 0 && (
            <div className={cn('flex flex-wrap gap-1 mt-1.5', me && 'justify-end')}>
              {Array.from(new Map(msg.reactions.map((r) => [r.emoji, r])).values()).map((r) => (
                <span key={r.emoji} className="px-2 py-0.5 rounded-full bg-[#12251d] border border-[#1e352b] text-[11px]">
                  {r.emoji} {msg.reactions!.filter((x) => x.emoji === r.emoji).length > 1 ? msg.reactions!.filter((x) => x.emoji === r.emoji).length : ''}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ContextMenu({ x, y, message, me, onClose, onReply, onEdit, onDelete, onCopy, onForward, onReact }: {
  x: number; y: number; message: Message; me: boolean; onClose: () => void;
  onReply: () => void; onEdit: () => void; onDelete: () => void; onCopy: () => void; onForward: () => void; onReact: (emoji: string) => void;
}) {
  const [showEmoji, setShowEmoji] = useState(false);
  const menuWidth = 180;
  const xAdj = x + menuWidth > window.innerWidth ? x - menuWidth : x;
  const yAdj = y + 220 > window.innerHeight ? window.innerHeight - 220 : y;

  return (
    <div className="fixed z-[70]" style={{ left: xAdj, top: yAdj }}>
      <div className="absolute inset-0 z-0" onClick={onClose} />
      <div className="relative z-10 w-[180px] bg-[#0c1813] border border-[#1e352b] rounded-xl shadow-2xl overflow-hidden fade-in">
        <button onClick={() => { onReply(); onClose(); }} className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] hover:bg-[#12251d] text-left">
          <Reply size={14} /> Reply
        </button>
        <div className="relative">
          <button onClick={() => setShowEmoji(!showEmoji)} className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] hover:bg-[#12251d] text-left">
            <Smile size={14} /> React
          </button>
          {showEmoji && (
            <div className="absolute left-full top-0 ml-1 bg-[#0c1813] border border-[#1e352b] rounded-xl p-2 flex gap-1 shadow-2xl z-10">
              {EMOJIS.map((e) => (
                <button key={e} className="p-1 hover:bg-[#12251d] rounded-lg text-lg transition-colors" onClick={() => onReact(e)}>{e}</button>
              ))}
            </div>
          )}
        </div>
        <button onClick={onCopy} className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] hover:bg-[#12251d] text-left">
          <Copy size={14} /> Copy
        </button>
        {me && message.type === 'TEXT' && (
          <button onClick={onEdit} className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] hover:bg-[#12251d] text-left">
            <Pencil size={14} /> Edit
          </button>
        )}
        {me && (
          <button onClick={onDelete} className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] text-[#ff707c] hover:bg-[#2a1216] text-left">
            <Trash2 size={14} /> Delete
          </button>
        )}
        <button onClick={onForward} className="flex items-center gap-2.5 w-full px-3.5 py-2.5 text-[13px] hover:bg-[#12251d] text-left">
          <Forward size={14} /> Forward
        </button>
      </div>
    </div>
  );
}

function NewGroupForm({ users, onClose, onCreate }: { users: User[]; onClose: () => void; onCreate: () => void }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    if (!name.trim()) { setError('Group name is required'); return; }
    setSaving(true);
    try {
      await apiPost('/api/groups', { name, description, memberIds: selected });
      onCreate();
      onClose();
    } catch (e) {
      setError('Failed to create group');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Group name</label>
        <input value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" placeholder="e.g. Project Alpha" />
      </div>
      <div>
        <label className="block text-[13px] font-semibold mb-1.5 text-[#8ba399]">Description (optional)</label>
        <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full bg-[#09150f] border border-[#1e352b] rounded-xl px-3.5 py-2.5 text-[14px] outline-none focus:border-[#4de5a0]/60" placeholder="What is this group about?" />
      </div>
      <div>
        <p className="text-[13px] font-semibold mb-1.5 text-[#8ba399]">Add members ({selected.length} selected)</p>
        <div className="max-h-48 overflow-y-auto scroll-slim space-y-1">
          {users.map((u) => (
            <label key={u.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-[#12251d] cursor-pointer">
              <input type="checkbox" checked={selected.includes(u.id)} onChange={(e) => setSelected((s) => e.target.checked ? [...s, u.id] : s.filter((x) => x !== u.id))} className="accent-[#4de5a0]" />
              <Avatar name={u.fullName} src={u.profilePicture} size={30} />
              <div className="min-w-0">
                <p className="text-[13px] font-medium truncate">{u.fullName}</p>
                <p className="text-[11px] text-[#8ba399]">{u.jobTitle ?? u.email}</p>
              </div>
            </label>
          ))}
        </div>
      </div>
      {error && <p className="text-[#ff707c] text-[13px]">{error}</p>}
      <button onClick={submit} disabled={saving} className="w-full bg-[#4de5a0] text-[#04120c] font-bold rounded-xl py-2.5 text-[14px] hover:bg-[#68efb1] transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
        {saving && <Spinner size={15} />} Create group
      </button>
    </div>
  );
}