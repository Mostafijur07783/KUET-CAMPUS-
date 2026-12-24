export type DepartmentCode = 'CSE' | 'EEE' | 'ME' | 'CE' | 'ECE' | 'ARCH' | 'LE' | 'URP' | 'MTE';

export type OutfitStyle = 'tee' | 'hoodie' | 'panjabi' | 'flannel' | 'jacket' | 'polo';
export type HairStyle = 'short' | 'wavy' | 'long' | 'bun' | 'curly' | 'hijab' | 'cap';

export interface AvatarConfig {
  name: string;
  department: DepartmentCode;
  batch: string;
  skinTone: string;
  hairStyle: HairStyle;
  hairColor: string;
  outfitStyle: OutfitStyle;
  topColor: string;
  accentColor: string;
  bottomColor: string;
  shoeColor: string;
  hasBackpack: boolean;
  backpackColor: string;
  hasGlasses: boolean;
  hasHeadphones: boolean;
  hasLanyard: boolean;
  heightScale: number;
}

export interface PlayerNetState {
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
  avatar: AvatarConfig;
  completedQuests: number;
  gearsCollected: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderDept: string;
  text: string;
  timestamp: number;
  isSystem?: boolean;
}

export type TimeOfDay = 'morning' | 'day' | 'sunset' | 'night';
export type CameraMode = 'follow' | 'shoulder' | 'aerial';

export type BuildingKind =
  | 'admin'
  | 'academic'
  | 'academic_modern'
  | 'library'
  | 'auditorium'
  | 'swc'
  | 'cafeteria'
  | 'mosque'
  | 'medical'
  | 'hall'
  | 'workshop';

export interface CampusBuildingDef {
  id: string;
  name: string;
  shortName: string;
  kind: BuildingKind;
  category: 'academic' | 'admin' | 'hall' | 'amenity' | 'heritage';
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  floors: number;
  rotation?: number;
  wingStyle?: 'bar' | 'u_courtyard' | 'l_shape' | 'double';
  brickColor?: number;
  trimColor?: number;
  accentColor?: number;
  description: string;
  lat: number;
  lon: number;
}

export interface CampusLandmarkDef {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  lat: number;
  lon: number;
  description: string;
  category: 'monument' | 'gate' | 'nature' | 'sports';
}

export interface WaterBodyDef {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  rotation?: number;
  hasLotus?: boolean;
  hasGhat?: 'south' | 'east' | 'west' | 'north';
}

export interface RoadSegmentDef {
  id: string;
  name: string;
  points: [number, number][];
  width: number;
  isWalkway?: boolean;
}

export interface ColliderBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export type PuzzleType =
  | 'inscription_cipher'
  | 'logic_gates'
  | 'optical_relay'
  | 'lotus_harmonics'
  | 'power_balance'
  | 'heritage_relay';

export interface QuestDef {
  id: string;
  order: number;
  title: string;
  locationId: string;
  locationName: string;
  departmentTag: string;
  x: number;
  z: number;
  xpReward: number;
  puzzleType: PuzzleType;
  brief: string;
  hint: string;
  relayTargets?: Array<{ id: string; label: string; x: number; z: number }>;
}

export interface CollectibleGearDef {
  id: string;
  x: number;
  z: number;
  label: string;
}

export interface ActivePrompt {
  id: string;
  label: string;
  sublabel: string;
  kind: 'quest' | 'relay' | 'bus' | 'info';
  questId?: string;
  relayTargetId?: string;
  busId?: string;
}

export const DEFAULT_AVATAR: AvatarConfig = {
  name: 'Tanvir',
  department: 'CSE',
  batch: "'22",
  skinTone: '#c89268',
  hairStyle: 'wavy',
  hairColor: '#1b1715',
  outfitStyle: 'hoodie',
  topColor: '#1e4d4f',
  accentColor: '#e2a33d',
  bottomColor: '#252e3a',
  shoeColor: '#ece9e1',
  hasBackpack: true,
  backpackColor: '#8d3e2d',
  hasGlasses: false,
  hasHeadphones: false,
  hasLanyard: true,
  heightScale: 1.0,
};

export const AVATAR_STORAGE_KEY = 'kuet_odyssey_avatar_v1';
export const PROGRESS_STORAGE_KEY = 'kuet_odyssey_progress_v1';
