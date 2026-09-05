import { io, Socket } from 'socket.io-client';
import { useAuthStore } from '../stores/auth';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3001';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (socket) return socket;
  socket = io(API_URL, {
    autoConnect: false,
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });
  return socket;
}

export function connectSocket() {
  const token = localStorage.getItem('kinite_access');
  if (!token) return;
  const s = getSocket();
  s.auth = { token };
  s.connect();
  s.on('disconnect', () => {
    setTimeout(() => {
      const t = localStorage.getItem('kinite_access');
      if (t) {
        s.auth = { token: t };
        s.connect();
      }
    }, 2000);
  });
  return s;
}

export function disconnectSocket() {
  socket?.disconnect();
}

export function emitTyping(targetUserId: string, conversationId: string, isTyping: boolean) {
  const s = getSocket();
  if (!s.connected) return;
  s.emit(isTyping ? 'typing:start' : 'typing:stop', { targetUserId, conversationId });
}

export function emitMessageRead(conversationId: string) {
  const s = getSocket();
  if (!s.connected) return;
  s.emit('message:read', { conversationId });
}

export function joinConversationRoom(conversationId: string) {
  const s = getSocket();
  if (s.connected) s.emit('conversation:join', { conversationId });
}

export { useAuthStore };