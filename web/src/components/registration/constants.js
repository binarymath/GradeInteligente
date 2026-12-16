import { Sun, Sunset, Moon, Layers } from 'lucide-react';
import { COLORS, DAYS } from '../../utils';
import { classifySlotShift, computeSlotShift } from '../../utils/time';

export const SHIFTS = [
  {
    value: 'Manhã',
    shortLabel: 'Manhã',
    Icon: Sun,
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    activeClass: 'bg-amber-600 text-white border-amber-600 shadow-sm',
    headerBg: 'bg-amber-50/70 text-amber-800 border-amber-200/80',
  },
  {
    value: 'Tarde',
    shortLabel: 'Tarde',
    Icon: Sunset,
    badgeClass: 'bg-orange-50 text-orange-700 border-orange-200',
    activeClass: 'bg-orange-600 text-white border-orange-600 shadow-sm',
    headerBg: 'bg-orange-50/70 text-orange-800 border-orange-200/80',
  },
  {
    value: 'Noite',
    shortLabel: 'Noite',
    Icon: Moon,
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm',
    headerBg: 'bg-indigo-50/70 text-indigo-800 border-indigo-200/80',
  },
  {
    value: 'Integral (Manhã e Tarde)',
    shortLabel: 'Integral (M+T)',
    Icon: Layers,
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm',
    headerBg: 'bg-emerald-50/70 text-emerald-800 border-emerald-200/80',
  },
  {
    value: 'Integral (Tarde e Noite)',
    shortLabel: 'Integral (T+N)',
    Icon: Layers,
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
    activeClass: 'bg-violet-600 text-white border-violet-600 shadow-sm',
    headerBg: 'bg-violet-50/70 text-violet-800 border-violet-200/80',
  },
];

export const SHIFT_VALUES = SHIFTS.map((s) => s.value);

export const getShiftMeta = (shiftValue) => {
  return (
    SHIFTS.find((s) => s.value === shiftValue) || {
      value: shiftValue || 'Sem turno',
      shortLabel: shiftValue || 'Sem turno',
      Icon: Layers,
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      activeClass: 'bg-slate-700 text-white border-slate-700 shadow-sm',
      headerBg: 'bg-slate-100 text-slate-700 border-slate-200',
    }
  );
};

// Cores sólidas para barra de acento e seletor de cor correspondendo 1:1 a COLORS em utils.js
export const SUBJECT_COLOR_META = [
  { name: 'Esmeralda', bar: 'bg-emerald-500', swatch: 'bg-emerald-500', ring: 'ring-emerald-400' },
  { name: 'Azul', bar: 'bg-blue-500', swatch: 'bg-blue-500', ring: 'ring-blue-400' },
  { name: 'Índigo', bar: 'bg-indigo-500', swatch: 'bg-indigo-500', ring: 'ring-indigo-400' },
  { name: 'Violeta', bar: 'bg-violet-500', swatch: 'bg-violet-500', ring: 'ring-violet-400' },
  { name: 'Fúcsia', bar: 'bg-fuchsia-500', swatch: 'bg-fuchsia-500', ring: 'ring-fuchsia-400' },
  { name: 'Rosa', bar: 'bg-rose-500', swatch: 'bg-rose-500', ring: 'ring-rose-400' },
  { name: 'Laranja', bar: 'bg-orange-500', swatch: 'bg-orange-500', ring: 'ring-orange-400' },
  { name: 'Âmbar', bar: 'bg-amber-500', swatch: 'bg-amber-500', ring: 'ring-amber-400' },
];

export const getSafeSubjectColor = (colorIndex) => {
  const idx =
    typeof colorIndex === 'number' && colorIndex >= 0 && colorIndex < COLORS.length
      ? colorIndex
      : 0;
  return {
    ...COLORS[idx],
    ...SUBJECT_COLOR_META[idx],
    index: idx,
  };
};

const AVATAR_PALETTES = [
  'bg-indigo-100 text-indigo-700 border-indigo-200',
  'bg-blue-100 text-blue-700 border-blue-200',
  'bg-emerald-100 text-emerald-700 border-emerald-200',
  'bg-violet-100 text-violet-700 border-violet-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-rose-100 text-rose-700 border-rose-200',
  'bg-cyan-100 text-cyan-800 border-cyan-200',
  'bg-teal-100 text-teal-800 border-teal-200',
];

export const getTeacherAvatar = (name = '') => {
  const clean = name.trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : clean.slice(0, 2).toUpperCase() || '?';

  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = clean.charCodeAt(i) + ((hash << 5) - hash);
  }
  const paletteClass = AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length];
  return { initials, paletteClass };
};

/**
 * Filtra os slots compatíveis com os turnos de um professor/matéria,
 * preservando `originalIndex` para manter integridade das chaves `${day}-${idx}`.
 */
export const getCompatibleSlotsForEntityShifts = (allSlots = [], shifts = []) => {
  const hasShifts = Array.isArray(shifts) && shifts.length > 0;
  const shiftSet = new Set(shifts || []);

  return allSlots.filter((slot) => {
    if (!hasShifts) return true;
    if (slot.shift && slot.shift.startsWith('Integral')) {
      return shiftSet.has(slot.shift);
    }
    const label = slot.shift || classifySlotShift(slot.start);
    return shiftSet.has(label);
  });
};

/**
 * Filtra os slots compatíveis com o turno de uma turma.
 */
export const getCompatibleSlotsForClassShift = (timeSlots = [], selectedShift) => {
  return (timeSlots || []).filter((slot) => {
    const slotShift = computeSlotShift(slot);
    if (selectedShift === 'Integral (Manhã e Tarde)') {
      return (
        slotShift === 'Manhã' ||
        slotShift === 'Tarde' ||
        slotShift === 'Integral (Manhã e Tarde)'
      );
    }
    if (selectedShift === 'Integral (Tarde e Noite)') {
      return (
        slotShift === 'Tarde' ||
        slotShift === 'Noite' ||
        slotShift === 'Integral (Tarde e Noite)'
      );
    }
    return slotShift === selectedShift;
  });
};

/**
 * Calcula resumo semanal real de horários ativos para uma turma.
 */
export const getClassWeeklySummary = (cls, timeSlots = []) => {
  const slotById = new Map((timeSlots || []).map((s) => [s.id, s]));
  const dayCounts = DAYS.map((_, dayIdx) => {
    if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
      const ids = cls.activeSlotsByDay[dayIdx] || [];
      return Array.isArray(ids) ? ids.length : 0;
    }
    if (Array.isArray(cls.activeSlots) && cls.activeSlots.length > 0) {
      return cls.activeSlots.length;
    }
    return 0;
  });

  const dayLessonCounts = DAYS.map((_, dayIdx) => {
    let ids = [];
    if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
      ids = cls.activeSlotsByDay[dayIdx] || [];
    } else if (Array.isArray(cls.activeSlots) && cls.activeSlots.length > 0) {
      ids = cls.activeSlots;
    }
    return ids.filter((id) => {
      const slot = slotById.get(id);
      return !slot || slot.type === 'aula';
    }).length;
  });

  const totalSlots = dayCounts.reduce((acc, n) => acc + n, 0);
  const totalLessonSlots = dayLessonCounts.reduce((acc, n) => acc + n, 0);

  return {
    dayCounts,
    dayLessonCounts,
    totalSlots,
    totalLessonSlots,
    hasActiveSlots: totalSlots > 0,
  };
};

/**
 * Resume os bloqueios (H. Extra Classe) de um professor por dia da semana.
 */
export const getTeacherUnavailableSummary = (teacher) => {
  const unavailable = Array.isArray(teacher?.unavailable) ? teacher.unavailable : [];
  const byDay = {};
  DAYS.forEach((d) => {
    byDay[d] = 0;
  });

  unavailable.forEach((key) => {
    if (typeof key !== 'string') return;
    const [day] = key.split('-');
    if (byDay[day] !== undefined) {
      byDay[day] += 1;
    }
  });

  const blockedDays = DAYS.filter((d) => byDay[d] > 0).map((d) => ({
    day: d,
    short: d.substring(0, 3).toUpperCase(),
    count: byDay[d],
  }));

  return {
    totalBlocked: unavailable.length,
    byDay,
    blockedDays,
  };
};
