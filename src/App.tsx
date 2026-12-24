/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  Bus,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Navigation,
  Pause,
  Play,
  Sun,
  Sunrise,
  Sunset,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AvatarCustomizer } from './components/AvatarCustomizer';
import { CampusMapModal, MiniCampusRadar } from './components/CampusMapModal';
import {
  BusCommand,
  CampusViewport,
  SeatedBusState,
  TeleportRequest,
} from './components/CampusViewport';
import { PuzzleModal } from './components/PuzzleModal';
import { SocialDrawer } from './components/SocialDrawer';
import { COLLECTIBLE_GEARS } from './data/kuetMap';
import { CAMPUS_QUESTS } from './data/quests';
import { campusAudio } from './engine/audio';
import { CampusMultiplayerClient } from './services/multiplayer';
import {
  ActivePrompt,
  AVATAR_STORAGE_KEY,
  AvatarConfig,
  CameraMode,
  ChatMessage,
  DEFAULT_AVATAR,
  PlayerNetState,
  PROGRESS_STORAGE_KEY,
  QuestDef,
  TimeOfDay,
} from './types';

type ActivePanel = 'none' | 'avatar' | 'social' | 'map' | 'quests';

interface SavedProgress {
  completedQuestIds: string[];
  relayDoneIds: string[];
  collectedGearIds: string[];
  xp: number;
}

function loadSavedAvatar(): AvatarConfig {
  try {
    const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
    if (!raw) return DEFAULT_AVATAR;
    return { ...DEFAULT_AVATAR, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_AVATAR;
  }
}

function loadSavedProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return { completedQuestIds: [], relayDoneIds: [], collectedGearIds: [], xp: 0 };
    const p = JSON.parse(raw);
    return {
      completedQuestIds: Array.isArray(p.completedQuestIds) ? p.completedQuestIds : [],
      relayDoneIds: Array.isArray(p.relayDoneIds) ? p.relayDoneIds : [],
      collectedGearIds: Array.isArray(p.collectedGearIds) ? p.collectedGearIds : [],
      xp: Number(p.xp) || 0,
    };
  } catch {
    return { completedQuestIds: [], relayDoneIds: [], collectedGearIds: [], xp: 0 };
  }
}

const TIME_ORDER: TimeOfDay[] = ['morning', 'day', 'sunset', 'night'];
const CAMERA_ORDER: CameraMode[] = ['follow', 'shoulder', 'aerial'];

export default function App() {
  const [mode, setMode] = useState<'title' | 'playing'>('title');
  const [paused, setPaused] = useState(false);
  const [dockOpen, setDockOpen] = useState(true);
  const [activePanel, setActivePanel] = useState<ActivePanel>('none');
  const [activePuzzle, setActivePuzzle] = useState<QuestDef | null>(null);
  const [showVictory, setShowVictory] = useState(false);

  const [avatar, setAvatar] = useState<AvatarConfig>(loadSavedAvatar);
  const [progress, setProgress] = useState<SavedProgress>(loadSavedProgress);
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [cameraMode, setCameraMode] = useState<CameraMode>('follow');
  const [soundMuted, setSoundMuted] = useState(false);

  const [playerHud, setPlayerHud] = useState({
    x: -14.8,
    z: 37.8,
    yaw: Math.PI,
    placeName: 'Durbar Bangla',
    lat: 22.89875,
    lon: 89.50232,
  });
  const [activePrompt, setActivePrompt] = useState<ActivePrompt | null>(null);
  const [teleportReq, setTeleportReq] = useState<TeleportRequest | null>(null);
  const [seatedBus, setSeatedBus] = useState<SeatedBusState | null>(null);
  const [busCommand, setBusCommand] = useState<BusCommand | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  // Multiplayer & Voice state
  const [connected, setConnected] = useState(false);
  const [roomId, setRoomId] = useState('kuet-main');
  const [roomInput, setRoomInput] = useState('kuet-main');
  const [peers, setPeers] = useState<PlayerNetState[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [micEnabled, setMicEnabled] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [localSpeaking, setLocalSpeaking] = useState(false);
  const [spatialAudio, setSpatialAudio] = useState(true);

  const mpRef = useRef<CampusMultiplayerClient | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastText(null), 3200);
  }, []);

  // Save avatar & progress locally
  useEffect(() => {
    try {
      localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(avatar));
    } catch {
      // ignore storage quota errors
    }
    mpRef.current?.updateAvatar(avatar);
  }, [avatar]);

  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore
    }
  }, [progress]);

  // Connect real-time multiplayer client once
  useEffect(() => {
    const client = new CampusMultiplayerClient(avatar, {
      onConnectionChange: (isConn, rid) => {
        setConnected(isConn);
        setRoomId(rid);
      },
      onPeersChange: (list) => setPeers(list),
      onChatHistory: (hist) => setMessages(hist),
      onChatMessage: (msg) => setMessages((prev) => [...prev.slice(-39), msg]),
      onVoiceStateChange: (vs) => {
        setMicEnabled(vs.micEnabled);
        setMicError(vs.micError);
        setLocalSpeaking(vs.isSpeaking);
        setSpatialAudio(vs.spatialAudio);
      },
    });
    mpRef.current = client;
    client.connect('kuet-main');

    return () => {
      client.destroy();
      mpRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT')) return;

      if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        campusAudio.unlock();
        setMode('playing');
        return;
      }

      if (mode !== 'playing') return;

      if (e.code === 'Escape') {
        if (activePuzzle) {
          setActivePuzzle(null);
        } else if (activePanel !== 'none') {
          setActivePanel('none');
        } else if (showVictory) {
          setShowVictory(false);
        } else {
          setPaused((p) => !p);
        }
      } else if (e.code === 'KeyM' && !activePuzzle) {
        setActivePanel((p) => (p === 'map' ? 'none' : 'map'));
      } else if (e.code === 'KeyH' && !activePuzzle) {
        setDockOpen((o) => !o);
      } else if (e.code === 'KeyQ' && !activePuzzle) {
        setActivePanel((p) => (p === 'quests' ? 'none' : 'quests'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, activePuzzle, activePanel, showVictory]);

  const handleMoveUpdate = useCallback(
    (s: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      isGrounded: boolean;
      isSprinting: boolean;
      placeName: string;
      lat: number;
      lon: number;
    }) => {
      setPlayerHud({
        x: s.x,
        z: s.z,
        yaw: s.yaw,
        placeName: s.placeName,
        lat: s.lat,
        lon: s.lon,
      });
      mpRef.current?.sendMove(s.x, s.y, s.z, s.yaw, s.speed, s.isGrounded, s.isSprinting);
    },
    []
  );

  const sendBusCmd = useCallback((cmd: Omit<BusCommand, 'seq'>) => {
    setBusCommand((prev) => ({ ...cmd, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  const handleInteract = useCallback(
    (prompt: ActivePrompt) => {
      if (prompt.kind === 'bus' && prompt.busId) {
        sendBusCmd({ type: 'board', busId: prompt.busId });
        return;
      }
      if (prompt.kind === 'quest' && prompt.questId) {
        const q = CAMPUS_QUESTS.find((x) => x.id === prompt.questId);
        if (q) {
          campusAudio.playClick(540);
          setActivePuzzle(q);
        }
      }
    },
    [sendBusCmd]
  );

  const handleCollectGear = useCallback(
    (gearId: string) => {
      setProgress((prev) => {
        if (prev.collectedGearIds.includes(gearId)) return prev;
        const nextGears = [...prev.collectedGearIds, gearId];
        showToast(`Brass Gear collected (${nextGears.length}/${COLLECTIBLE_GEARS.length}) · +40 XP`);
        return {
          ...prev,
          collectedGearIds: nextGears,
          xp: prev.xp + 40,
        };
      });
    },
    [showToast]
  );

  const handleRelayStamp = useCallback(
    (targetId: string) => {
      setProgress((prev) => {
        if (prev.relayDoneIds.includes(targetId)) return prev;
        const nextRelay = [...prev.relayDoneIds, targetId];
        const relayQuest = CAMPUS_QUESTS.find((q) => q.puzzleType === 'heritage_relay');
        if (!relayQuest || !relayQuest.relayTargets) return { ...prev, relayDoneIds: nextRelay };

        const targetObj = relayQuest.relayTargets.find((t) => t.id === targetId);
        const allDone = relayQuest.relayTargets.every((t) => nextRelay.includes(t.id));

        if (allDone && !prev.completedQuestIds.includes(relayQuest.id)) {
          const nextCompleted = [...prev.completedQuestIds, relayQuest.id];
          showToast(`Campus Heritage Relay Complete! +${relayQuest.xpReward} XP`);
          mpRef.current?.notifyQuestCompleted(relayQuest.title, nextCompleted.length, prev.collectedGearIds.length);
          if (nextCompleted.length === CAMPUS_QUESTS.length) {
            setShowVictory(true);
          }
          return {
            ...prev,
            relayDoneIds: nextRelay,
            completedQuestIds: nextCompleted,
            xp: prev.xp + relayQuest.xpReward,
          };
        }

        showToast(`Heritage Stamp: ${targetObj?.label || 'Landmark'} (${nextRelay.length}/3)`);
        return { ...prev, relayDoneIds: nextRelay };
      });
    },
    [showToast]
  );

  const handleQuestSolved = useCallback(
    (quest: QuestDef) => {
      setActivePuzzle(null);
      setProgress((prev) => {
        if (prev.completedQuestIds.includes(quest.id)) return prev;
        const nextCompleted = [...prev.completedQuestIds, quest.id];
        showToast(`${quest.title} complete · +${quest.xpReward} XP`);
        mpRef.current?.notifyQuestCompleted(quest.title, nextCompleted.length, prev.collectedGearIds.length);
        if (nextCompleted.length === CAMPUS_QUESTS.length) {
          setShowVictory(true);
        }
        return {
          ...prev,
          completedQuestIds: nextCompleted,
          xp: prev.xp + quest.xpReward,
        };
      });
    },
    [showToast]
  );

  const handleFastTravel = useCallback(
    (x: number, z: number, yaw?: number) => {
      setTeleportReq((prev) => ({ x, z, yaw, seq: (prev?.seq ?? 0) + 1 }));
      setActivePanel('none');
      campusAudio.playClick(620);
    },
    []
  );

  const startCampus = () => {
    campusAudio.unlock();
    campusAudio.playClick(640);
    const trimmedRoom = roomInput.trim();
    if (trimmedRoom && trimmedRoom !== roomId) {
      mpRef.current?.connect(trimmedRoom);
    }
    setMode('playing');
  };

  const toggleSound = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    campusAudio.setMuted(next);
  };

  const cycleTime = () => {
    const idx = TIME_ORDER.indexOf(timeOfDay);
    setTimeOfDay(TIME_ORDER[(idx + 1) % TIME_ORDER.length]);
    campusAudio.playClick(500);
  };

  const cycleCamera = () => {
    const idx = CAMERA_ORDER.indexOf(cameraMode);
    setCameraMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
    campusAudio.playClick(540);
  };

  const controlsLocked = paused || activePanel !== 'none' || activePuzzle !== null || showVictory;

  const TimeIcon =
    timeOfDay === 'morning' ? Sunrise : timeOfDay === 'day' ? Sun : timeOfDay === 'sunset' ? Sunset : Moon;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b1419]">
      {/* Isolated full-bleed 3D Three.js WebGL Campus */}
      <CampusViewport
        mode={mode}
        paused={paused}
        controlsLocked={controlsLocked}
        avatar={avatar}
        timeOfDay={timeOfDay}
        cameraMode={cameraMode}
        peers={peers}
        completedQuestIds={progress.completedQuestIds}
        relayDoneIds={progress.relayDoneIds}
        collectedGearIds={progress.collectedGearIds}
        localSpeaking={localSpeaking}
        teleportReq={teleportReq}
        busCommand={busCommand}
        onBusStateChange={setSeatedBus}
        onMoveUpdate={handleMoveUpdate}
        onPromptChange={setActivePrompt}
        onInteract={handleInteract}
        onCollectGear={handleCollectGear}
        onRelayStamp={handleRelayStamp}
      />

      {/* TITLE SCREEN OVERLAY */}
      {mode === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between bg-gradient-to-r from-[#091217]/82 via-[#091217]/40 to-transparent p-8 md:p-14">
          <div className="pointer-events-auto max-w-lg pt-6">
            {/* Bespoke inline SVG KUET architectural crest mark */}
            <div className="flex items-center gap-3 text-[#e2a33d]">
              <svg viewBox="0 0 40 40" className="h-9 w-9" fill="none" aria-hidden="true">
                <polygon points="20,3 36,12 36,28 20,37 4,28 4,12" stroke="currentColor" strokeWidth="2.2" />
                <polygon points="20,10 29,28 11,28" stroke="#f5f2ea" strokeWidth="2" />
                <circle cx="20" cy="22" r="3" fill="currentColor" />
              </svg>
              <span className="font-mono-data text-xs tracking-wide text-[#e8dfcb]">
                22.8997° N · 89.5026° E · Khulna
              </span>
            </div>

            <h1 className="font-display mt-5 text-[clamp(2.5rem,5vw,4.25rem)] font-bold leading-[1.02] tracking-tight text-[#f8f5ee]">
              KUET Campus Odyssey
            </h1>

            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#d4dde0]">
              Explore a mapped 3D replica of Khulna University of Engineering & Technology.
              Customize your student avatar, meet friends with live voice chat, and solve engineering puzzles across real campus landmarks.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                onClick={startCampus}
                className="inline-flex items-center gap-2.5 rounded-xl bg-[#e2a33d] px-7 py-3.5 text-sm font-bold text-[#10181d] shadow-lg transition-transform hover:scale-[1.02] active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                Enter Campus
              </button>
              <button
                onClick={() => {
                  campusAudio.unlock();
                  setMode('playing');
                  setActivePanel('avatar');
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-[#0e1920]/75 px-5 py-3.5 text-sm font-semibold text-[#f3f0e8] transition-colors hover:bg-[#192832]"
              >
                <User className="h-4 w-4" />
                Customize Avatar
              </button>
            </div>

            <div className="mt-4 flex max-w-xs items-center gap-2">
              <label className="text-xs text-[#b8c4c9]">Room</label>
              <input
                type="text"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                className="flex-1 rounded-lg border border-white/20 bg-black/35 px-3 py-1.5 font-mono-data text-xs text-white outline-none focus:border-[#e2a33d]"
                placeholder="kuet-main"
              />
            </div>
          </div>

          <div className="pointer-events-none flex flex-wrap items-center justify-between gap-4 text-xs text-[#cad5d9]">
            <span>WASD Move · Shift Sprint · Space Jump · Drag Look · E Board Bus / Interact · M Map</span>
            <span className="font-mono-data text-[#e8e0cf]">
              {connected ? `${peers.length + 1} online in ${roomId}` : 'Connecting multiplayer…'}
            </span>
          </div>
        </div>
      )}

      {/* IN-GAME HUD */}
      {mode === 'playing' && (
        <>
          {/* Top-Left Compact Location & Progress Bar */}
          <div className="pointer-events-none fixed left-4 top-4 z-20 flex flex-col gap-1.5">
            <div className="hud-surface pointer-events-auto rounded-xl px-4 py-2.5 shadow-lg">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#f6f2e8]">
                <Compass className="h-4 w-4 text-[#e2a33d]" />
                <span>{playerHud.placeName}</span>
              </div>
              <div className="mt-0.5 flex items-center gap-2.5 font-mono-data text-[11px] text-[#b4c1c7]">
                <span>{playerHud.lat.toFixed(4)}°N, {playerHud.lon.toFixed(4)}°E</span>
                <span aria-hidden="true">·</span>
                <span>Quests {progress.completedQuestIds.length}/{CAMPUS_QUESTS.length}</span>
                <span aria-hidden="true">·</span>
                <span>Gears {progress.collectedGearIds.length}/{COLLECTIBLE_GEARS.length}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#e2a33d]">{progress.xp} XP</span>
              </div>
            </div>
          </div>

          {/* Top-Right Circular Campus Radar */}
          <div className="fixed right-4 top-4 z-20">
            <MiniCampusRadar
              playerX={playerHud.x}
              playerZ={playerHud.z}
              playerYaw={playerHud.yaw}
              peers={peers}
              completedQuestIds={progress.completedQuestIds}
              onExpand={() => setActivePanel((p) => (p === 'map' ? 'none' : 'map'))}
            />
          </div>

          {/* Toast Feedback Banner */}
          {toastText && (
            <div className="pointer-events-none fixed left-1/2 top-5 z-30 -translate-x-1/2">
              <div className="hud-surface-strong animate-modal-in rounded-xl border-[#e2a33d]/50 px-5 py-2.5 text-sm font-medium text-[#fff4d8] shadow-xl">
                {toastText}
              </div>
            </div>
          )}

          {/* Seated KUET Bus Controls Bar */}
          {seatedBus && !controlsLocked && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 -translate-x-1/2">
              <div className="hud-surface-strong pointer-events-auto flex flex-wrap items-center justify-center gap-2.5 rounded-2xl border-[#e2a33d]/55 px-4 py-2.5 shadow-2xl">
                <div className="flex items-center gap-2 pr-2 border-r border-white/15">
                  <Bus className="h-4 w-4 text-[#e2a33d]" />
                  <div>
                    <div className="text-xs font-semibold text-[#f8f5ee] leading-tight">{seatedBus.busName}</div>
                    <div className="font-mono-data text-[10px] text-[#c2ccd0]">
                      {seatedBus.isMoving ? `En route · ${seatedBus.currentStopName}` : `Stopped · ${seatedBus.currentStopName}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1" role="group" aria-label="Choose bus seat">
                  {Array.from({ length: seatedBus.seatCount }).map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => sendBusCmd({ type: 'seat', seatIndex: idx })}
                      title={`Seat ${idx + 1} (${idx + 1})`}
                      className={`h-7 w-7 rounded-lg font-mono-data text-xs font-semibold transition-colors ${
                        seatedBus.seatIndex === idx
                          ? 'bg-[#e2a33d] text-[#10181d]'
                          : 'bg-white/10 text-[#d8e0e3] hover:bg-white/20'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => sendBusCmd({ type: 'toggleView' })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-[#f2eee4] hover:bg-white/20"
                  title="Switch camera view (C)"
                >
                  <Eye className="h-3.5 w-3.5 text-[#e2a33d]" />
                  <span>{seatedBus.windowView ? 'Outside View' : 'Window View'}</span>
                </button>

                <button
                  onClick={() => sendBusCmd({ type: 'exit' })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#a8382c] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#c04235]"
                  title="Exit KUET Bus (E)"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Exit (E)</span>
                </button>
              </div>
            </div>
          )}

          {/* Contextual Proximity Interact Prompt */}
          {activePrompt && !seatedBus && !controlsLocked && (
            <div className="pointer-events-none fixed bottom-24 left-1/2 z-20 -translate-x-1/2">
              <button
                onClick={() => handleInteract(activePrompt)}
                className="hud-surface-strong pointer-events-auto flex items-center gap-3 rounded-xl border-[#e2a33d]/60 px-5 py-3 text-left shadow-2xl transition-transform hover:scale-[1.02]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#e2a33d] font-mono-data text-sm font-bold text-[#10181d]">
                  E
                </span>
                <div>
                  <div className="text-sm font-semibold text-[#f8f5ee]">{activePrompt.label}</div>
                  <div className="text-xs text-[#c2ccd0]">{activePrompt.sublabel}</div>
                </div>
              </button>
            </div>
          )}

          {/* Collapsible Bottom Control Dock */}
          <div className="pointer-events-none fixed bottom-4 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center">
            <button
              onClick={() => setDockOpen((o) => !o)}
              className="pointer-events-auto mb-1 inline-flex items-center gap-1 rounded-t-lg hud-surface px-3 py-1 text-[11px] font-medium text-[#cfd8dc] hover:text-white"
              title="Toggle dock (H)"
            >
              {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              <span>{dockOpen ? 'Hide' : 'Controls'}</span>
            </button>

            {dockOpen && (
              <div className="hud-surface pointer-events-auto flex items-center gap-1 rounded-2xl p-1.5 shadow-2xl">
                <DockBtn
                  icon={<Award className="h-4 w-4" />}
                  label="Quests"
                  active={activePanel === 'quests'}
                  onClick={() => setActivePanel((p) => (p === 'quests' ? 'none' : 'quests'))}
                />
                <DockBtn
                  icon={<MapIcon className="h-4 w-4" />}
                  label="Map"
                  active={activePanel === 'map'}
                  onClick={() => setActivePanel((p) => (p === 'map' ? 'none' : 'map'))}
                />
                <DockBtn
                  icon={<User className="h-4 w-4" />}
                  label="Avatar"
                  active={activePanel === 'avatar'}
                  onClick={() => setActivePanel((p) => (p === 'avatar' ? 'none' : 'avatar'))}
                />
                <DockBtn
                  icon={micEnabled ? <Mic className="h-4 w-4 text-[#38d996]" /> : <MicOff className="h-4 w-4" />}
                  label={micEnabled ? (localSpeaking ? 'Speaking' : 'Mic On') : 'Mic'}
                  active={micEnabled}
                  onClick={() => mpRef.current?.toggleMicrophone()}
                />
                <DockBtn
                  icon={<MessageSquare className="h-4 w-4" />}
                  label={`Chat (${peers.length + 1})`}
                  active={activePanel === 'social'}
                  onClick={() => setActivePanel((p) => (p === 'social' ? 'none' : 'social'))}
                />
                <div className="mx-1 h-5 w-px bg-white/15" />
                <DockBtn
                  icon={<TimeIcon className="h-4 w-4" />}
                  label={timeOfDay.charAt(0).toUpperCase() + timeOfDay.slice(1)}
                  onClick={cycleTime}
                />
                <DockBtn
                  icon={<Camera className="h-4 w-4" />}
                  label={cameraMode === 'follow' ? 'Follow' : cameraMode === 'shoulder' ? 'Close' : 'Aerial'}
                  onClick={cycleCamera}
                />
                <DockBtn
                  icon={soundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  label={soundMuted ? 'Muted' : 'Audio'}
                  onClick={toggleSound}
                />
                <DockBtn
                  icon={<Pause className="h-4 w-4" />}
                  label="Pause"
                  onClick={() => setPaused(true)}
                />
              </div>
            )}
          </div>
        </>
      )}

      {/* ACTIVE PANELS & MODALS */}
      {activePanel === 'avatar' && (
        <AvatarCustomizer
          avatar={avatar}
          onChange={setAvatar}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'social' && (
        <SocialDrawer
          connected={connected}
          roomId={roomId}
          peers={peers}
          localName={avatar.name}
          localDept={avatar.department}
          messages={messages}
          micEnabled={micEnabled}
          micError={micError}
          localSpeaking={localSpeaking}
          spatialAudio={spatialAudio}
          onToggleMic={() => mpRef.current?.toggleMicrophone()}
          onToggleSpatial={() => mpRef.current?.setSpatialAudio(!spatialAudio)}
          onJoinRoom={(r) => mpRef.current?.connect(r)}
          onSendMessage={(txt) => mpRef.current?.sendChat(txt)}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'map' && (
        <CampusMapModal
          playerX={playerHud.x}
          playerZ={playerHud.z}
          lat={playerHud.lat}
          lon={playerHud.lon}
          peers={peers}
          completedQuestIds={progress.completedQuestIds}
          onFastTravel={handleFastTravel}
          onClose={() => setActivePanel('none')}
        />
      )}

      {activePanel === 'quests' && (
        <div className="fixed inset-y-4 left-4 z-40 flex w-[min(370px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl hud-surface-strong shadow-2xl animate-modal-in">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#f5f2ea]">Campus Quests</h2>
              <p className="font-mono-data text-xs text-[#9eacb2]">
                {progress.completedQuestIds.length}/{CAMPUS_QUESTS.length} Complete · {progress.xp} XP
              </p>
            </div>
            <button
              onClick={() => setActivePanel('none')}
              aria-label="Close quest log"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-[#c8d0d4] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="hud-scroll flex-1 space-y-2.5 overflow-y-auto p-4">
            {CAMPUS_QUESTS.map((q) => {
              const done = progress.completedQuestIds.includes(q.id);
              return (
                <div
                  key={q.id}
                  className={`rounded-xl border p-3.5 ${
                    done ? 'border-[#38d996]/40 bg-[#143027]' : 'border-white/12 bg-white/5'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono-data text-[11px] text-[#e2a33d]">
                        {q.departmentTag} · {q.locationName}
                      </div>
                      <h3 className="mt-0.5 text-sm font-semibold text-[#f5f2ea]">{q.title}</h3>
                    </div>
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#38d996]" />
                    ) : (
                      <span className="font-mono-data text-xs text-[#e2a33d]">+{q.xpReward}</span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#b8c6cb]">{q.brief}</p>

                  {q.relayTargets && (
                    <div className="mt-2 space-y-1 border-t border-white/10 pt-2 text-[11px]">
                      {q.relayTargets.map((rt) => {
                        const stamped = progress.relayDoneIds.includes(rt.id);
                        return (
                          <div key={rt.id} className="flex items-center justify-between text-[#c8d4d8]">
                            <span>{rt.label}</span>
                            <span className={stamped ? 'text-[#38d996]' : 'text-[#899aa0]'}>
                              {stamped ? 'Visited' : 'Pending'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {!done && (
                    <div className="mt-2.5 flex gap-2">
                      <button
                        onClick={() => handleFastTravel(q.x, q.z + 3.5)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                      >
                        <Navigation className="h-3.5 w-3.5 text-[#e2a33d]" />
                        Go There
                      </button>
                      {q.puzzleType !== 'heritage_relay' && (
                        <button
                          onClick={() => {
                            setActivePanel('none');
                            setActivePuzzle(q);
                          }}
                          className="rounded-lg bg-[#e2a33d] px-3 py-1.5 text-xs font-semibold text-[#11181c] hover:opacity-90"
                        >
                          Solve Now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activePuzzle && (
        <PuzzleModal
          quest={activePuzzle}
          onSolve={handleQuestSolved}
          onClose={() => setActivePuzzle(null)}
        />
      )}

      {paused && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="hud-surface-strong animate-modal-in w-full max-w-sm rounded-2xl p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold text-[#f5f2ea]">Paused</h2>
            <p className="mt-1 text-xs text-[#a8b6bb]">
              {avatar.name} · KUET {avatar.department} {avatar.batch} · Room {roomId}
            </p>
            <div className="mt-6 space-y-2.5">
              <button
                onClick={() => setPaused(false)}
                className="w-full rounded-xl bg-[#e2a33d] py-2.5 text-sm font-bold text-[#10181d] hover:opacity-90"
              >
                Resume
              </button>
              <button
                onClick={() => {
                  setPaused(false);
                  setActivePanel('avatar');
                }}
                className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
              >
                Customize Avatar
              </button>
              <button
                onClick={() => {
                  setPaused(false);
                  setMode('title');
                }}
                className="w-full rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-medium text-[#cfd8dc] hover:bg-white/10"
              >
                Return to Title
              </button>
            </div>
          </div>
        </div>
      )}

      {showVictory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="hud-surface-strong animate-modal-in w-full max-w-md rounded-2xl p-8 text-center shadow-2xl">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#e2a33d] text-[#10181d]">
              <Award className="h-9 w-9" />
            </div>
            <h2 className="font-display mt-4 text-3xl font-bold text-[#f8f5ee]">Golden Crest Earned</h2>
            <p className="mt-2 text-sm text-[#c8d4d8]">
              Congratulations, {avatar.name}! You completed all {CAMPUS_QUESTS.length} KUET campus quests across Durbar Bangla, Academic Blocks, Central Library, Podmo Pukur, and Shaheed Minar.
            </p>
            <div className="mt-4 font-mono-data text-lg font-semibold text-[#e2a33d]">
              {progress.xp} XP · {progress.collectedGearIds.length}/{COLLECTIBLE_GEARS.length} Gears
            </div>
            <button
              onClick={() => setShowVictory(false)}
              className="mt-6 w-full rounded-xl bg-[#e2a33d] py-3 text-sm font-bold text-[#10181d] hover:opacity-90"
            >
              Continue Exploring Campus
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function DockBtn({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
        active
          ? 'bg-[#e2a33d]/22 text-[#ffe6ae]'
          : 'text-[#d4dde0] hover:bg-white/10 hover:text-white'
      }`}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
