import { DAYS } from '../utils';
import { classifySlotShift, computeSlotShift } from '../utils/time';

/**
 * Converte "HH:MM" para minutos desde 00:00.
 */
function toMinutes(hhmm) {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Calcula a duração de um horário em minutos (ex: 07:00 - 07:50 => 50).
 */
export function getSlotDurationMinutes(slot) {
  const startMin = toMinutes(slot?.start);
  const endMin = toMinutes(slot?.end);
  if (startMin === null || endMin === null) return null;
  const diff = endMin - startMin;
  return diff > 0 ? diff : null;
}

/**
 * Verifica se dois intervalos de horário [s1, e1) e [s2, e2) se sobrepõem.
 */
function slotsOverlap(slotA, slotB) {
  const sA = toMinutes(slotA?.start);
  const eA = toMinutes(slotA?.end);
  const sB = toMinutes(slotB?.start);
  const eB = toMinutes(slotB?.end);
  if (sA === null || eA === null || sB === null || eB === null) return false;
  return sA < eB && eA > sB;
}

/**
 * Verifica se um slot de horário pertence ao filtro de turno selecionado.
 */
export function slotMatchesShiftFilter(slot, filterShift = 'Todos') {
  if (!filterShift || filterShift === 'Todos') return true;
  const slotShift = computeSlotShift(slot);
  if (filterShift === 'Integral (Manhã e Tarde)') {
    return (
      slotShift === 'Manhã' ||
      slotShift === 'Tarde' ||
      slotShift === 'Integral (Manhã e Tarde)'
    );
  }
  if (filterShift === 'Integral (Tarde e Noite)') {
    return (
      slotShift === 'Tarde' ||
      slotShift === 'Noite' ||
      slotShift === 'Integral (Tarde e Noite)'
    );
  }
  return slotShift === filterShift;
}

/**
 * Verifica se um professor atua no turno compatível com um slot específico.
 */
export function isTeacherCompatibleWithSlot(teacher, slot) {
  const shifts = teacher?.shifts || [];
  if (shifts.length === 0) return true; // Sem restrição de turno => compatível com todos

  const slotShift = computeSlotShift(slot);
  const clockShift = slot?.start ? classifySlotShift(slot.start) : slotShift;

  return shifts.some((s) => {
    if (s === slotShift || s === clockShift || (slot.shift && s === slot.shift)) return true;
    if (s === 'Integral (Manhã e Tarde)') {
      return (
        slotShift === 'Manhã' ||
        slotShift === 'Tarde' ||
        slotShift === 'Integral (Manhã e Tarde)' ||
        clockShift === 'Manhã' ||
        clockShift === 'Tarde'
      );
    }
    if (s === 'Integral (Tarde e Noite)') {
      return (
        slotShift === 'Tarde' ||
        slotShift === 'Noite' ||
        slotShift === 'Integral (Tarde e Noite)' ||
        clockShift === 'Tarde' ||
        clockShift === 'Noite'
      );
    }
    return false;
  });
}

/**
 * Verifica se um professor é compatível com o filtro de turno selecionado.
 */
export function isTeacherCompatibleWithShiftFilter(teacher, filterShift = 'Todos') {
  if (!filterShift || filterShift === 'Todos') return true;
  const shifts = teacher?.shifts || [];
  if (shifts.length === 0) return true;

  return shifts.some((s) => {
    if (s === filterShift) return true;
    if (filterShift === 'Integral (Manhã e Tarde)') {
      return s === 'Manhã' || s === 'Tarde' || s === 'Integral (Manhã e Tarde)';
    }
    if (filterShift === 'Integral (Tarde e Noite)') {
      return s === 'Tarde' || s === 'Noite' || s === 'Integral (Tarde e Noite)';
    }
    if (s === 'Integral (Manhã e Tarde)') {
      return filterShift === 'Manhã' || filterShift === 'Tarde';
    }
    if (s === 'Integral (Tarde e Noite)') {
      return filterShift === 'Tarde' || filterShift === 'Noite';
    }
    return false;
  });
}

/**
 * Extrai (dayName, slotIndex) de uma entrada de schedule de forma resiliente,
 * mesmo quando classId contém hífens ou quando timeKey não está preenchido.
 */
function resolveScheduleEntryDayAndSlot(scheduleKey, entry) {
  let dayName = null;
  let slotIdx = null;

  if (typeof entry?.dayIdx === 'number' && entry.dayIdx >= 0 && entry.dayIdx < DAYS.length) {
    dayName = DAYS[entry.dayIdx];
  }
  if (typeof entry?.slotIdx === 'number' && !Number.isNaN(entry.slotIdx)) {
    slotIdx = entry.slotIdx;
  }

  if ((!dayName || slotIdx === null) && typeof entry?.timeKey === 'string') {
    const tParts = entry.timeKey.split('-');
    if (tParts.length >= 2) {
      const parsedSlot = parseInt(tParts[tParts.length - 1], 10);
      const parsedDay = tParts.slice(0, -1).join('-');
      if (!dayName && DAYS.includes(parsedDay)) dayName = parsedDay;
      if (slotIdx === null && !Number.isNaN(parsedSlot)) slotIdx = parsedSlot;
    }
  }

  if ((!dayName || slotIdx === null) && typeof scheduleKey === 'string') {
    const kParts = scheduleKey.split('-');
    if (kParts.length >= 3) {
      const parsedSlot = parseInt(kParts[kParts.length - 1], 10);
      const parsedDay = kParts[kParts.length - 2];
      if (!dayName && DAYS.includes(parsedDay)) dayName = parsedDay;
      if (slotIdx === null && !Number.isNaN(parsedSlot)) slotIdx = parsedSlot;
    }
  }

  return { dayName, slotIdx };
}

/**
 * Retorna os conjuntos de IDs e nomes normalizados de professores que estão
 * alocados em QUALQUER turma neste dia e horário (incluindo sobreposição de horários entre turnos).
 */
export function getAllocatedTeachersForSlot(
  schedule = {},
  dayName,
  slotIndex,
  targetSlot = null,
  timeSlots = [],
  teachers = []
) {
  const allocatedIds = new Set();
  const allocatedNames = new Set();
  const teacherById = new Map((teachers || []).map((t) => [t.id, t]));

  Object.entries(schedule || {}).forEach(([key, entry]) => {
    if (!entry || !entry.teacherId) return;

    const { dayName: entryDay, slotIdx: entrySlotIdx } = resolveScheduleEntryDayAndSlot(key, entry);
    if (entryDay !== dayName || entrySlotIdx === null) return;

    const isSameSlot = entrySlotIdx === slotIndex;
    const entrySlotObj = timeSlots[entrySlotIdx];
    const hasTimeOverlap =
      !isSameSlot && targetSlot && entrySlotObj && slotsOverlap(targetSlot, entrySlotObj);

    if (isSameSlot || hasTimeOverlap) {
      allocatedIds.add(entry.teacherId);
      const tObj = teacherById.get(entry.teacherId);
      if (tObj?.name) {
        allocatedNames.add(tObj.name.trim().toLowerCase());
      }
    }
  });

  return { allocatedIds, allocatedNames };
}

/**
 * Mapeia cada teacherId para o Set de subjectIds que ele leciona
 * (considerando tanto `data.activities` quanto `data.schedule`).
 */
export function buildTeacherSubjectsMap(activities = [], schedule = {}) {
  const map = new Map();
  const add = (teacherId, subjectId) => {
    if (!teacherId || !subjectId) return;
    if (!map.has(teacherId)) map.set(teacherId, new Set());
    map.get(teacherId).add(subjectId);
  };

  (activities || []).forEach((act) => add(act?.teacherId, act?.subjectId));
  Object.values(schedule || {}).forEach((entry) => add(entry?.teacherId, entry?.subjectId));

  return map;
}

/**
 * Verifica se um professor atende ao filtro de disciplinas selecionado.
 * selectedSubjectIds === null => Todas as disciplinas (sem restrição).
 * selectedSubjectIds === []   => Nenhuma disciplina.
 */
export function teacherMatchesSubjectFilter(teacherId, selectedSubjectIds, teacherSubjectsMap) {
  if (selectedSubjectIds === null || selectedSubjectIds === undefined) return true;
  if (!Array.isArray(selectedSubjectIds) || selectedSubjectIds.length === 0) return false;
  const taught = teacherSubjectsMap?.get(teacherId);
  if (!taught || taught.size === 0) return false;
  return selectedSubjectIds.some((sid) => taught.has(sid));
}

/**
 * Retorna os professores que estão em Horário de Estudo (não alocados em nenhuma turma)
 * em um dado (dia, horário).
 */
export function getStudyTeachersForSlot({
  dayIdx,
  slotIndex,
  slot,
  timeSlots = [],
  teachers = [],
  schedule = {},
  activities = [],
  teacherFixedEvents = [],
  selectedTeacherIds = null,
  selectedSubjectIds = null,
  teacherSubjectsMap = null,
  filterShift = 'Todos',
}) {
  if (!slot || slot.type !== 'aula') return [];
  const dayName = DAYS[dayIdx];
  if (!dayName) return [];

  const timeKey = `${dayName}-${slotIndex}`;
  const { allocatedIds, allocatedNames } = getAllocatedTeachersForSlot(
    schedule,
    dayName,
    slotIndex,
    slot,
    timeSlots,
    teachers
  );

  const fixedEventTeacherIds = new Set(
    (teacherFixedEvents || [])
      .filter((e) => e.dayIdx === dayIdx && e.slotIdx === slotIndex)
      .map((e) => e.teacherId)
  );

  const subjectsMap =
    teacherSubjectsMap ||
    (selectedSubjectIds !== null ? buildTeacherSubjectsMap(activities, schedule) : null);

  // selectedTeacherIds === null => Todos os professores; [] => Nenhum professor
  const hasExplicitFilter = Array.isArray(selectedTeacherIds);
  const selectedSet = hasExplicitFilter ? new Set(selectedTeacherIds) : null;

  return teachers
    .filter((teacher) => {
      if (selectedSet && !selectedSet.has(teacher.id)) return false;
      if (!teacherMatchesSubjectFilter(teacher.id, selectedSubjectIds, subjectsMap)) return false;
      if (!isTeacherCompatibleWithShiftFilter(teacher, filterShift)) return false;
      if (filterShift !== 'Todos' && !isTeacherCompatibleWithSlot(teacher, slot)) return false;
      if (filterShift === 'Todos' && !isTeacherCompatibleWithSlot(teacher, slot)) return false;

      // Garantia rigorosa: se está em QUALQUER turma neste horário (por ID ou nome), nunca aparece
      if (allocatedIds.has(teacher.id)) return false;
      if (teacher.name && allocatedNames.has(teacher.name.trim().toLowerCase())) return false;

      // Exclui eventos fixos e horários marcados como indisponíveis (H. Extra)
      if (fixedEventTeacherIds.has(teacher.id)) return false;
      if (Array.isArray(teacher.unavailable) && teacher.unavailable.includes(timeKey)) return false;

      return true;
    })
    .map((teacher) => ({ teacher }))
    .sort((a, b) => a.teacher.name.localeCompare(b.teacher.name));
}

/**
 * Constrói a matriz completa e o resumo semanal de Horário de Estudo.
 */
export function buildStudyScheduleMatrix({
  data = {},
  calendarSettings = {},
  filterShift = 'Todos',
  selectedTeacherIds = null,
  selectedSubjectIds = null,
}) {
  const timeSlots = data.timeSlots || [];
  const teachers = data.teachers || [];
  const schedule = data.schedule || {};
  const activities = data.activities || [];
  const teacherFixedEvents = calendarSettings?.teacherFixedEvents || [];

  const teacherSubjectsMap = buildTeacherSubjectsMap(activities, schedule);

  const visibleSlots = timeSlots
    .map((slot, absoluteIndex) => ({ ...slot, absoluteIndex }))
    .filter((slot) => slotMatchesShiftFilter(slot, filterShift));

  const hasExplicitFilter = Array.isArray(selectedTeacherIds);
  const selectedSet = hasExplicitFilter ? new Set(selectedTeacherIds) : null;

  const analyzedTeachers = teachers.filter((t) => {
    if (selectedSet && !selectedSet.has(t.id)) return false;
    if (!teacherMatchesSubjectFilter(t.id, selectedSubjectIds, teacherSubjectsMap)) return false;
    return isTeacherCompatibleWithShiftFilter(t, filterShift);
  });

  const cells = {};
  const countsByTeacher = new Map();
  analyzedTeachers.forEach((t) => {
    countsByTeacher.set(t.id, { teacher: t, studyCount: 0 });
  });

  let totalStudyWindows = 0;

  visibleSlots.forEach((slot) => {
    if (slot.type !== 'aula') return;
    DAYS.forEach((_, dayIdx) => {
      const list = getStudyTeachersForSlot({
        dayIdx,
        slotIndex: slot.absoluteIndex,
        slot,
        timeSlots,
        teachers,
        schedule,
        activities,
        teacherFixedEvents,
        selectedTeacherIds,
        selectedSubjectIds,
        teacherSubjectsMap,
        filterShift,
      });

      cells[`${dayIdx}-${slot.absoluteIndex}`] = list;
      list.forEach(({ teacher }) => {
        if (!countsByTeacher.has(teacher.id)) {
          countsByTeacher.set(teacher.id, { teacher, studyCount: 0 });
        }
        countsByTeacher.get(teacher.id).studyCount += 1;
        totalStudyWindows += 1;
      });
    });
  });

  const teacherTotals = Array.from(countsByTeacher.values()).sort((a, b) =>
    a.teacher.name.localeCompare(b.teacher.name)
  );

  return {
    visibleSlots,
    cells,
    teacherTotals,
    totalStudyWindows,
    analyzedTeachersCount: analyzedTeachers.length,
  };
}
