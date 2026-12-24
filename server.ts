import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';

interface PlayerState {
  id: string;
  roomId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  isGrounded: boolean;
  isSprinting: boolean;
  isSpeaking: boolean;
  voiceMuted: boolean;
  avatar: Record<string, unknown>;
  completedQuests: number;
  gearsCollected: number;
}

interface ChatEntry {
  id: string;
  senderId: string;
  senderName: string;
  senderDept: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

interface RoomData {
  players: Map<string, { ws: WebSocket; state: PlayerState }>;
  chatHistory: ChatEntry[];
}

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const summary: Array<{ roomId: string; count: number }> = [];
    for (const [roomId, data] of rooms.entries()) {
      summary.push({ roomId, count: data.players.size });
    }
    res.json({ rooms: summary });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  const rooms = new Map<string, RoomData>();

  const getOrCreateRoom = (roomId: string): RoomData => {
    const clean = (roomId || 'kuet-main').toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 28) || 'kuet-main';
    let room = rooms.get(clean);
    if (!room) {
      room = { players: new Map(), chatHistory: [] };
      rooms.set(clean, room);
    }
    return room;
  };

  const broadcastToRoom = (room: RoomData, payload: unknown, excludeId?: string) => {
    const encoded = JSON.stringify(payload);
    for (const [pid, client] of room.players.entries()) {
      if (pid === excludeId) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(encoded);
      }
    }
  };

  const sendJson = (ws: WebSocket, payload: unknown) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const pushSystemChat = (room: RoomData, text: string) => {
    const entry: ChatEntry = {
      id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: 'system',
      senderName: 'Campus',
      senderDept: 'KUET',
      text,
      timestamp: Date.now(),
      isSystem: true,
    };
    room.chatHistory.push(entry);
    if (room.chatHistory.length > 40) room.chatHistory.shift();
    broadcastToRoom(room, { type: 'chat:new', message: entry });
  };

  wss.on('connection', (ws) => {
    let activePlayerId: string | null = null;
    let activeRoomId: string | null = null;

    const cleanup = () => {
      if (!activePlayerId || !activeRoomId) return;
      const room = rooms.get(activeRoomId);
      if (room) {
        const existing = room.players.get(activePlayerId);
        const name = (existing?.state.avatar?.name as string) || 'Student';
        room.players.delete(activePlayerId);
        broadcastToRoom(room, { type: 'player:left', playerId: activePlayerId });
        if (existing) {
          pushSystemChat(room, `${name} left the campus.`);
        }
        if (room.players.size === 0 && activeRoomId !== 'kuet-main') {
          rooms.delete(activeRoomId);
        }
      }
      activePlayerId = null;
      activeRoomId = null;
    };

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'join') {
        cleanup();
        const rawRoom = String(msg.roomId || 'kuet-main');
        const roomId = rawRoom.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 28) || 'kuet-main';
        const playerId = String(msg.playerId || `p-${Math.random().toString(36).slice(2, 10)}`).slice(0, 32);
        const stateIn = (msg.state || {}) as Partial<PlayerState>;
        const avatarIn = (stateIn.avatar || {}) as Record<string, unknown>;

        const room = getOrCreateRoom(roomId);
        const safeState: PlayerState = {
          id: playerId,
          roomId,
          x: Number(stateIn.x) || 6,
          y: Number(stateIn.y) || 0,
          z: Number(stateIn.z) || 38,
          yaw: Number(stateIn.yaw) || 0,
          speed: 0,
          isGrounded: true,
          isSprinting: false,
          isSpeaking: false,
          voiceMuted: Boolean(stateIn.voiceMuted ?? true),
          avatar: {
            ...avatarIn,
            name: String(avatarIn.name || 'Student').slice(0, 18),
            department: String(avatarIn.department || 'CSE').slice(0, 6),
          },
          completedQuests: Number(stateIn.completedQuests) || 0,
          gearsCollected: Number(stateIn.gearsCollected) || 0,
        };

        activePlayerId = playerId;
        activeRoomId = roomId;
        room.players.set(playerId, { ws, state: safeState });

        const playersList = Array.from(room.players.values()).map((c) => c.state);
        sendJson(ws, {
          type: 'init',
          playerId,
          roomId,
          players: playersList,
          chatHistory: room.chatHistory,
        });

        broadcastToRoom(room, { type: 'player:joined', player: safeState }, playerId);
        pushSystemChat(room, `${safeState.avatar.name} (${safeState.avatar.department}) joined the campus.`);
        return;
      }

      if (!activePlayerId || !activeRoomId) return;
      const room = rooms.get(activeRoomId);
      if (!room) return;
      const client = room.players.get(activePlayerId);
      if (!client) return;

      if (type === 'move') {
        const s = client.state;
        if (typeof msg.x === 'number' && Number.isFinite(msg.x)) s.x = Math.max(-180, Math.min(180, msg.x));
        if (typeof msg.y === 'number' && Number.isFinite(msg.y)) s.y = Math.max(-2, Math.min(40, msg.y));
        if (typeof msg.z === 'number' && Number.isFinite(msg.z)) s.z = Math.max(-160, Math.min(160, msg.z));
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) s.yaw = msg.yaw;
        if (typeof msg.speed === 'number' && Number.isFinite(msg.speed)) s.speed = msg.speed;
        if (typeof msg.isGrounded === 'boolean') s.isGrounded = msg.isGrounded;
        if (typeof msg.isSprinting === 'boolean') s.isSprinting = msg.isSprinting;
        if (typeof msg.isSpeaking === 'boolean') s.isSpeaking = msg.isSpeaking;
        if (typeof msg.voiceMuted === 'boolean') s.voiceMuted = msg.voiceMuted;

        broadcastToRoom(
          room,
          {
            type: 'player:moved',
            playerId: activePlayerId,
            x: s.x,
            y: s.y,
            z: s.z,
            yaw: s.yaw,
            speed: s.speed,
            isGrounded: s.isGrounded,
            isSprinting: s.isSprinting,
            isSpeaking: s.isSpeaking,
            voiceMuted: s.voiceMuted,
          },
          activePlayerId
        );
        return;
      }

      if (type === 'avatar:update' && msg.avatar && typeof msg.avatar === 'object') {
        const av = msg.avatar as Record<string, unknown>;
        client.state.avatar = {
          ...av,
          name: String(av.name || 'Student').slice(0, 18),
          department: String(av.department || 'CSE').slice(0, 6),
        };
        broadcastToRoom(
          room,
          {
            type: 'player:avatar',
            playerId: activePlayerId,
            avatar: client.state.avatar,
          },
          activePlayerId
        );
        return;
      }

      if (type === 'voice:status') {
        client.state.isSpeaking = Boolean(msg.isSpeaking);
        client.state.voiceMuted = Boolean(msg.voiceMuted);
        broadcastToRoom(
          room,
          {
            type: 'player:voice',
            playerId: activePlayerId,
            isSpeaking: client.state.isSpeaking,
            voiceMuted: client.state.voiceMuted,
          },
          activePlayerId
        );
        return;
      }

      if (type === 'chat:send') {
        const text = String(msg.text || '').trim().slice(0, 260);
        if (!text) return;
        const entry: ChatEntry = {
          id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: activePlayerId,
          senderName: String(client.state.avatar.name || 'Student'),
          senderDept: String(client.state.avatar.department || 'CSE'),
          text,
          timestamp: Date.now(),
        };
        room.chatHistory.push(entry);
        if (room.chatHistory.length > 40) room.chatHistory.shift();
        broadcastToRoom(room, { type: 'chat:new', message: entry });
        return;
      }

      if (type === 'quest:completed') {
        const questTitle = String(msg.questTitle || 'a campus quest').slice(0, 60);
        client.state.completedQuests = Number(msg.completedQuests) || client.state.completedQuests;
        client.state.gearsCollected = Number(msg.gearsCollected) || client.state.gearsCollected;
        pushSystemChat(
          room,
          `${client.state.avatar.name} (${client.state.avatar.department}) completed "${questTitle}"!`
        );
        broadcastToRoom(
          room,
          {
            type: 'player:progress',
            playerId: activePlayerId,
            completedQuests: client.state.completedQuests,
            gearsCollected: client.state.gearsCollected,
          },
          activePlayerId
        );
        return;
      }

      // Direct WebRTC Voice Signaling Relay
      if (type === 'rtc:offer' || type === 'rtc:answer' || type === 'rtc:ice') {
        const targetId = String(msg.targetId || '');
        const target = room.players.get(targetId);
        if (target) {
          sendJson(target.ws, {
            type,
            fromId: activePlayerId,
            payload: msg.payload,
          });
        }
        return;
      }
    });

    ws.on('close', cleanup);
    ws.on('error', cleanup);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`KUET Campus Odyssey server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
