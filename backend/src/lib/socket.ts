import { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { env } from '../config/env';
import { verifyAccessToken } from '../utils/jwt';
import { registerSocketHandlers } from '../sockets';

let io: Server | null = null;

export function initSocket(server: HttpServer): Server {
  io = new Server(server, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
  });

  registerSocketHandlers(io);

  io.engine.on('connection_error', (err) => {
    console.error('socket connection error:', err.message);
  });

  return io;
}

export function getIO(): Server {
  if (!io) {
    // Socket.IO not initialized (e.g. in tests) — return a null-safe stub so
    // controllers can keep emitting without crashing.
    const noop = () => ({ to: () => ({ emit: () => {}, except: () => ({ emit: () => {} }) }), emit: () => {} });
    return new Proxy({} as Server, { get: () => noop });
  }
  return io;
}

export function authenticateSocket(token: string): { userId: string; role: string } | null {
  try {
    const payload = verifyAccessToken(token);
    return { userId: payload.sub, role: payload.role };
  } catch {
    return null;
  }
}