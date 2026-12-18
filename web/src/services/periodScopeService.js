import { DAYS } from '../utils';
import { classifySlotShift, computeSlotShift } from '../utils/time';
import { SHIFT_VALUES } from '../components/registration/constants';

export const SCOPE_ALL = 'Todos';

function toMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) {
    return null;
  }
  const [h, m] = timeStr.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

function normalizeTeacherName(name) {
  if (!name || typeof name !== 'string') return '';
  return name.trim().toLowerCase();
}

/**
 * Extrai de forma robusta { classId, dayStr, dayIdx, slotIdx } a partir de
 * uma chave de grade (`${classId}-${dayName}-${slotIdx}`) e/ou do objeto entry,
 * inclusive quando `classId` contém hífens.
 */
export function parseScheduleKey(key, entry = null) {
  let classId = entry?.classId || '';
  let dayIdx = Number.isInteger(entry?.dayIdx) ? entry.dayIdx : -1;
  let slotIdx = Number.isInteger(entry?.slotIdx) ? entry.slotIdx : Number.NaN;
  let dayStr = dayIdx >= 0 && dayIdx < DAYS.length ? DAYS[dayIdx] : '';

  if (typeof key === 'string' && key.includes('-')) {
    const parts = key.split('-');
    if (parts.length >= 3) {
      const slotCandidate = Number.parseInt(parts[parts.length - 1], 10);
      const dayCandidate = parts[parts.length - 2];
      const dayCandidateIdx = DAYS.indexOf(dayCandidate);
      const classCandidate = parts.slice(0, parts.length - 2).join('-');

      if (!classId && classCandidate) classId = classCandidate;
      if (dayIdx < 0 && dayCandidateIdx >= 0) {
        dayIdx = dayCandidateIdx;
        dayStr = dayCandidate;
      }
      if (Number.isNaN(slotIdx) && !Number.isNaN(slotCandidate)) {
        slotIdx = slotCandidate;
      }
    }
  }

  if ((dayIdx < 0 || Number.isNaN(slotIdx)) && typeof entry?.timeKey === 'string') {
    const tParts = entry.timeKey.split('-');
    if (tParts.length >= 2) {
      if (dayIdx < 0) {
        const dIdx = DAYS.indexOf(tParts[0]);
        if (dIdx >= 0) {
          dayIdx = dIdx;
          dayStr = tParts[0];
        }
      }
      if (Number.isNaN(slotIdx)) {
        const sIdx = Number.parseInt(tParts[1], 10);
        if (!Number.isNaN(sIdx)) slotIdx = sIdx;
      }
    }
  }

  return {
    classId,
    dayStr: dayStr || (dayIdx >= 0 && dayIdx < DAYS.length ? DAYS[dayIdx] : ''),
    dayIdx,
    slotIdx,
  };
}

/**
 * Retorna o turno/período de uma turma.
 * Caso `cls.shift` não esteja preenchido (dados legados), infere a partir dos horários ativos.
 */
export function getClassShift(cls, timeSlots = []) {
  if (cls?.shift && typeof cls.shift === 'string' && cls.shift.trim()) {
    return cls.shift.trim();
  }

  const slotById = new Map((timeSlots || []).map((s, idx) => [String(s.id ?? idx), s]));
  const activeIds = new Set();

  if (cls?.activeSlotsByDay && typeof cls.activeSlotsByDay === 'object') {
    Object.values(cls.activeSlotsByDay).forEach((arr) => {
      if (Array.isArray(arr)) {
        arr.forEach((id) => activeIds.add(String(id)));
      }
    });
  } else if (Array.isArray(cls?.activeSlots)) {
    cls.activeSlots.forEach((id) => activeIds.add(String(id)));
  }

  const shiftsFound = new Set();
  activeIds.forEach((id) => {
    const slot = slotById.get(id) || timeSlots[Number(id)];
    if (slot) {
      shiftsFound.add(computeSlotShift(slot));
    }
  });

  if (shiftsFound.size === 1) {
    return Array.from(shiftsFound)[0];
  }
  if (shiftsFound.has('Integral (Manhã e Tarde)') || (shiftsFound.has('Manhã') && shiftsFound.has('Tarde'))) {
    return 'Integral (Manhã e Tarde)';
  }
  if (shiftsFound.has('Integral (Tarde e Noite)') || (shiftsFound.has('Tarde') && shiftsFound.has('Noite'))) {
    return 'Integral (Tarde e Noite)';
  }
  return 'Manhã';
}

/**
 * Verifica se um slot de horário é compatível com o período/escopo informado.
 */
export function isSlotCompatibleWithScope(slot, scopeShift) {
  if (!slot) return false;
  if (!scopeShift || scopeShift === SCOPE_ALL) return true;

  const slotShift = slot.shift || classifySlotShift(slot.start || '08:00');
  if (scopeShift === 'Integral (Manhã e Tarde)') {
    return (
      slotShift === 'Manhã' ||
      slotShift === 'Tarde' ||
      slotShift === 'Integral (Manhã e Tarde)'
    );
  }
  if (scopeShift === 'Integral (Tarde e Noite)') {
    return (
      slotShift === 'Tarde' ||
      slotShift === 'Noite' ||
      slotShift === 'Integral (Tarde e Noite)'
    );
  }
  return slotShift === scopeShift;
}

/**
 * Resume os períodos/turnos existentes nas turmas cadastradas, com contagem
 * de turmas, aulas atribuídas e aulas já alocadas na grade.
 */
export function getAvailablePeriodsSummary(data = {}) {
  const classes = data.classes || [];
  const activities = data.activities || [];
  const timeSlots = data.timeSlots || [];
  const schedule = data.schedule || {};

  const classShiftMap = new Map();
  const buckets = new Map();

  const ensureBucket = (shift) => {
    if (!buckets.has(shift)) {
      buckets.set(shift, {
        shift,
        classCount: 0,
        expectedLessons: 0,
        allocatedLessons: 0,
        hasSchedule: false,
        isComplete: false,
      });
    }
    return buckets.get(shift);
  };

  classes.forEach((cls) => {
    const shift = getClassShift(cls, timeSlots);
    classShiftMap.set(cls.id, shift);
    ensureBucket(shift).classCount += 1;
  });

  let totalExpected = 0;
  activities.forEach((act) => {
    const qty = Number(act?.quantity) || 0;
    if (qty <= 0) return;
    totalExpected += qty;
    const shift = classShiftMap.get(act.classId);
    if (shift && buckets.has(shift)) {
      buckets.get(shift).expectedLessons += qty;
    }
  });

  let totalAllocated = 0;
  Object.entries(schedule).forEach(([key, entry]) => {
    if (!entry) return;
    totalAllocated += 1;
    const { classId } = parseScheduleKey(key, entry);
    const shift = classShiftMap.get(classId);
    if (shift && buckets.has(shift)) {
      buckets.get(shift).allocatedLessons += 1;
    }
  });

  const knownOrder = new Map(SHIFT_VALUES.map((val, idx) => [val, idx]));
  const periods = Array.from(buckets.values())
    .map((b) => ({
      ...b,
      hasSchedule: b.allocatedLessons > 0,
      isComplete: b.expectedLessons > 0 && b.allocatedLessons >= b.expectedLessons,
    }))
    .sort((a, b) => {
      const orderA = knownOrder.has(a.shift) ? knownOrder.get(a.shift) : 999;
      const orderB = knownOrder.has(b.shift) ? knownOrder.get(b.shift) : 999;
      if (orderA !== orderB) return orderA - orderB;
      return a.shift.localeCompare(b.shift);
    });

  return {
    total: {
      shift: SCOPE_ALL,
      classCount: classes.length,
      expectedLessons: totalExpected,
      allocatedLessons: totalAllocated,
      hasSchedule: totalAllocated > 0,
      isComplete: totalExpected > 0 && totalAllocated >= totalExpected,
    },
    periods,
  };
}

/**
 * Separa turmas e entradas da grade entre o período alvo e os demais períodos preservados.
 */
export function splitScheduleByScope(data = {}, scopeShift = SCOPE_ALL) {
  const classes = data.classes || [];
  const timeSlots = data.timeSlots || [];
  const schedule = data.schedule || {};

  if (!scopeShift || scopeShift === SCOPE_ALL) {
    return {
      isScoped: false,
      scopeShift: SCOPE_ALL,
      targetClasses: classes,
      targetClassIds: new Set(classes.map((c) => c.id)),
      targetSchedule: { ...schedule },
      preservedSchedule: {},
    };
  }

  const targetClasses = classes.filter(
    (cls) => getClassShift(cls, timeSlots) === scopeShift
  );
  const targetClassIds = new Set(targetClasses.map((c) => c.id));

  const targetSchedule = {};
  const preservedSchedule = {};

  Object.entries(schedule).forEach(([key, entry]) => {
    if (!entry) return;
    const { classId } = parseScheduleKey(key, entry);
    if (targetClassIds.has(classId)) {
      targetSchedule[key] = entry;
    } else {
      preservedSchedule[key] = entry;
    }
  });

  return {
    isScoped: true,
    scopeShift,
    targetClasses,
    targetClassIds,
    targetSchedule,
    preservedSchedule,
  };
}

/**
 * Mapeia os slots que cada slotIdx sobrepõe no relógio (incluindo ele mesmo).
 */
function buildOverlappingSlotMap(timeSlots = []) {
  const overlapMap = new Map();

  for (let i = 0; i < timeSlots.length; i++) {
    const overlapping = new Set([i]);
    const si = timeSlots[i];
    const startI = toMinutes(si?.start);
    const endI = toMinutes(si?.end);

    if (startI !== null && endI !== null) {
      for (let j = 0; j < timeSlots.length; j++) {
        if (i === j) continue;
        const sj = timeSlots[j];
        const startJ = toMinutes(sj?.start);
        const endJ = toMinutes(sj?.end);
        if (startJ !== null && endJ !== null && startI < endJ && endI > startJ) {
          overlapping.add(j);
        }
      }
    }

    overlapMap.set(i, Array.from(overlapping));
  }

  return overlapMap;
}

/**
 * Calcula todos os horários (`${day}-${slotIdx}`) que devem ser bloqueados para
 * cada professor devido às aulas já alocadas em OUTROS períodos preservados.
 * Considera:
 * - Mesmo teacherId
 * - Professores diferentes com o mesmo nome normalizado
 * - Mesmo slotIdx e qualquer outro slotIdx que sobreponha o horário real no relógio
 */
export function computeExternalTeacherBlockedSlots(
  preservedSchedule = {},
  teachers = [],
  timeSlots = []
) {
  const teacherById = new Map((teachers || []).map((t) => [t.id, t]));
  const teacherIdsByName = new Map();

  (teachers || []).forEach((t) => {
    const norm = normalizeTeacherName(t?.name);
    if (!norm) return;
    if (!teacherIdsByName.has(norm)) {
      teacherIdsByName.set(norm, new Set());
    }
    teacherIdsByName.get(norm).add(t.id);
  });

  const overlapMap = buildOverlappingSlotMap(timeSlots);
  const blockedByTeacherId = new Map();

  const addBlockedKey = (teacherId, timeKey) => {
    if (!blockedByTeacherId.has(teacherId)) {
      blockedByTeacherId.set(teacherId, new Set());
    }
    blockedByTeacherId.get(teacherId).add(timeKey);
  };

  Object.entries(preservedSchedule || {}).forEach(([key, entry]) => {
    if (!entry?.teacherId) return;
    const { dayIdx, dayStr, slotIdx } = parseScheduleKey(key, entry);
    if (dayIdx < 0 || !dayStr || Number.isNaN(slotIdx)) return;

    const affectedTeacherIds = new Set([entry.teacherId]);
    const teacherObj = teacherById.get(entry.teacherId);
    const normName = normalizeTeacherName(teacherObj?.name);
    if (normName && teacherIdsByName.has(normName)) {
      teacherIdsByName.get(normName).forEach((id) => affectedTeacherIds.add(id));
    }

    const overlappingIndices = overlapMap.get(slotIdx) || [slotIdx];

    affectedTeacherIds.forEach((tid) => {
      overlappingIndices.forEach((idx) => {
        addBlockedKey(tid, `${dayStr}-${idx}`);
      });
    });
  });

  return blockedByTeacherId;
}

/**
 * Constrói uma cópia isolada de `data` focada no período escolhido (ou completa se `'Todos'`).
 * - Mantém `timeSlots` intacto para preservar os índices globais.
 * - Injeta bloqueios de professores ocupados em outros períodos em `teacher.unavailable`.
 * - Filtra `classes`, `activities` e `subjects[].synchronousConfigs` apenas para o período alvo.
 * - Não muta o objeto `data` original.
 */
export function buildScopedData(
  data = {},
  scopeShift = SCOPE_ALL,
  { includeTargetSchedule = false } = {}
) {
  const split = splitScheduleByScope(data, scopeShift);

  if (!split.isScoped) {
    return {
      ...split,
      scopedData: {
        ...data,
        schedule: includeTargetSchedule ? { ...(data.schedule || {}) } : {},
      },
      externalBlockedByTeacher: new Map(),
      externalBlockedSlotsCount: 0,
    };
  }

  const externalBlockedByTeacher = computeExternalTeacherBlockedSlots(
    split.preservedSchedule,
    data.teachers || [],
    data.timeSlots || []
  );

  let externalBlockedSlotsCount = 0;
  const scopedTeachers = (data.teachers || []).map((teacher) => {
    const existingUnavailable = Array.isArray(teacher.unavailable) ? teacher.unavailable : [];
    const extraBlocked = externalBlockedByTeacher.get(teacher.id);

    if (!extraBlocked || extraBlocked.size === 0) {
      return { ...teacher, unavailable: [...existingUnavailable] };
    }

    const merged = new Set(existingUnavailable);
    extraBlocked.forEach((timeKey) => {
      if (!merged.has(timeKey)) {
        externalBlockedSlotsCount += 1;
        merged.add(timeKey);
      }
    });

    return {
      ...teacher,
      unavailable: Array.from(merged),
    };
  });

  const scopedSubjects = (data.subjects || []).map((subject) => {
    if (!subject?.isSynchronous || !Array.isArray(subject.synchronousConfigs)) {
      return { ...subject };
    }

    const filteredConfigs = subject.synchronousConfigs
      .map((cfg) => {
        if (!cfg || !Array.isArray(cfg.classes)) return null;
        const keptClasses = cfg.classes.filter((cid) => split.targetClassIds.has(cid));
        if (keptClasses.length === 0) return null;
        return { ...cfg, classes: keptClasses };
      })
      .filter(Boolean);

    return {
      ...subject,
      isSynchronous: filteredConfigs.length > 0,
      synchronousConfigs: filteredConfigs,
    };
  });

  const scopedActivities = (data.activities || [])
    .filter((act) => split.targetClassIds.has(act.classId))
    .map((act) => ({ ...act }));

  const scopedData = {
    ...data,
    classes: split.targetClasses.map((cls) => ({ ...cls })),
    activities: scopedActivities,
    teachers: scopedTeachers,
    subjects: scopedSubjects,
    timeSlots: data.timeSlots || [],
    schedule: includeTargetSchedule ? { ...split.targetSchedule } : {},
  };

  return {
    ...split,
    scopedData,
    externalBlockedByTeacher,
    externalBlockedSlotsCount,
  };
}

/**
 * Mescla o novo agendamento do período alvo com o agendamento existente dos demais períodos.
 * Quando `scopeShift === 'Todos'`, substitui a grade inteira.
 */
export function mergeScopedSchedule(
  prevSchedule = {},
  newTargetSchedule = {},
  scopeShift = SCOPE_ALL,
  allClasses = [],
  timeSlots = []
) {
  if (!scopeShift || scopeShift === SCOPE_ALL) {
    return { ...(newTargetSchedule || {}) };
  }

  const { preservedSchedule } = splitScheduleByScope(
    { classes: allClasses, timeSlots, schedule: prevSchedule },
    scopeShift
  );

  return {
    ...preservedSchedule,
    ...(newTargetSchedule || {}),
  };
}

/**
 * Detecta conflitos de professor (por ID ou nome normalizado, incluindo sobreposição real de horário)
 * entre as aulas do período alvo (`targetSchedule`) e as aulas preservadas de outros períodos (`preservedSchedule`).
 */
export function findCrossPeriodConflicts(
  targetSchedule = {},
  preservedSchedule = {},
  data = {}
) {
  const teachers = data.teachers || [];
  const classes = data.classes || [];
  const subjects = data.subjects || [];
  const timeSlots = data.timeSlots || [];

  const teacherMap = new Map(teachers.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  const buildRecords = (sched) => {
    const records = [];
    Object.entries(sched || {}).forEach(([key, entry]) => {
      if (!entry?.teacherId) return;
      const { classId, dayIdx, dayStr, slotIdx } = parseScheduleKey(key, entry);
      if (dayIdx < 0 || Number.isNaN(slotIdx)) return;

      const teacher = teacherMap.get(entry.teacherId);
      const teacherName = teacher?.name?.trim() || entry.teacherId;
      const normName = normalizeTeacherName(teacherName);
      const slot = timeSlots[slotIdx];
      const startMin = toMinutes(slot?.start);
      const endMin = toMinutes(slot?.end);
      const timeLabel = slot ? `${slot.start}-${slot.end}` : `Slot ${slotIdx}`;

      records.push({
        key,
        entry,
        classId,
        className: classMap.get(classId)?.name || classId,
        subjectName: subjectMap.get(entry.subjectId)?.name || entry.subjectId || 'Matéria',
        teacherId: entry.teacherId,
        teacherName,
        normName,
        dayIdx,
        dayLabel: dayStr || DAYS[dayIdx],
        slotIdx,
        startMin,
        endMin,
        timeLabel,
      });
    });
    return records;
  };

  const targetRecords = buildRecords(targetSchedule);
  const preservedRecords = buildRecords(preservedSchedule);

  const conflicts = [];

  for (const tRec of targetRecords) {
    for (const pRec of preservedRecords) {
      if (tRec.dayIdx !== pRec.dayIdx) continue;
      if (tRec.classId === pRec.classId) continue;

      const sameTeacher =
        tRec.teacherId === pRec.teacherId ||
        (tRec.normName && tRec.normName === pRec.normName);
      if (!sameTeacher) continue;

      const sameSlot = tRec.slotIdx === pRec.slotIdx;
      const timeOverlaps =
        tRec.startMin !== null &&
        tRec.endMin !== null &&
        pRec.startMin !== null &&
        pRec.endMin !== null &&
        tRec.startMin < pRec.endMin &&
        tRec.endMin > pRec.startMin;

      if (sameSlot || timeOverlaps) {
        conflicts.push({
          targetKey: tRec.key,
          targetEntry: tRec.entry,
          preservedKey: pRec.key,
          preservedEntry: pRec.entry,
          teacherName: tRec.teacherName,
          dayLabel: tRec.dayLabel,
          targetTimeLabel: tRec.timeLabel,
          preservedTimeLabel: pRec.timeLabel,
          targetClassName: tRec.className,
          preservedClassName: pRec.className,
          targetSubjectName: tRec.subjectName,
          preservedSubjectName: pRec.subjectName,
        });
        break;
      }
    }
  }

  return conflicts;
}
