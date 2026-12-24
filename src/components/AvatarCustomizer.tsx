import { X } from 'lucide-react';
import { AvatarConfig, DepartmentCode, HairStyle, OutfitStyle } from '../types';

interface AvatarCustomizerProps {
  avatar: AvatarConfig;
  onChange: (next: AvatarConfig) => void;
  onClose: () => void;
}

const DEPARTMENTS: DepartmentCode[] = ['CSE', 'EEE', 'ME', 'CE', 'ECE', 'ARCH', 'LE', 'URP', 'MTE'];
const BATCHES = ["'20", "'21", "'22", "'23", "'24", "'25"];
const SKIN_TONES = ['#f0cfb2', '#e0b38d', '#c89268', '#a97149', '#835133', '#5c3824'];
const HAIR_COLORS = ['#1b1715', '#32231a', '#523421', '#7d4c2a', '#243442', '#70292f'];
const CLOTH_COLORS = [
  '#1e4d4f', '#8d3e2d', '#243b55', '#2d5a3e', '#5d3f6a',
  '#b87a24', '#31363c', '#d8d2c5', '#9e3242', '#26697a',
];
const HAIR_STYLES: Array<{ id: HairStyle; label: string }> = [
  { id: 'short', label: 'Short' },
  { id: 'wavy', label: 'Wavy' },
  { id: 'curly', label: 'Curly' },
  { id: 'long', label: 'Long' },
  { id: 'bun', label: 'Bun' },
  { id: 'hijab', label: 'Hijab' },
  { id: 'cap', label: 'Cap' },
];
const OUTFIT_STYLES: Array<{ id: OutfitStyle; label: string }> = [
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'tee', label: 'Campus Tee' },
  { id: 'panjabi', label: 'Panjabi' },
  { id: 'jacket', label: 'Jacket' },
  { id: 'flannel', label: 'Flannel' },
  { id: 'polo', label: 'Polo' },
];

export function AvatarCustomizer({ avatar, onChange, onClose }: AvatarCustomizerProps) {
  const patch = (partial: Partial<AvatarConfig>) => onChange({ ...avatar, ...partial });

  return (
    <div className="fixed inset-y-4 right-4 z-40 flex w-[min(360px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl hud-surface-strong shadow-2xl animate-modal-in">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#f5f2ea]">Student Avatar</h2>
          <p className="text-xs text-[#9eacb2]">Changes sync live on campus</p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close customizer"
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 text-[#c8d0d4] hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="hud-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* Identity */}
        <div className="space-y-3">
          <label className="block">
            <span className="text-xs font-medium text-[#b5c2c7]">Display Name</span>
            <input
              type="text"
              maxLength={18}
              value={avatar.name}
              onChange={(e) => patch({ name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white outline-none focus:border-[#e2a33d]"
              placeholder="Your name"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-[#b5c2c7]">Department</span>
              <select
                value={avatar.department}
                onChange={(e) => patch({ department: e.target.value as DepartmentCode })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#121e26] px-3 py-2 text-sm text-white outline-none focus:border-[#e2a33d]"
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#b5c2c7]">Batch</span>
              <select
                value={avatar.batch}
                onChange={(e) => patch({ batch: e.target.value })}
                className="mt-1 w-full rounded-lg border border-white/15 bg-[#121e26] px-3 py-2 text-sm text-white outline-none focus:border-[#e2a33d]"
              >
                {BATCHES.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        {/* Skin Tone */}
        <SwatchGroup
          label="Skin Tone"
          colors={SKIN_TONES}
          value={avatar.skinTone}
          onSelect={(c) => patch({ skinTone: c })}
        />

        {/* Hair / Headwear */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-[#b5c2c7]">Hair & Headwear</span>
          <div className="grid grid-cols-4 gap-1.5">
            {HAIR_STYLES.map((hs) => (
              <button
                key={hs.id}
                onClick={() => patch({ hairStyle: hs.id })}
                className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                  avatar.hairStyle === hs.id
                    ? 'border-[#e2a33d] bg-[#e2a33d]/20 text-[#fff0d1]'
                    : 'border-white/12 bg-white/5 text-[#c0cbd0] hover:bg-white/10'
                }`}
              >
                {hs.label}
              </button>
            ))}
          </div>
          <SwatchGroup
            label="Hair / Scarf Color"
            colors={HAIR_COLORS}
            value={avatar.hairColor}
            onSelect={(c) => patch({ hairColor: c })}
          />
        </div>

        {/* Outfit */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-[#b5c2c7]">Outfit Style</span>
          <div className="grid grid-cols-3 gap-1.5">
            {OUTFIT_STYLES.map((os) => (
              <button
                key={os.id}
                onClick={() => patch({ outfitStyle: os.id })}
                className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                  avatar.outfitStyle === os.id
                    ? 'border-[#e2a33d] bg-[#e2a33d]/20 text-[#fff0d1]'
                    : 'border-white/12 bg-white/5 text-[#c0cbd0] hover:bg-white/10'
                }`}
              >
                {os.label}
              </button>
            ))}
          </div>
          <SwatchGroup
            label="Primary Color"
            colors={CLOTH_COLORS}
            value={avatar.topColor}
            onSelect={(c) => patch({ topColor: c })}
          />
          <SwatchGroup
            label="Accent Trim"
            colors={CLOTH_COLORS}
            value={avatar.accentColor}
            onSelect={(c) => patch({ accentColor: c })}
          />
          <SwatchGroup
            label="Trousers / Bottom"
            colors={['#252e3a', '#1b1d21', '#455a6e', '#6f5b46', '#3e4a3d', '#dfd8c8']}
            value={avatar.bottomColor}
            onSelect={(c) => patch({ bottomColor: c })}
          />
        </div>

        {/* Accessories */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-[#b5c2c7]">Accessories</span>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'hasBackpack' as const, label: 'Backpack' },
              { key: 'hasGlasses' as const, label: 'Glasses' },
              { key: 'hasHeadphones' as const, label: 'Headphones' },
              { key: 'hasLanyard' as const, label: 'ID Lanyard' },
            ].map((acc) => (
              <button
                key={acc.key}
                onClick={() => patch({ [acc.key]: !avatar[acc.key] })}
                className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  avatar[acc.key]
                    ? 'border-[#38d996] bg-[#163d30] text-[#b8ffe1]'
                    : 'border-white/12 bg-white/5 text-[#b5c2c7] hover:bg-white/10'
                }`}
              >
                {acc.label}: {avatar[acc.key] ? 'On' : 'Off'}
              </button>
            ))}
          </div>
          {avatar.hasBackpack && (
            <SwatchGroup
              label="Backpack Color"
              colors={['#8d3e2d', '#1e4d4f', '#28303a', '#b87a24', '#4d3a66', '#5c6b4f']}
              value={avatar.backpackColor}
              onSelect={(c) => patch({ backpackColor: c })}
            />
          )}
        </div>

        {/* Height */}
        <label className="block">
          <div className="mb-1 flex justify-between text-xs text-[#b5c2c7]">
            <span>Height</span>
            <span className="font-mono-data">{Math.round(avatar.heightScale * 172)} cm</span>
          </div>
          <input
            type="range"
            min={0.9}
            max={1.12}
            step={0.01}
            value={avatar.heightScale}
            onChange={(e) => patch({ heightScale: Number(e.target.value) })}
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#e2a33d]"
          />
        </label>
      </div>

      <div className="border-t border-white/10 px-5 py-3">
        <button
          onClick={onClose}
          className="w-full rounded-xl bg-[#e2a33d] py-2.5 text-sm font-semibold text-[#11181c] transition-opacity hover:opacity-90"
        >
          Done
        </button>
      </div>
    </div>
  );
}

function SwatchGroup({
  label,
  colors,
  value,
  onSelect,
}: {
  label: string;
  colors: string[];
  value: string;
  onSelect: (c: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-[#b5c2c7]">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {colors.map((c) => (
          <button
            key={c}
            onClick={() => onSelect(c)}
            aria-label={`Color ${c}`}
            className={`h-6 w-6 rounded-full border-2 transition-transform ${
              value.toLowerCase() === c.toLowerCase()
                ? 'scale-110 border-[#f5f2ea]'
                : 'border-white/20 hover:scale-105'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
    </div>
  );
}
