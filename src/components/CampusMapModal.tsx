import { Bus, Navigation, X } from 'lucide-react';
import {
  CAMPUS_LANDMARKS,
  KUET_BUS_ROUTE,
  KUET_BUS_STOPS,
  REAL_BUILDINGS,
  REAL_ROADS,
  REAL_WATERS,
  SPAWN_POINTS,
} from '../data/kuetMap';
import { CAMPUS_QUESTS } from '../data/quests';
import { PlayerNetState } from '../types';

const MAP_MIN_X = -155;
const MAP_MAX_X = 205;
const MAP_MIN_Z = -120;
const MAP_MAX_Z = 115;

function toSvgX(x: number, width: number): number {
  return ((x - MAP_MIN_X) / (MAP_MAX_X - MAP_MIN_X)) * width;
}
function toSvgY(z: number, height: number): number {
  return ((z - MAP_MIN_Z) / (MAP_MAX_Z - MAP_MIN_Z)) * height;
}
function polyToPoints(poly: [number, number][], w: number, h: number): string {
  return poly.map(([px, pz]) => `${toSvgX(px, w).toFixed(1)},${toSvgY(pz, h).toFixed(1)}`).join(' ');
}

export function MiniCampusRadar({
  playerX,
  playerZ,
  playerYaw,
  peers,
  completedQuestIds,
  onExpand,
}: {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  peers: PlayerNetState[];
  completedQuestIds: string[];
  onExpand: () => void;
}) {
  const size = 152;
  return (
    <button
      onClick={onExpand}
      title="Open KUET Campus Map (M)"
      className="group relative h-[152px] w-[152px] overflow-hidden rounded-full border border-[#ebe0cc]/25 bg-[#122026]/90 shadow-xl transition-transform hover:scale-[1.03]"
    >
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full">
        {/* Background campus green */}
        <rect width={size} height={size} fill="#1f3829" />
        {/* Real Roads */}
        {REAL_ROADS.map((r) => (
          <polyline
            key={r.id}
            fill="none"
            stroke={r.hw === 'secondary' || r.name.includes('কুয়েট') ? '#6b757d' : '#4a555e'}
            strokeWidth={r.hw === 'secondary' ? 2.4 : 1.3}
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyToPoints(r.pts, size, size)}
          />
        ))}
        {/* Real Water Polygons */}
        {REAL_WATERS.map((w) => (
          <polygon
            key={w.id}
            points={polyToPoints(w.poly, size, size)}
            fill="#288191"
          />
        ))}
        {/* Central Playground */}
        <rect
          x={toSvgX(64 - 27, size)}
          y={toSvgY(2 - 21, size)}
          width={(54 / (MAP_MAX_X - MAP_MIN_X)) * size}
          height={(42 / (MAP_MAX_Z - MAP_MIN_Z)) * size}
          rx={3}
          fill="#356639"
          stroke="#7aa878"
          strokeWidth={0.5}
        />
        {/* Real Footprint Buildings */}
        {REAL_BUILDINGS.map((b) => (
          <polygon
            key={b.id}
            points={polyToPoints(b.poly, size, size)}
            fill={
              b.cat === 'hall'
                ? '#b85a46'
                : b.cat === 'academic'
                ? '#d4714c'
                : b.cat === 'admin'
                ? '#e6dfd0'
                : '#b3aba0'
            }
            opacity={0.92}
          />
        ))}
        {/* Bus Stops */}
        {KUET_BUS_STOPS.map((st) => (
          <circle
            key={st.id}
            cx={toSvgX(st.x, size)}
            cy={toSvgY(st.z, size)}
            r={2}
            fill="#f5f0e2"
            stroke="#7c2420"
            strokeWidth={0.8}
          />
        ))}
        {/* Active Quest beacons */}
        {CAMPUS_QUESTS.filter((q) => !completedQuestIds.includes(q.id)).map((q) => (
          <circle
            key={q.id}
            cx={toSvgX(q.x, size)}
            cy={toSvgY(q.z, size)}
            r={3.2}
            fill="#f0b84c"
            stroke="#11181c"
            strokeWidth={0.9}
          />
        ))}
        {/* Multiplayer Peers */}
        {peers.map((p) => (
          <circle
            key={p.id}
            cx={toSvgX(p.x, size)}
            cy={toSvgY(p.z, size)}
            r={3.1}
            fill="#38d996"
            stroke="#0e1b18"
            strokeWidth={0.8}
          />
        ))}
        {/* Local Player Arrow */}
        <g
          transform={`translate(${toSvgX(playerX, size)}, ${toSvgY(playerZ, size)}) rotate(${
            (-playerYaw * 180) / Math.PI + 180
          })`}
        >
          <polygon points="0,-5.5 3.8,4 0,2.2 -3.8,4" fill="#ffffff" stroke="#0b1419" strokeWidth={0.9} />
        </g>
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-2 text-center font-mono-data text-[10px] font-semibold tracking-wide text-[#f2ece0] drop-shadow">
        MAP · M
      </div>
    </button>
  );
}

export function CampusMapModal({
  playerX,
  playerZ,
  lat,
  lon,
  peers,
  completedQuestIds,
  onFastTravel,
  onClose,
}: {
  playerX: number;
  playerZ: number;
  lat: number;
  lon: number;
  peers: PlayerNetState[];
  completedQuestIds: string[];
  onFastTravel: (x: number, z: number, yaw?: number) => void;
  onClose: () => void;
}) {
  const W = 780;
  const H = 520;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4">
      <div className="hud-surface-strong animate-modal-in flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#f5f2ea]">
              KUET Real Campus Map · Khulna
            </h2>
            <p className="font-mono-data text-xs text-[#a8b6bb]">
              {lat.toFixed(5)}° N · {lon.toFixed(5)}° E · Surveyed Fulbarigate Layout
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close campus map"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-[#c8d0d4] hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 gap-0 overflow-hidden md:grid-cols-[1fr_250px]">
          <div className="relative overflow-auto bg-[#182921] p-4">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl border border-white/10 bg-[#20382a]">
              {/* Subtle coordinate grid */}
              {Array.from({ length: 8 }).map((_, i) => (
                <line
                  key={`vx-${i}`}
                  x1={(i + 1) * (W / 9)}
                  y1={0}
                  x2={(i + 1) * (W / 9)}
                  y2={H}
                  stroke="rgba(255,255,255,0.05)"
                />
              ))}
              {Array.from({ length: 5 }).map((_, i) => (
                <line
                  key={`hy-${i}`}
                  x1={0}
                  y1={(i + 1) * (H / 6)}
                  x2={W}
                  y2={(i + 1) * (H / 6)}
                  stroke="rgba(255,255,255,0.05)"
                />
              ))}

              {/* Real Surveyed Roads */}
              {REAL_ROADS.map((r) => {
                const isMajor = r.hw === 'secondary' || r.name.includes('কুয়েট');
                return (
                  <polyline
                    key={r.id}
                    fill="none"
                    stroke={isMajor ? '#637079' : '#434f57'}
                    strokeWidth={isMajor ? 7.5 : 4.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={polyToPoints(r.pts, W, H)}
                  />
                );
              })}

              {/* KUET Bus Route Highlight */}
              <polyline
                fill="none"
                stroke="#e2a33d"
                strokeOpacity={0.5}
                strokeWidth={2}
                strokeDasharray="5 4"
                points={polyToPoints(KUET_BUS_ROUTE, W, H)}
              />

              {/* Central Playground */}
              <rect
                x={toSvgX(64 - 27, W)}
                y={toSvgY(2 - 21, H)}
                width={(54 / (MAP_MAX_X - MAP_MIN_X)) * W}
                height={(42 / (MAP_MAX_Z - MAP_MIN_Z)) * H}
                rx={8}
                fill="#356839"
                stroke="#85b583"
                strokeWidth={1.4}
              />
              <text
                x={toSvgX(64, W)}
                y={toSvgY(2, H) + 3}
                fill="#e2f2df"
                fontSize="10"
                fontWeight="600"
                textAnchor="middle"
              >
                Central Field
              </text>

              {/* Real Water Bodies */}
              {REAL_WATERS.map((w) => (
                <g key={w.id}>
                  <polygon
                    points={polyToPoints(w.poly, W, H)}
                    fill="#267d8e"
                    stroke="#6cc0cc"
                    strokeWidth={0.9}
                  />
                  {w.name !== 'Reservoir' && (
                    <text
                      x={toSvgX(w.cx, W)}
                      y={toSvgY(w.cz, H) + 3}
                      fill="#e2f7fa"
                      fontSize="8.5"
                      fontWeight="600"
                      textAnchor="middle"
                    >
                      {w.name}
                    </text>
                  )}
                </g>
              ))}

              {/* Real Footprint Buildings */}
              {REAL_BUILDINGS.map((b) => (
                <g
                  key={b.id}
                  className={b.name ? 'cursor-pointer' : undefined}
                  onClick={b.name ? () => onFastTravel(b.cx, b.cz + 10, Math.PI) : undefined}
                >
                  <polygon
                    points={polyToPoints(b.poly, W, H)}
                    fill={
                      b.cat === 'hall'
                        ? '#9d4c3b'
                        : b.cat === 'academic'
                        ? '#ba5f3d'
                        : b.cat === 'admin'
                        ? '#e6dfd1'
                        : b.cat === 'amenity'
                        ? '#cfc7b8'
                        : '#8c8880'
                    }
                    stroke="rgba(15,24,28,0.65)"
                    strokeWidth={0.8}
                  />
                </g>
              ))}

              {/* Real Building Labels */}
              {REAL_BUILDINGS.filter((b) => b.name).map((b) => (
                <text
                  key={`lbl-${b.id}`}
                  x={toSvgX(b.cx, W)}
                  y={toSvgY(b.cz, H) - 4}
                  fill="#fffdf8"
                  stroke="#0e181e"
                  strokeWidth={2.2}
                  paintOrder="stroke"
                  fontSize="7.8"
                  fontWeight="700"
                  textAnchor="middle"
                  className="pointer-events-none"
                >
                  {b.name}
                </text>
              ))}

              {/* KUET Bus Stops */}
              {KUET_BUS_STOPS.map((st) => (
                <g
                  key={st.id}
                  className="cursor-pointer"
                  onClick={() => onFastTravel(st.x, st.z + 4)}
                >
                  <circle
                    cx={toSvgX(st.x, W)}
                    cy={toSvgY(st.z, H)}
                    r={4.5}
                    fill="#f5f0e2"
                    stroke="#7c2420"
                    strokeWidth={1.8}
                  />
                </g>
              ))}

              {/* Road Labels */}
              <text x={toSvgX(20, W)} y={toSvgY(108, H) + 12} fill="#cdd6db" fontSize="8.5" fontWeight="600" textAnchor="middle">
                Teligati Road
              </text>
              <text x={toSvgX(85, W)} y={toSvgY(30, H) - 6} fill="#cdd6db" fontSize="8.5" fontWeight="600" textAnchor="middle">
                KUET Road
              </text>

              {/* Landmarks */}
              {CAMPUS_LANDMARKS.filter((l) => l.category === 'monument' || l.category === 'gate').map((l) => (
                <g
                  key={l.id}
                  className="cursor-pointer"
                  onClick={() => onFastTravel(l.x, l.z + 6)}
                >
                  <circle cx={toSvgX(l.x, W)} cy={toSvgY(l.z, H)} r={5} fill="#e2a33d" stroke="#0d161a" strokeWidth={1.2} />
                  <text
                    x={toSvgX(l.x, W)}
                    y={toSvgY(l.z, H) - 8}
                    fill="#ffe5ad"
                    stroke="#0d161a"
                    strokeWidth={2}
                    paintOrder="stroke"
                    fontSize="8.5"
                    fontWeight="700"
                    textAnchor="middle"
                  >
                    {l.name}
                  </text>
                </g>
              ))}

              {/* Active Quests */}
              {CAMPUS_QUESTS.filter((q) => !completedQuestIds.includes(q.id)).map((q) => (
                <circle
                  key={q.id}
                  cx={toSvgX(q.x, W)}
                  cy={toSvgY(q.z, H)}
                  r={8.5}
                  fill="none"
                  stroke="#f0b84c"
                  strokeWidth={2}
                  strokeDasharray="3 2"
                />
              ))}

              {/* Peers */}
              {peers.map((p) => (
                <g key={p.id}>
                  <circle
                    cx={toSvgX(p.x, W)}
                    cy={toSvgY(p.z, H)}
                    r={6}
                    fill="#38d996"
                    stroke="#0d161a"
                    strokeWidth={1.2}
                  />
                  <text
                    x={toSvgX(p.x, W)}
                    y={toSvgY(p.z, H) + 14}
                    fill="#a8f7d6"
                    fontSize="8.5"
                    textAnchor="middle"
                  >
                    {p.avatar.name}
                  </text>
                </g>
              ))}

              {/* Local Player */}
              <circle
                cx={toSvgX(playerX, W)}
                cy={toSvgY(playerZ, H)}
                r={6.5}
                fill="#ffffff"
                stroke="#0f181c"
                strokeWidth={2}
              />
            </svg>
          </div>

          <div className="hud-scroll flex flex-col border-t border-white/10 p-4 md:border-l md:border-t-0 overflow-y-auto">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#9db0b6]">
              Fast Travel
            </h3>
            <div className="mt-2.5 space-y-1.5">
              {SPAWN_POINTS.map((sp) => (
                <button
                  key={sp.id}
                  onClick={() => onFastTravel(sp.x, sp.z, sp.yaw)}
                  className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-left text-xs font-medium text-[#e6e9ea] transition-colors hover:border-[#e2a33d]/50 hover:bg-[#e2a33d]/15"
                >
                  <span>{sp.label}</span>
                  <Navigation className="h-3.5 w-3.5 text-[#e2a33d]" />
                </button>
              ))}
            </div>

            <div className="mt-5 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-[#9eb0b5]">
              <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-white" /> You</div>
              <div className="mt-1 flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#38d996]" /> Online Students</div>
              <div className="mt-1 flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-[#e2a33d]" /> Landmarks / Quests</div>
              <div className="mt-1 flex items-center gap-2"><Bus className="h-3 w-3 text-[#f0b84c]" /> KUET Bus Stops & Route</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
