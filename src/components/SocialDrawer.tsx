import { FormEvent, useState } from 'react';
import { Mic, MicOff, Send, Users, Volume2, X } from 'lucide-react';
import { ChatMessage, PlayerNetState } from '../types';

interface SocialDrawerProps {
  connected: boolean;
  roomId: string;
  peers: PlayerNetState[];
  localName: string;
  localDept: string;
  messages: ChatMessage[];
  micEnabled: boolean;
  micError: string | null;
  localSpeaking: boolean;
  spatialAudio: boolean;
  onToggleMic: () => void;
  onToggleSpatial: () => void;
  onJoinRoom: (room: string) => void;
  onSendMessage: (text: string) => void;
  onClose: () => void;
}

export function SocialDrawer({
  connected,
  roomId,
  peers,
  localName,
  localDept,
  messages,
  micEnabled,
  micError,
  localSpeaking,
  spatialAudio,
  onToggleMic,
  onToggleSpatial,
  onJoinRoom,
  onSendMessage,
  onClose,
}: SocialDrawerProps) {
  const [draft, setDraft] = useState('');
  const [roomDraft, setRoomDraft] = useState(roomId);

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage(draft);
    setDraft('');
  };

  const handleRoomSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!roomDraft.trim()) return;
    onJoinRoom(roomDraft.trim());
  };

  return (
    <div className="fixed inset-y-4 left-4 z-40 flex w-[min(340px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl hud-surface-strong shadow-2xl animate-modal-in">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3.5">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f5f2ea]">Multiplayer & Voice</h2>
          <p className="text-xs text-[#9eacb2]">
            {connected ? `Connected · Room ${roomId}` : 'Reconnecting…'}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close social drawer"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-[#c8d0d4] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Room Switcher */}
      <form onSubmit={handleRoomSubmit} className="flex gap-2 border-b border-white/10 px-4 py-3">
        <input
          type="text"
          value={roomDraft}
          onChange={(e) => setRoomDraft(e.target.value)}
          placeholder="Room code (e.g. kuet-main)"
          className="flex-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#e2a33d]"
        />
        <button
          type="submit"
          className="rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
        >
          Join
        </button>
      </form>

      {/* Voice Controls */}
      <div className="border-b border-white/10 px-4 py-3 space-y-2">
        <div className="flex gap-2">
          <button
            onClick={onToggleMic}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold transition-colors ${
              micEnabled
                ? 'border-[#38d996] bg-[#163d30] text-[#b8ffe1]'
                : 'border-white/15 bg-white/5 text-[#d4dcdf] hover:bg-white/10'
            }`}
          >
            {micEnabled ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            {micEnabled ? (localSpeaking ? 'Speaking' : 'Mic On') : 'Enable Mic'}
          </button>
          <button
            onClick={onToggleSpatial}
            className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
              spatialAudio
                ? 'border-[#e2a33d]/60 bg-[#e2a33d]/15 text-[#ffe3a6]'
                : 'border-white/15 bg-white/5 text-[#c0cbd0]'
            }`}
            title="Toggle Proximity vs Campus-wide Voice"
          >
            <Volume2 className="h-3.5 w-3.5" />
            {spatialAudio ? 'Proximity' : 'Global'}
          </button>
        </div>
        {micError && (
          <div className="text-[11px] text-[#f0b29b]">{micError}</div>
        )}
      </div>

      {/* Active Students */}
      <div className="border-b border-white/10 px-4 py-2.5">
        <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#9eacb2]">
          <Users className="h-3.5 w-3.5" />
          <span>Students in Room ({peers.length + 1})</span>
        </div>
        <div className="hud-scroll max-h-24 space-y-1 overflow-y-auto text-xs">
          <div className="flex items-center justify-between text-[#f2eee4]">
            <span>{localName} ({localDept}) · You</span>
            <span className="text-[11px] text-[#38d996]">{localSpeaking ? 'Talking' : micEnabled ? 'Mic live' : 'Muted'}</span>
          </div>
          {peers.map((p) => (
            <div key={p.id} className="flex items-center justify-between text-[#c8d4d8]">
              <span>{p.avatar.name} ({p.avatar.department})</span>
              <span className={`text-[11px] ${p.isSpeaking ? 'text-[#38d996]' : 'text-[#889aa0]'}`}>
                {p.isSpeaking ? 'Talking' : `${p.completedQuests}/6`}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Chat Stream */}
      <div className="hud-scroll flex-1 space-y-2 overflow-y-auto px-4 py-3 text-xs">
        {messages.length === 0 ? (
          <div className="py-6 text-center text-[#889aa0]">No messages yet. Say hello to campus!</div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className={m.isSystem ? 'text-[#e2a33d]/90 italic' : 'text-[#e8ecef]'}>
              {!m.isSystem && (
                <span className="mr-1.5 font-semibold text-[#6cd4a8]">
                  {m.senderName} ({m.senderDept}):
                </span>
              )}
              <span>{m.text}</span>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleChatSubmit} className="flex gap-2 border-t border-white/10 p-3">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Send campus message…"
          className="flex-1 rounded-lg border border-white/15 bg-black/35 px-3 py-2 text-xs text-white outline-none focus:border-[#e2a33d]"
        />
        <button
          type="submit"
          aria-label="Send message"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#e2a33d] text-[#11181c] hover:opacity-90"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
