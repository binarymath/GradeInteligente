import { Sun, Sunset, Moon, Layers, Coffee, Utensils, Clock } from 'lucide-react';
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
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    activeClass: 'bg-sky-600 text-white border-sky-600 shadow-sm',
    headerBg: 'bg-sky-50/70 text-sky-800 border-sky-200/80',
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
  { name: 'Celeste', bar: 'bg-sky-500', swatch: 'bg-sky-500', ring: 'ring-sky-400' },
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
  'bg-sky-100 text-sky-700 border-sky-200',
  'bg-violet-100 text-violet-700 border-violet-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-rose-100 text-rose-700 border-rose-200',
  'bg-purple-100 text-purple-800 border-purple-200',
  'bg-fuchsia-100 text-fuchsia-700 border-fuchsia-200',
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
 * Metadados visuais (rótulo, ícone e cor) para horários não-aula
 * (intervalos, almoço, jantar ou outros tipos cadastrados).
 */
export const getBreakSlotMeta = (type = '') => {
  const normalized = String(type).toLowerCase().trim();
  if (normalized === 'intervalo') {
    return {
      label: 'Intervalo',
      Icon: Coffee,
      badgeClass: 'bg-orange-50 text-orange-700 border-orange-200/80',
    };
  }
  if (normalized === 'almoco' || normalized === 'almoço') {
    return {
      label: 'Almoço',
      Icon: Utensils,
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/80',
    };
  }
  if (normalized === 'jantar') {
    return {
      label: 'Jantar',
      Icon: Utensils,
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
    };
  }
  const fallbackLabel = type
    ? String(type).charAt(0).toUpperCase() + String(type).slice(1)
    : 'Pausa';
  return {
    label: fallbackLabel,
    Icon: Clock,
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  };
};

/**
 * Retorna os horários não-aula (intervalo, almoço, jantar, etc.) associados à turma.
 * - Prioriza pausas explicitamente marcadas em `activeSlotsByDay` / `activeSlots`.
 * - Caso nenhuma pausa tenha sido marcada individualmente (ex.: após importar planilha ou
 *   usar "Marcar todas as aulas"), exibe as pausas configuradas para o turno da turma.
 */
export const getClassBreakSlots = (cls, timeSlots = []) => {
  if (!cls || !Array.isArray(timeSlots) || timeSlots.length === 0) return [];

  const slotById = new Map(timeSlots.map((s) => [s.id, s]));
  const explicitDaysBySlotId = new Map();
  const activeLessonShifts = new Set();
  const classActiveDays = new Set();

  if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
    DAYS.forEach((_, dayIdx) => {
      const ids = cls.activeSlotsByDay[dayIdx] || [];
      if (!Array.isArray(ids) || ids.length === 0) return;
      ids.forEach((id) => {
        const slot = slotById.get(id);
        if (!slot) return;
        if (slot.type === 'aula') {
          classActiveDays.add(dayIdx);
          activeLessonShifts.add(computeSlotShift(slot));
        } else if (slot.type) {
          if (!explicitDaysBySlotId.has(id)) explicitDaysBySlotId.set(id, []);
          explicitDaysBySlotId.get(id).push(dayIdx);
        }
      });
    });
  } else if (Array.isArray(cls.activeSlots) && cls.activeSlots.length > 0) {
    const allDays = DAYS.map((_, i) => i);
    cls.activeSlots.forEach((id) => {
      const slot = slotById.get(id);
      if (!slot) return;
      if (slot.type === 'aula') {
        allDays.forEach((d) => classActiveDays.add(d));
        activeLessonShifts.add(computeSlotShift(slot));
      } else if (slot.type) {
        explicitDaysBySlotId.set(id, allDays);
      }
    });
  }

  const dedupeSlots = (items) => {
    const seen = new Set();
    return items.filter((item) => {
      const key = `${item.type}|${item.start}|${item.end}|${(item.activeDays || []).join(',')}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  // 1. Se houver pausas explicitamente selecionadas na turma, respeita essa seleção
  if (explicitDaysBySlotId.size > 0) {
    const activeDayList = Array.from(classActiveDays).sort((a, b) => a - b);
    const explicit = timeSlots
      .filter((slot) => explicitDaysBySlotId.has(slot.id))
      .map((slot) => {
        const days = explicitDaysBySlotId.get(slot.id);
        const isSubsetOfActiveDays =
          activeDayList.length > 0
            ? activeDayList.some((d) => !days.includes(d))
            : days.length < DAYS.length;
        return {
          ...slot,
          activeDays: days,
          showDays: isSubsetOfActiveDays,
          isExplicit: true,
        };
      });
    return dedupeSlots(explicit);
  }

  // 2. Caso contrário, busca as pausas compatíveis com o turno da turma
  const compatibleBreaks = getCompatibleSlotsForClassShift(timeSlots, cls.shift).filter(
    (slot) => slot.type && slot.type !== 'aula'
  );
  if (compatibleBreaks.length === 0) return [];

  let scopedBreaks = compatibleBreaks;
  if (activeLessonShifts.size > 0) {
    const preferredShiftSet = new Set([...activeLessonShifts, cls.shift]);
    const matching = compatibleBreaks.filter((slot) =>
      preferredShiftSet.has(computeSlotShift(slot))
    );
    if (matching.length > 0) {
      scopedBreaks = matching;
    }
  }

  return dedupeSlots(
    scopedBreaks.map((slot) => ({
      ...slot,
      activeDays: null,
      showDays: false,
      isExplicit: false,
    }))
  );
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
