export const PALETTE = [
  { key: 'emerald', hex: '#0f8a65', label: 'Emerald' },
  { key: 'blue', hex: '#3b82f6', label: 'Blue' },
  { key: 'amber', hex: '#f59e0b', label: 'Amber' },
  { key: 'violet', hex: '#8b5cf6', label: 'Violet' },
  { key: 'pink', hex: '#ec4899', label: 'Pink' },
  { key: 'cyan', hex: '#06b6d4', label: 'Cyan' },
  { key: 'slate', hex: '#64748b', label: 'Slate' },
  { key: 'brown', hex: '#a16207', label: 'Brown' },
  { key: 'rose', hex: '#f43f5e', label: 'Rose' },
  { key: 'teal', hex: '#14b8a6', label: 'Teal' },
  { key: 'sky', hex: '#0ea5e9', label: 'Sky' },
  { key: 'indigo', hex: '#6366f1', label: 'Indigo' },
  { key: 'red', hex: '#ef4444', label: 'Red' },
  { key: 'lime', hex: '#84cc16', label: 'Lime' },
  { key: 'orange', hex: '#f97316', label: 'Orange' },
  { key: 'gray', hex: '#9ca3af', label: 'Gray' },
];

const BY_HEX = new Map(PALETTE.map((color) => [color.hex.toLowerCase(), color]));
const BY_KEY = new Map(PALETTE.map((color) => [color.key, color]));

export function colorKey(hex) {
  return BY_HEX.get(String(hex || '').toLowerCase())?.key || 'gray';
}

export function colorClass(hex) {
  return `c-${colorKey(hex)}`;
}

export function colorHex(key) {
  return BY_KEY.get(String(key || '').toLowerCase())?.hex || BY_HEX.get('#9ca3af').hex;
}

export function isValidColor(hex) {
  return BY_HEX.has(String(hex || '').toLowerCase());
}
