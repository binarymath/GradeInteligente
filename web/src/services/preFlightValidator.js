import { DAYS, getAllSlots } from '../utils';
import { classifySlotShift } from '../utils/time';
import { SCOPE_ALL, isSlotCompatibleWithScope } from './periodScopeService';

/**
 * Calcula a quantidade total de horários de aula ativos na semana para uma turma.
 */
function getClassActiveLessonCapacity(cls, slotById) {
  let total = 0;

  if (cls.activeSlotsByDay && Object.keys(cls.activeSlotsByDay).length > 0) {
    Object.values(cls.activeSlotsByDay).forEach((daySlots) => {
      if (!Array.isArray(daySlots)) return;
      daySlots.forEach((slotId) => {
        const slot = slotById.get(slotId);
        if (!slot || slot.type === 'aula') {
          total += 1;
        }
      });
    });
    return total;
  }

  if (Array.isArray(cls.activeSlots) && cls.activeSlots.length > 0) {
    const lessonSlots = cls.activeSlots.filter((slotId) => {
      const slot = slotById.get(slotId);
      return !slot || slot.type === 'aula';
    });
    return lessonSlots.length * DAYS.length;
  }

  return 0;
}

/**
 * Calcula a quantidade de horários de aula disponíveis na semana para um professor,
 * levando em conta seus turnos, bloqueios (H. Extra Classe) e, opcionalmente, o período alvo.
 */
function getTeacherAvailableLessonCapacity(teacher, allSlots, scopeShift = SCOPE_ALL) {
  const teacherShifts = teacher.shifts || [];
  const hasShifts = teacherShifts.length > 0;
  const shiftSet = new Set(teacherShifts);
  const unavailableSet = new Set(teacher.unavailable || []);

  const compatibleLessonSlots = allSlots.filter((slot) => {
    if (slot.type !== 'aula') return false;
    if (scopeShift && scopeShift !== SCOPE_ALL && !isSlotCompatibleWithScope(slot, scopeShift)) {
      return false;
    }
    if (!hasShifts) return true;
    if (slot.shift && slot.shift.startsWith('Integral')) {
      return shiftSet.has(slot.shift);
    }
    const label = slot.shift || classifySlotShift(slot.start);
    return shiftSet.has(label);
  });

  let available = 0;
  compatibleLessonSlots.forEach((slot) => {
    DAYS.forEach((day) => {
      if (!unavailableSet.has(`${day}-${slot.originalIndex}`)) {
        available += 1;
      }
    });
  });

  return available;
}

/**
 * Valida todos os pré-requisitos necessários para gerar uma grade horária
 * e gera mensagens detalhadas formatadas para a tela de Log de Operação.
 */
export function validateSchedulePrerequisites(data = {}, options = {}) {
  const { scopeShift = SCOPE_ALL, externalBlockedSlotsCount = 0 } = options || {};
  const isScoped = Boolean(scopeShift && scopeShift !== SCOPE_ALL);
  const scopeSuffix = isScoped ? ` no período ${scopeShift}` : '';

  const timeSlots = data.timeSlots || [];
  const subjects = data.subjects || [];
  const classes = data.classes || [];
  const teachers = data.teachers || [];
  const activities = data.activities || [];

  const allSlots = getAllSlots(timeSlots);
  const lessonSlots = allSlots.filter(
    (s) => s.type === 'aula' && (!isScoped || isSlotCompatibleWithScope(s, scopeShift))
  );
  const slotById = new Map(timeSlots.map((s) => [s.id, s]));
  const subjectIds = new Set(subjects.map((s) => s.id));
  const classIds = new Set(classes.map((c) => c.id));
  const teacherIds = new Set(teachers.map((t) => t.id));

  const validActivities = activities.filter((a) => (Number(a.quantity) || 0) > 0);
  const totalWeeklyLessons = validActivities.reduce(
    (sum, a) => sum + (Number(a.quantity) || 0),
    0
  );

  const blockingErrors = [];
  const warnings = [];

  // 1. Horários de Aula
  if (lessonSlots.length === 0) {
    blockingErrors.push({
      id: 'timeSlots',
      label: isScoped
        ? `Nenhum horário de aula configurado para o período ${scopeShift}`
        : 'Nenhum horário de aula configurado',
      detail: 'O sistema precisa saber quais horários de aula existem em cada turno.',
      where: 'Menu lateral → "Configure os Horários"',
      howToFix: 'Adicione os períodos do tipo "Aula" (início, fim e turno).',
    });
  }

  // 2. Matérias
  if (subjects.length === 0) {
    blockingErrors.push({
      id: 'subjects',
      label: 'Nenhuma matéria cadastrada',
      detail: 'Não há disciplinas registradas para montar a grade.',
      where: 'Menu lateral → "Cadastro" → aba "Matérias"',
      howToFix: 'Clique em "+ Nova Matéria" e cadastre as disciplinas da escola.',
    });
  }

  // 3. Turmas e Horários Ativos
  const classesWithoutSlots = classes.filter((cls) => {
    const hasByDay =
      cls.activeSlotsByDay &&
      Object.values(cls.activeSlotsByDay).some((arr) => Array.isArray(arr) && arr.length > 0);
    const hasLegacy = Array.isArray(cls.activeSlots) && cls.activeSlots.length > 0;
    return !hasByDay && !hasLegacy;
  });

  if (classes.length === 0) {
    blockingErrors.push({
      id: 'classes',
      label: `Nenhuma turma cadastrada${scopeSuffix}`,
      detail: 'É necessário ter ao menos uma turma para alocar as aulas.',
      where: 'Menu lateral → "Cadastro" → aba "Turmas"',
      howToFix: 'Clique em "+ Nova Turma", escolha o turno e marque os horários ativos.',
    });
  } else if (classesWithoutSlots.length > 0) {
    blockingErrors.push({
      id: 'classSlots',
      label: `${classesWithoutSlots.length} turma(s) sem horários ativos definidos${scopeSuffix}`,
      detail: 'O gerador não sabe em quais dias/horários estas turmas têm aula:',
      items: classesWithoutSlots.map((c) => c.name || c.id),
      where: 'Menu lateral → "Cadastro" → aba "Turmas"',
      howToFix: 'Clique em "Editar e Horários" em cada turma acima, marque os horários ativos e salve.',
    });
  }

  // 4. Professores
  if (teachers.length === 0) {
    blockingErrors.push({
      id: 'teachers',
      label: 'Nenhum professor cadastrado',
      detail: 'Não há professores cadastrados para lecionar as aulas.',
      where: 'Menu lateral → "Cadastro" → aba "Professores"',
      howToFix: 'Clique em "+ Novo Professor", informe nome e turnos de atuação.',
    });
  }

  // 5. Atribuições
  if (validActivities.length === 0) {
    blockingErrors.push({
      id: 'activities',
      label: `Nenhuma atribuição de aulas cadastrada${scopeSuffix}`,
      detail: 'Os cadastros sozinhos não bastam — é preciso vincular Professor + Matéria + Turma + Quantidade de aulas semanais.',
      where: 'Menu lateral → "Atribuições"',
      howToFix: 'Crie as atribuições definindo qual professor dá cada matéria em cada turma e quantas aulas por semana.',
    });
  }

  // 6. Avisos detalhados de consistência e capacidade (não impedem clicar em Gerar, mas explicam possíveis falhas)
  if (validActivities.length > 0) {
    const orphanActivities = validActivities.filter(
      (a) =>
        !classIds.has(a.classId) ||
        !subjectIds.has(a.subjectId) ||
        (a.teacherId && !teacherIds.has(a.teacherId))
    );
    if (orphanActivities.length > 0) {
      warnings.push({
        id: 'orphanActivities',
        label: `${orphanActivities.length} atribuição(ões) com referência inválida`,
        detail: 'Existem atribuições ligadas a turma, matéria ou professor que foi excluído.',
        where: 'Menu lateral → "Atribuições"',
        howToFix: 'Remova ou edite as atribuições sem nome válido antes de gerar.',
      });
    }

    const lessonsByClass = new Map();
    validActivities.forEach((a) => {
      lessonsByClass.set(a.classId, (lessonsByClass.get(a.classId) || 0) + (Number(a.quantity) || 0));
    });

    const overloadedClasses = [];
    classes.forEach((cls) => {
      const needed = lessonsByClass.get(cls.id) || 0;
      const capacity = getClassActiveLessonCapacity(cls, slotById);
      if (capacity > 0 && needed > capacity) {
        overloadedClasses.push(
          `${cls.name}: ${needed} aula(s) atribuída(s), mas apenas ${capacity} horário(s) ativo(s)`
        );
      }
    });
    if (overloadedClasses.length > 0) {
      warnings.push({
        id: 'classCapacity',
        label: 'Excesso de aulas em relação aos horários ativos da turma',
        detail: 'Algumas turmas têm mais aulas atribuídas do que horários disponíveis na semana:',
        items: overloadedClasses,
        where: '"Atribuições" ou "Cadastro → Turmas"',
        howToFix: 'Reduza a quantidade de aulas atribuídas ou libere mais horários ativos para essas turmas.',
      });
    }

    if (lessonSlots.length > 0) {
      const lessonsByTeacher = new Map();
      validActivities.forEach((a) => {
        if (!a.teacherId) return;
        lessonsByTeacher.set(
          a.teacherId,
          (lessonsByTeacher.get(a.teacherId) || 0) + (Number(a.quantity) || 0)
        );
      });

      const overloadedTeachers = [];
      teachers.forEach((teacher) => {
        const needed = lessonsByTeacher.get(teacher.id) || 0;
        if (needed === 0) return;
        const available = getTeacherAvailableLessonCapacity(teacher, allSlots, scopeShift);
        if (needed > available) {
          overloadedTeachers.push(
            `${teacher.name}: ${needed} aula(s) atribuída(s), mas apenas ${available} horário(s) disponível(is)`
          );
        }
      });
      if (overloadedTeachers.length > 0) {
        warnings.push({
          id: 'teacherCapacity',
          label: 'Professor(es) com mais aulas do que horários disponíveis',
          detail: 'Considerando turnos e bloqueios (H. Extra Classe), faltam horários livres para:',
          items: overloadedTeachers,
          where: '"Cadastro → Professores" (botão Disponibilidade) ou "Atribuições"',
          howToFix: 'Libere horários bloqueados, adicione turnos ao professor ou redistribua aulas.',
        });
      }
    }

    const classesWithoutActivities = classes.filter(
      (cls) => (lessonsByClass.get(cls.id) || 0) === 0
    );
    if (classesWithoutActivities.length > 0) {
      warnings.push({
        id: 'classesWithoutActivities',
        label: `${classesWithoutActivities.length} turma(s) ainda sem aulas atribuídas`,
        detail: 'Estas turmas ficarão vazias se gerar agora:',
        items: classesWithoutActivities.map((c) => c.name || c.id),
        where: 'Menu lateral → "Atribuições"',
        howToFix: 'Adicione atribuições para estas turmas caso precisem entrar na grade.',
      });
    }
  }

  const canGenerate = blockingErrors.length === 0;

  // Monta linhas formatadas para o Log de Operação (aproveitando as cores do terminal em App.jsx)
  const logLines = [
    isScoped
      ? `🔍 Verificando dados e pré-requisitos da grade (Período: ${scopeShift})...`
      : '🔍 Verificando dados e pré-requisitos da grade...',
  ];

  if (!canGenerate) {
    logLines.push('');
    logLines.push(
      `❌ MOTIVO DA NÃO GERAÇÃO${isScoped ? ` (${scopeShift})` : ''} — ${blockingErrors.length} pendência(s) obrigatória(s) encontrada(s):`
    );

    blockingErrors.forEach((err, index) => {
      logLines.push('');
      logLines.push(`❌ ${index + 1}. ${err.label}`);
      logLines.push(`   • Motivo: ${err.detail}`);
      if (err.items && err.items.length > 0) {
        err.items.slice(0, 10).forEach((item) => logLines.push(`   • ${item}`));
        if (err.items.length > 10) {
          logLines.push(`   • ... e mais ${err.items.length - 10} item(ns).`);
        }
      }
      logLines.push(`📍 Onde corrigir: ${err.where}`);
      logLines.push(`💡 O que fazer: ${err.howToFix}`);
    });

    logLines.push('');
    logLines.push('🔧 Passo a passo completo para gerar sua primeira grade:');
    logLines.push('   • 1º Configure os Horários → cadastre os períodos de aula de cada turno');
    logLines.push('   • 2º Cadastro → cadastre Matérias, Turmas (com horários ativos) e Professores');
    logLines.push('   • 3º Atribuições → vincule Professor + Matéria + Turma + Qtd. de aulas semanais');
    logLines.push('   • 4º Gerar/Visualizar → clique em "Gerar Grade" ou "Gerar Grade Flash"');
  } else {
    logLines.push('');
    logLines.push(
      isScoped
        ? `⚠️ Nenhuma grade gerada ainda para o período ${scopeShift}, mas todos os dados obrigatórios estão prontos!`
        : '⚠️ Nenhuma grade gerada ainda, mas todos os dados obrigatórios estão prontos!'
    );
    logLines.push('✅ Resumo dos dados encontrados:');
    logLines.push(`   • Horários de aula${scopeSuffix}: ${lessonSlots.length}`);
    logLines.push(`   • Matérias: ${subjects.length}`);
    logLines.push(`   • Turmas${scopeSuffix}: ${classes.length} (todas com horários ativos)`);
    logLines.push(`   • Professores: ${teachers.length}`);
    logLines.push(
      `   • Atribuições${scopeSuffix}: ${validActivities.length} (${totalWeeklyLessons} aula(s)/semana)`
    );
    if (isScoped && externalBlockedSlotsCount > 0) {
      logLines.push(
        `   • 🔒 ${externalBlockedSlotsCount} horário(s) de professor(es) já reservado(s) em outros períodos serão respeitados automaticamente.`
      );
    }

    if (warnings.length > 0) {
      logLines.push('');
      logLines.push(`⚠️ ATENÇÃO — ${warnings.length} alerta(s) encontrado(s) que podem gerar pendências na grade:`);
      warnings.forEach((w, idx) => {
        logLines.push('');
        logLines.push(`⚠️ ${idx + 1}. ${w.label}`);
        logLines.push(`   • ${w.detail}`);
        if (w.items && w.items.length > 0) {
          w.items.slice(0, 8).forEach((item) => logLines.push(`   • ${item}`));
          if (w.items.length > 8) {
            logLines.push(`   • ... e mais ${w.items.length - 8} item(ns).`);
          }
        }
        logLines.push(`📍 Onde ajustar: ${w.where}`);
        logLines.push(`💡 Recomendação: ${w.howToFix}`);
      });
    }

    logLines.push('');
    logLines.push('💡 O que fazer agora: clique no botão "Gerar Grade" (motor local) ou "Gerar Grade Flash" (motor CSP) acima para criar a grade.');
  }

  return {
    canGenerate,
    blockingErrors,
    warnings,
    summary: {
      lessonSlotsCount: lessonSlots.length,
      subjectsCount: subjects.length,
      classesCount: classes.length,
      teachersCount: teachers.length,
      activitiesCount: validActivities.length,
      totalWeeklyLessons,
    },
    logLines,
  };
}
