import { useEffect, useState } from 'react';
import { Check, Lightbulb, RotateCcw, X } from 'lucide-react';
import { campusAudio } from '../engine/audio';
import { QuestDef } from '../types';

interface PuzzleModalProps {
  quest: QuestDef;
  onSolve: (quest: QuestDef) => void;
  onClose: () => void;
}

export function PuzzleModal({ quest, onSolve, onClose }: PuzzleModalProps) {
  const [showHint, setShowHint] = useState(false);
  const [solved, setSolved] = useState(false);

  const triggerSolved = () => {
    if (solved) return;
    setSolved(true);
    campusAudio.playQuestComplete();
    window.setTimeout(() => {
      onSolve(quest);
    }, 650);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div className="hud-surface-strong animate-modal-in w-full max-w-2xl rounded-2xl p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <div className="text-xs font-mono-data text-[#e2a33d]">
              {quest.departmentTag} · {quest.locationName} · +{quest.xpReward} XP
            </div>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[#f5f2ea]">{quest.title}</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close puzzle"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 text-[#c8d0d4] transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-[#cfd6d9]">{quest.brief}</p>

        <div className="mt-5">
          {solved ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#38d996]/40 bg-[#14332a] py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#38d996] text-[#092018]">
                <Check className="h-6 w-6 stroke-[3]" />
              </div>
              <div className="font-display mt-3 text-xl font-semibold text-[#e6fff4]">Quest Complete</div>
              <div className="mt-1 text-sm text-[#a6ebd0]">+{quest.xpReward} XP awarded to your student record</div>
            </div>
          ) : quest.puzzleType === 'inscription_cipher' ? (
            <InscriptionCipherPuzzle onComplete={triggerSolved} />
          ) : quest.puzzleType === 'logic_gates' ? (
            <LogicGatesPuzzle onComplete={triggerSolved} />
          ) : quest.puzzleType === 'optical_relay' ? (
            <OpticalRelayPuzzle onComplete={triggerSolved} />
          ) : quest.puzzleType === 'lotus_harmonics' ? (
            <LotusHarmonicsPuzzle onComplete={triggerSolved} />
          ) : (
            <PowerBalancePuzzle onComplete={triggerSolved} />
          )}
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 border-t border-white/10 pt-4">
          <button
            onClick={() => setShowHint((h) => !h)}
            className="inline-flex items-center gap-2 text-xs font-medium text-[#e2a33d] transition-opacity hover:opacity-80"
          >
            <Lightbulb className="h-3.5 w-3.5" />
            {showHint ? 'Hide Hint' : 'Show Hint'}
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-[#d8dfe2] transition-colors hover:bg-white/10"
          >
            Close
          </button>
        </div>

        {showHint && (
          <div className="mt-3 rounded-lg bg-[#e2a33d]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#f2d297]">
            {quest.hint}
          </div>
        )}
      </div>
    </div>
  );
}

// 1. DURBAR BANGLA — Chronological Plaque Ordering
const CIPHER_ITEMS = [
  { id: '1971', year: '1971', label: 'Liberation War of Bangladesh' },
  { id: '2013', year: '2013', label: 'Durbar Bangla Sculpture Unveiled' },
  { id: '1952', year: '1952', label: 'Language Movement (Ekushey)' },
  { id: '2003', year: '2003', label: 'KUET University Charter' },
  { id: '1967', year: '1967', label: 'Khulna Engineering College Founded' },
];
const CIPHER_TARGET = ['1952', '1967', '1971', '2003', '2013'];

function InscriptionCipherPuzzle({ onComplete }: { onComplete: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const handlePick = (id: string) => {
    campusAudio.playClick(520);
    setErrorMsg('');
    if (selected.includes(id)) {
      setSelected((prev) => prev.filter((x) => x !== id));
      return;
    }
    const next = [...selected, id];
    setSelected(next);
    if (next.length === CIPHER_TARGET.length) {
      if (next.every((v, i) => v === CIPHER_TARGET[i])) {
        onComplete();
      } else {
        setErrorMsg('Sequence out of order — reset and arrange from earliest milestone to newest.');
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {CIPHER_ITEMS.map((item) => {
          const idx = selected.indexOf(item.id);
          return (
            <button
              key={item.id}
              onClick={() => handlePick(item.id)}
              className={`flex min-h-[48px] flex-1 basis-[46%] items-center justify-between rounded-xl border px-4 py-2.5 text-left transition-colors ${
                idx >= 0
                  ? 'border-[#e2a33d] bg-[#e2a33d]/18 text-[#fff5df]'
                  : 'border-white/12 bg-white/5 text-[#d4dcdf] hover:bg-white/10'
              }`}
            >
              <div>
                <div className="font-mono-data text-xs text-[#e2a33d]">{item.year}</div>
                <div className="text-sm font-medium">{item.label}</div>
              </div>
              {idx >= 0 && (
                <span className="font-mono-data text-sm font-semibold text-[#e2a33d]">{idx + 1}</span>
              )}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-xs text-[#a8b4b9]">
        <span>{errorMsg || `Tap tokens in chronological order (${selected.length}/5)`}</span>
        <button
          onClick={() => {
            setSelected([]);
            setErrorMsg('');
          }}
          className="inline-flex items-center gap-1.5 text-[#d4dcdf] hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
      </div>
    </div>
  );
}

// 2. CSE BLOCK C — Digital Logic Gate Matrix
function LogicGatesPuzzle({ onComplete }: { onComplete: () => void }) {
  const [bits, setBits] = useState<[boolean, boolean, boolean, boolean]>([false, true, true, false]);
  const [a, b, c, d] = bits;
  const g1 = a !== b; // XOR
  const g2 = !(b && c); // NAND
  const g3 = c && d; // AND
  const out = g1 && g2 && g3;

  useEffect(() => {
    if (out) {
      const t = window.setTimeout(onComplete, 420);
      return () => window.clearTimeout(t);
    }
  }, [out, onComplete]);

  const toggle = (idx: number) => {
    campusAudio.playClick(bits[idx] ? 380 : 620);
    setBits((prev) => {
      const next = [...prev] as [boolean, boolean, boolean, boolean];
      next[idx] = !next[idx];
      return next;
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-3">
        {(['A', 'B', 'C', 'D'] as const).map((label, i) => (
          <button
            key={label}
            onClick={() => toggle(i)}
            className={`flex flex-col items-center justify-center rounded-xl border py-4 transition-colors ${
              bits[i]
                ? 'border-[#38d996] bg-[#163d30] text-[#b8ffe1]'
                : 'border-white/15 bg-white/5 text-[#aab4b9] hover:bg-white/10'
            }`}
          >
            <span className="text-xs font-medium opacity-75">Input {label}</span>
            <span className="font-mono-data mt-1 text-2xl font-semibold">{bits[i] ? '1' : '0'}</span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { name: 'A XOR B', active: g1 },
          { name: 'B NAND C', active: g2 },
          { name: 'C AND D', active: g3 },
        ].map((gate) => (
          <div
            key={gate.name}
            className={`rounded-xl border px-3 py-3 text-xs ${
              gate.active
                ? 'border-[#38d996]/50 bg-[#14352a] text-[#a5f5d2]'
                : 'border-white/10 bg-black/25 text-[#8a979e]'
            }`}
          >
            <div className="font-mono-data font-medium">{gate.name}</div>
            <div className="mt-1 font-semibold">{gate.active ? 'HIGH (1)' : 'LOW (0)'}</div>
          </div>
        ))}
      </div>

      <div
        className={`rounded-xl border px-4 py-3 text-center text-sm font-medium ${
          out
            ? 'border-[#38d996] bg-[#174636] text-[#caffea]'
            : 'border-white/12 bg-black/30 text-[#b4bec2]'
        }`}
      >
        Server Rack Bus: {out ? 'ONLINE (1 · 1 · 1)' : 'Waiting for all 3 gate latches to reach HIGH'}
      </div>
    </div>
  );
}

// 3. CENTRAL LIBRARY — Optical Laser Mirror Relay (4x4 grid)
// 0 = empty, 1 = "/", 2 = "\"
type MirrorVal = 0 | 1 | 2;
const INITIAL_GRID: MirrorVal[][] = [
  [0, 0, 2, 0],
  [0, 1, 0, 0],
  [0, 0, 2, 0],
  [0, 0, 0, 1],
];
// Beam enters (0,0) heading East (+1, 0). Exit goal is right side of (3,3) heading East!
function traceOpticalBeam(grid: MirrorVal[][]): { cells: Set<string>; reachedGoal: boolean } {
  const cells = new Set<string>();
  let r = 0;
  let c = 0;
  let dr = 0;
  let dc = 1;
  for (let step = 0; step < 32; step++) {
    if (r < 0 || r >= 4 || c < 0 || c >= 4) {
      return { cells, reachedGoal: r === 3 && c === 4 && dc === 1 };
    }
    cells.add(`${r},${c}`);
    const m = grid[r][c];
    if (m === 1) {
      // "/" mirror: (dr,dc) -> (-dc, -dr)
      const ndr = -dc;
      const ndc = -dr;
      dr = ndr;
      dc = ndc;
    } else if (m === 2) {
      // "\" mirror: (dr,dc) -> (dc, dr)
      const ndr = dc;
      const ndc = dr;
      dr = ndr;
      dc = ndc;
    }
    r += dr;
    c += dc;
  }
  return { cells, reachedGoal: false };
}

function OpticalRelayPuzzle({ onComplete }: { onComplete: () => void }) {
  const [grid, setGrid] = useState<MirrorVal[][]>(() => INITIAL_GRID.map((row) => [...row]));
  const { cells, reachedGoal } = traceOpticalBeam(grid);

  useEffect(() => {
    if (reachedGoal) {
      const t = window.setTimeout(onComplete, 480);
      return () => window.clearTimeout(t);
    }
  }, [reachedGoal, onComplete]);

  const cycleCell = (r: number, c: number) => {
    campusAudio.playClick(600);
    setGrid((prev) => {
      const next = prev.map((row) => [...row]);
      next[r][c] = ((next[r][c] + 1) % 3) as MirrorVal;
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-[#b8c3c7]">
        <span>Emitter → Top-Left (Row 1, Col 1)</span>
        <span>Receiver → Bottom-Right (Row 4, Col 4)</span>
      </div>
      <div className="mx-auto grid max-w-[320px] grid-cols-4 gap-2">
        {grid.map((row, r) =>
          row.map((val, c) => {
            const lit = cells.has(`${r},${c}`);
            const isStart = r === 0 && c === 0;
            const isEnd = r === 3 && c === 3;
            return (
              <button
                key={`${r}-${c}`}
                onClick={() => cycleCell(r, c)}
                className={`relative flex h-16 items-center justify-center rounded-xl border text-2xl font-bold transition-colors ${
                  lit
                    ? 'border-[#e2a33d] bg-[#e2a33d]/20 text-[#ffe6a8]'
                    : 'border-white/12 bg-white/5 text-[#cfd6d9] hover:bg-white/10'
                }`}
              >
                {val === 1 ? '╱' : val === 2 ? '╲' : '·'}
                {isStart && <span className="absolute left-1.5 top-1 text-[10px] font-mono-data text-[#e2a33d]">IN</span>}
                {isEnd && <span className="absolute bottom-1 right-1.5 text-[10px] font-mono-data text-[#38d996]">OUT</span>}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

// 4. PODMO PUKUR — Harmonic Lotus Chimes
const LOTUS_PADS = [
  { id: 0, label: 'Sa', color: '#e684a2' },
  { id: 1, label: 'Ga', color: '#38d996' },
  { id: 2, label: 'Pa', color: '#e2a33d' },
  { id: 3, label: 'Ni', color: '#6cb8e6' },
];
const CHIME_SEQUENCE = [0, 2, 1, 3, 2];

function LotusHarmonicsPuzzle({ onComplete }: { onComplete: () => void }) {
  const [round, setRound] = useState(3);
  const [activePad, setActivePad] = useState<number | null>(null);
  const [userSeq, setUserSeq] = useState<number[]>([]);
  const [playingDemo, setPlayingDemo] = useState(false);
  const [status, setStatus] = useState('Click "Play Chime" to listen to the pond melody.');

  const playSequence = (len: number) => {
    setPlayingDemo(true);
    setUserSeq([]);
    setStatus('Listening...');
    const target = CHIME_SEQUENCE.slice(0, len);
    target.forEach((padId, i) => {
      window.setTimeout(() => {
        setActivePad(padId);
        campusAudio.playChime(padId);
      }, i * 520 + 120);
      window.setTimeout(() => setActivePad(null), i * 520 + 420);
    });
    window.setTimeout(() => {
      setPlayingDemo(false);
      setStatus(`Repeat the ${len}-note pattern`);
    }, len * 520 + 250);
  };

  const handleTap = (padId: number) => {
    if (playingDemo) return;
    setActivePad(padId);
    campusAudio.playChime(padId);
    window.setTimeout(() => setActivePad(null), 220);

    const target = CHIME_SEQUENCE.slice(0, round);
    const next = [...userSeq, padId];
    if (padId !== target[next.length - 1]) {
      setUserSeq([]);
      setStatus('Ripple mismatch — tap Play Chime to hear again.');
      return;
    }
    setUserSeq(next);
    if (next.length === target.length) {
      if (round >= CHIME_SEQUENCE.length) {
        onComplete();
      } else {
        const nextRound = round + 1;
        setRound(nextRound);
        setStatus(`Wave cleared! Advancing to ${nextRound} chimes...`);
        window.setTimeout(() => playSequence(nextRound), 650);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between text-xs text-[#c2ccd0]">
        <span>{status}</span>
        <button
          onClick={() => playSequence(round)}
          disabled={playingDemo}
          className="rounded-lg bg-[#e2a33d] px-3 py-1.5 font-semibold text-[#11181c] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          Play Chime ({round}/5)
        </button>
      </div>
      <div className="grid grid-cols-4 gap-3">
        {LOTUS_PADS.map((pad) => {
          const lit = activePad === pad.id;
          return (
            <button
              key={pad.id}
              onClick={() => handleTap(pad.id)}
              className="flex h-24 flex-col items-center justify-center rounded-2xl border transition-transform active:scale-95"
              style={{
                borderColor: lit ? pad.color : 'rgba(255,255,255,0.14)',
                backgroundColor: lit ? `${pad.color}44` : 'rgba(255,255,255,0.05)',
                transform: lit ? 'scale(1.04)' : 'scale(1)',
              }}
            >
              <span className="font-display text-lg font-semibold text-white">{pad.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// 5. EEE BLOCK A — Three-Phase Substation Voltage Balance
function PowerBalancePuzzle({ onComplete }: { onComplete: () => void }) {
  const [f1, setF1] = useState(40);
  const [f2, setF2] = useState(72);
  const [f3, setF3] = useState(28);

  // Coupled linear busbar model targeting ~220V on all three phases
  const vA = Math.round(160 + f1 * 0.9 + f2 * 0.25);
  const vB = Math.round(150 + f2 * 0.85 + f3 * 0.3);
  const vC = Math.round(155 + f3 * 0.95 + f1 * 0.2);

  const okA = Math.abs(vA - 220) <= 3;
  const okB = Math.abs(vB - 220) <= 3;
  const okC = Math.abs(vC - 220) <= 3;

  useEffect(() => {
    if (okA && okB && okC) {
      const t = window.setTimeout(onComplete, 480);
      return () => window.clearTimeout(t);
    }
  }, [okA, okB, okC, onComplete]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 text-center">
        {[
          { label: 'Bus α', v: vA, ok: okA },
          { label: 'Bus β', v: vB, ok: okB },
          { label: 'Bus γ', v: vC, ok: okC },
        ].map((b) => (
          <div
            key={b.label}
            className={`rounded-xl border py-3 ${
              b.ok ? 'border-[#38d996] bg-[#15392d] text-[#c0ffe4]' : 'border-white/12 bg-black/25 text-[#d4dcdf]'
            }`}
          >
            <div className="text-xs opacity-75">{b.label}</div>
            <div className="font-mono-data mt-1 text-2xl font-semibold">{b.v}V</div>
            <div className="text-[11px] opacity-75">Target 220V ±3</div>
          </div>
        ))}
      </div>

      <div className="space-y-3">
        {[
          { label: 'Feeder 1', val: f1, set: setF1 },
          { label: 'Feeder 2', val: f2, set: setF2 },
          { label: 'Feeder 3', val: f3, set: setF3 },
        ].map((f) => (
          <label key={f.label} className="block">
            <div className="mb-1 flex justify-between text-xs text-[#c2ccd0]">
              <span>{f.label}</span>
              <span className="font-mono-data">{f.val}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={f.val}
              onChange={(e) => {
                f.set(Number(e.target.value));
              }}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#e2a33d]"
            />
          </label>
        ))}
      </div>
    </div>
  );
}
