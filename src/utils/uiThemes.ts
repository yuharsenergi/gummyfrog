export type UiThemePresetId =
  | 'obsidian'
  | 'midnight'
  | 'forest'
  | 'paper'
  | 'linen'
  | 'mist';

export type AccentColorId =
  | 'teal'
  | 'indigo'
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'violet';

export interface UiThemePreset {
  id: UiThemePresetId;
  name: string;
  mode: 'dark' | 'light';
  description: string;
  swatches: [string, string, string];
  vars: Record<string, string>;
}

export interface AccentColorPreset {
  id: AccentColorId;
  name: string;
  swatch: string;
  vars: Record<string, string>;
}

export const UI_THEME_PRESETS: UiThemePreset[] = [
  // Dark Presets
  {
    id: 'obsidian',
    name: 'Obsidian Ink',
    mode: 'dark',
    description: 'Neutral dark slate inspired by Insomnia',
    swatches: ['#0d1117', '#161b22', '#e6edf3'],
    vars: {
      '--color-slate-950': '#0d1117',
      '--color-slate-900': '#161b22',
      '--color-slate-800': '#252d3a',
      '--color-slate-700': '#344054',
      '--app-paper': '#161b22',
      '--app-grid-bg': '#0b1017',
      '--app-grid-dot': '#1e2736',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight Code',
    mode: 'dark',
    description: 'Warm charcoal inspired by Postman Dark',
    swatches: ['#1d1b18', '#26231f', '#f5f0e8'],
    vars: {
      '--color-slate-950': '#181614',
      '--color-slate-900': '#23201c',
      '--color-slate-800': '#332f29',
      '--color-slate-700': '#464038',
      '--app-paper': '#23201c',
      '--app-grid-bg': '#151311',
      '--app-grid-dot': '#2e2a24',
    },
  },
  {
    id: 'forest',
    name: 'Forest Night',
    mode: 'dark',
    description: 'Soft charcoal green for low eye strain',
    swatches: ['#101814', '#16221c', '#e6f0ea'],
    vars: {
      '--color-slate-950': '#0f1713',
      '--color-slate-900': '#16221c',
      '--color-slate-800': '#24352c',
      '--color-slate-700': '#334a3e',
      '--app-paper': '#16221c',
      '--app-grid-bg': '#0d1410',
      '--app-grid-dot': '#203028',
    },
  },
  // Light Presets
  {
    id: 'paper',
    name: 'Crisp Paper',
    mode: 'light',
    description: 'Crisp high-contrast white for daylight',
    swatches: ['#ffffff', '#f8fafc', '#0f172a'],
    vars: {
      '--color-slate-50': '#f8fafc',
      '--color-slate-100': '#f1f5f9',
      '--color-slate-200': '#e2e8f0',
      '--app-paper': '#ffffff',
      '--app-grid-bg': '#f4f6f8',
      '--app-grid-dot': '#cbd5e1',
    },
  },
  {
    id: 'linen',
    name: 'Warm Linen',
    mode: 'light',
    description: 'Subtle warm parchment for comfortable reading',
    swatches: ['#fcfaf5', '#f3ede1', '#2f2920'],
    vars: {
      '--color-slate-50': '#f6f1e7',
      '--color-slate-100': '#ede6d8',
      '--color-slate-200': '#ded5c5',
      '--app-paper': '#fcfaf5',
      '--app-grid-bg': '#f4efe4',
      '--app-grid-dot': '#cfc4b0',
    },
  },
  {
    id: 'mist',
    name: 'Cloud Mist',
    mode: 'light',
    description: 'Cool soft gray for long sessions',
    swatches: ['#f6f8fb', '#edf2f7', '#1e293b'],
    vars: {
      '--color-slate-50': '#edf2f7',
      '--color-slate-100': '#e4ebf3',
      '--color-slate-200': '#d0dae6',
      '--app-paper': '#f6f8fb',
      '--app-grid-bg': '#e9eff6',
      '--app-grid-dot': '#bfccd9',
    },
  },
];

export const ACCENT_COLORS: AccentColorPreset[] = [
  {
    id: 'teal',
    name: 'Teal',
    swatch: '#0f766e',
    vars: {
      '--accent-main': '#0f766e',
      '--accent-hover': '#115e59',
      '--accent-bright': '#2dd4bf',
      '--color-teal-50': '#f0fdfa',
      '--color-teal-100': '#ccfbf1',
      '--color-teal-200': '#99f6e4',
      '--color-teal-300': '#5eead4',
      '--color-teal-400': '#2dd4bf',
      '--color-teal-500': '#14b8a6',
      '--color-teal-600': '#0d9488',
      '--color-teal-700': '#0f766e',
      '--color-teal-800': '#115e59',
      '--color-teal-900': '#134e4a',
      '--color-teal-950': '#042f2e',
    },
  },
  {
    id: 'indigo',
    name: 'Indigo',
    swatch: '#6366f1',
    vars: {
      '--accent-main': '#4f46e5',
      '--accent-hover': '#4338ca',
      '--accent-bright': '#818cf8',
      '--color-teal-50': '#eef2ff',
      '--color-teal-100': '#e0e7ff',
      '--color-teal-200': '#c7d2fe',
      '--color-teal-300': '#a5b4fc',
      '--color-teal-400': '#818cf8',
      '--color-teal-500': '#6366f1',
      '--color-teal-600': '#4f46e5',
      '--color-teal-700': '#4338ca',
      '--color-teal-800': '#3730a3',
      '--color-teal-900': '#312e81',
      '--color-teal-950': '#1e1b4b',
    },
  },
  {
    id: 'cobalt',
    name: 'Cobalt',
    swatch: '#2563eb',
    vars: {
      '--accent-main': '#2563eb',
      '--accent-hover': '#1d4ed8',
      '--accent-bright': '#60a5fa',
      '--color-teal-50': '#eff6ff',
      '--color-teal-100': '#dbeafe',
      '--color-teal-200': '#bfdbfe',
      '--color-teal-300': '#93c5fd',
      '--color-teal-400': '#60a5fa',
      '--color-teal-500': '#3b82f6',
      '--color-teal-600': '#2563eb',
      '--color-teal-700': '#1d4ed8',
      '--color-teal-800': '#1e40af',
      '--color-teal-900': '#1e3a8a',
      '--color-teal-950': '#172554',
    },
  },
  {
    id: 'emerald',
    name: 'Emerald',
    swatch: '#10b981',
    vars: {
      '--accent-main': '#059669',
      '--accent-hover': '#047857',
      '--accent-bright': '#34d399',
      '--color-teal-50': '#ecfdf5',
      '--color-teal-100': '#d1fae5',
      '--color-teal-200': '#a7f3d0',
      '--color-teal-300': '#6ee7b7',
      '--color-teal-400': '#34d399',
      '--color-teal-500': '#10b981',
      '--color-teal-600': '#059669',
      '--color-teal-700': '#047857',
      '--color-teal-800': '#065f46',
      '--color-teal-900': '#064e3b',
      '--color-teal-950': '#022c22',
    },
  },
  {
    id: 'amber',
    name: 'Amber',
    swatch: '#f59e0b',
    vars: {
      '--accent-main': '#d97706',
      '--accent-hover': '#b45309',
      '--accent-bright': '#fbbf24',
      '--color-teal-50': '#fffbeb',
      '--color-teal-100': '#fef3c7',
      '--color-teal-200': '#fde68a',
      '--color-teal-300': '#fcd34d',
      '--color-teal-400': '#fbbf24',
      '--color-teal-500': '#f59e0b',
      '--color-teal-600': '#d97706',
      '--color-teal-700': '#b45309',
      '--color-teal-800': '#92400e',
      '--color-teal-900': '#78350f',
      '--color-teal-950': '#451a03',
    },
  },
  {
    id: 'rose',
    name: 'Rose',
    swatch: '#f43f5e',
    vars: {
      '--accent-main': '#e11d48',
      '--accent-hover': '#be123c',
      '--accent-bright': '#fb7185',
      '--color-teal-50': '#fff1f2',
      '--color-teal-100': '#ffe4e6',
      '--color-teal-200': '#fecdd3',
      '--color-teal-300': '#fda4af',
      '--color-teal-400': '#fb7185',
      '--color-teal-500': '#f43f5e',
      '--color-teal-600': '#e11d48',
      '--color-teal-700': '#be123c',
      '--color-teal-800': '#9f1239',
      '--color-teal-900': '#881337',
      '--color-teal-950': '#4c0519',
    },
  },
  {
    id: 'violet',
    name: 'Violet',
    swatch: '#8b5cf6',
    vars: {
      '--accent-main': '#7c3aed',
      '--accent-hover': '#6d28d9',
      '--accent-bright': '#a78bfa',
      '--color-teal-50': '#f5f3ff',
      '--color-teal-100': '#ede9fe',
      '--color-teal-200': '#ddd6fe',
      '--color-teal-300': '#c4b5fd',
      '--color-teal-400': '#a78bfa',
      '--color-teal-500': '#8b5cf6',
      '--color-teal-600': '#7c3aed',
      '--color-teal-700': '#6d28d9',
      '--color-teal-800': '#5b21b6',
      '--color-teal-900': '#4c1d95',
      '--color-teal-950': '#2e1065',
    },
  },
];

const MANAGED_CSS_VARS = [
  '--color-slate-50',
  '--color-slate-100',
  '--color-slate-200',
  '--color-slate-700',
  '--color-slate-800',
  '--color-slate-900',
  '--color-slate-950',
  '--app-paper',
  '--app-grid-bg',
  '--app-grid-dot',
];

export function getUiThemePreset(id: string | undefined): UiThemePreset {
  return UI_THEME_PRESETS.find((p) => p.id === id) ?? UI_THEME_PRESETS.find((p) => p.id === 'paper')!;
}

export function getAccentColorPreset(id: string | undefined): AccentColorPreset {
  return ACCENT_COLORS.find((a) => a.id === id) ?? ACCENT_COLORS[0];
}

export function isUiThemePresetId(val: unknown): val is UiThemePresetId {
  return typeof val === 'string' && UI_THEME_PRESETS.some((p) => p.id === val);
}

export function isAccentColorId(val: unknown): val is AccentColorId {
  return typeof val === 'string' && ACCENT_COLORS.some((a) => a.id === val);
}

export function applyUiThemeToRoot(presetId: UiThemePresetId, accentId: AccentColorId): void {
  const root = document.documentElement;
  const preset = getUiThemePreset(presetId);
  const accent = getAccentColorPreset(accentId);

  if (preset.mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  root.dataset.uiPreset = preset.id;
  root.dataset.accent = accent.id;

  // Clear previously applied preset vars before applying new ones
  for (const key of MANAGED_CSS_VARS) {
    root.style.removeProperty(key);
  }
  for (const [k, v] of Object.entries(preset.vars)) {
    root.style.setProperty(k, v);
  }
  for (const [k, v] of Object.entries(accent.vars)) {
    root.style.setProperty(k, v);
  }
}
