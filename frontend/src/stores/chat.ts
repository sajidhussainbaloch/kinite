import { create } from 'zustand';
import type { Conversation, Message } from '../lib/types';

interface ChatState {
  conversations: Conversation[];
  activeConversationId: string | null;
  messagesByConversation: Record<string, Message[]>;
  typingUsers: Record<string, { userId: string; fullName: string }[]>;
  onlineUsers: Record<string, boolean>;
  connectionStatus: 'connected' | 'connecting' | 'disconnected' | 'reconnecting';
  setConversations: (c: Conversation[]) => void;
  setActiveConversation: (id: string | null) => void;
  setMessages: (convId: string, msgs: Message[]) => void;
  appendMessage: (msg: Message) => void;
  updateMessage: (msg: Message) => void;
  removeMessage: (id: string, conversationId: string) => void;
  addReaction: (payload: { messageId: string; userId: string; emoji: string; removed: boolean; conversationId: string }) => void;
  setTyping: (payload: { userId: string; conversationId: string; fullName: string }, isTyping: boolean) => void;
  setOnline: (userId: string, online: boolean) => void;
  setConnectionStatus: (s: ChatState['connectionStatus']) => void;
  addConversation: (c: Conversation) => void;
  updateConversation: (c: Partial<Conversation> & { id: string }) => void;
}

export const useChatStore = create<ChatState>((set) => ({
  conversations: [],
  activeConversationId: null,
  messagesByConversation: {},
  typingUsers: {},
  onlineUsers: {},
  connectionStatus: 'connecting',

  setConversations: (conversations) => set({ conversations }),

  setActiveConversation: (activeConversationId) => set({ activeConversationId }),

  setMessages: (convId, msgs) =>
    set((s) => ({
      messagesByConversation: { ...s.messagesByConversation, [convId]: msgs },
    })),

  appendMessage: (msg) =>
    set((s) => {
      const existing = s.messagesByConversation[msg.conversationId] ?? [];
      if (existing.some((m) => m.id === msg.id)) return s;
      const list = [...existing, msg].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return {
        messagesByConversation: { ...s.messagesByConversation, [msg.conversationId]: list },
        conversations: s.conversations
          .map((c) =>
            c.id === msg.conversationId
              ? { ...c, lastMessage: { id: msg.id, content: msg.content, type: msg.type, fileName: msg.fileName, createdAt: msg.createdAt, senderId: msg.senderId, senderName: msg.sender?.fullName ?? '' }, updatedAt: msg.createdAt, unreadCount: c.unreadCount + 1 }
              : c
          )
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
      };
    }),

  updateMessage: (msg) =>
    set((s) => {
      const list = s.messagesByConversation[msg.conversationId] ?? [];
      return {
        messagesByConversation: {
          ...s.messagesByConversation,
          [msg.conversationId]: list.map((m) => (m.id === msg.id ? { ...m, ...msg } : m)),
        },
      };
    }),

  removeMessage: (id, conversationId) =>
    set((s) => ({
      messagesByConversation: {
        ...s.messagesByConversation,
        [conversationId]: (s.messagesByConversation[conversationId] ?? []).filter((m) => m.id !== id),
      },
    })),

  addReaction: (payload) =>
    set((s) => {
      const list = s.messagesByConversation[payload.conversationId] ?? [];
      return {
        messagesByConversation: {
          ...s.messagesByConversation,
          [payload.conversationId]: list.map((m) => {
            if (m.id !== payload.messageId) return m;
            const reactions = [...(m.reactions ?? [])];
            const idx = reactions.findIndex((r) => r.userId === payload.userId && r.emoji === payload.emoji);
            if (payload.removed) {
              if (idx >= 0) reactions.splice(idx, 1);
            } else if (idx < 0) {
              reactions.push({ id: `${Date.now()}`, userId: payload.userId, emoji: payload.emoji, user: { id: payload.userId, fullName: '' } });
            }
            return { ...m, reactions };
          }),
        },
      };
    }),

  setTyping: (payload, isTyping) =>
    set((s) => {
      const current = s.typingUsers[payload.conversationId] ?? [];
      const filtered = current.filter((u) => u.userId !== payload.userId);
      return {
        typingUsers: {
          ...s.typingUsers,
          [payload.conversationId]: isTyping ? [...filtered, payload] : filtered,
        },
      };
    }),

  setOnline: (userId, online) =>
    set((s) => ({ onlineUsers: { ...s.onlineUsers, [userId]: online } })),

  setConnectionStatus: (connectionStatus) => set({ connectionStatus }),

  addConversation: (c) =>
    set((s) => ({
      conversations: [c, ...s.conversations.filter((x) => x.id !== c.id)],
    })),

  updateConversation: (c) =>
    set((s) => ({
      conversations: s.conversations.map((x) => (x.id === c.id ? { ...x, ...c } : x)),
    })),
}));