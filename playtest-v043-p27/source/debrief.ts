import { roleNames, type Shift } from './engine.ts';

type Operation = Shift['results'][number];
const fmt = (n: number) => Number(n.toFixed(2)).toString();

/** Read-only retrospective based on the completed operation, not on future calls. */
export function operationDebrief(r: Operation): string[] {
  const d = r.debrief;
  const [cost, tempo, cooling, resistance] = d.genes;
  const defenders = d.crew.filter(person => person.roleId === 1).map(person=>person.name);
  const hasDefender = defenders.length > 0;
  const cyber = hasDefender ? 65 : 35;
  const diagnose = r.action === 'Диагностика';
  const base = diagnose ? 60 : 40;
  const interferenceRaw = Math.round(3 * (1 - r.p));
  const interference = Math.max(0, interferenceRaw - resistance);
  const profilePenalty = d.profileMatch ? 0 : 28;
  // Keep the displayed score on the same side of the threshold as the real decision.
  const nearTie = fmt(r.diagnosisScore) === '60' && Math.abs(r.diagnosisScore - 60) > 1e-12;
  const scoreFmt = (n: number) => nearTie ? Number(n.toFixed(12)).toString() : fmt(n);
  const pText = nearTie ? scoreFmt(r.p) : r.p.toFixed(2);
  const outcome = r.outcome === 'stabilized'
    ? 'Сброс восстановил работу, но не устранил причину.'
    : r.outcome === 'resolved'
      ? (r.cause === 'атака' ? 'Изоляция со специалистом защиты устранила атаку (65% защиты).' : 'Калибровка устранила локальный сбой (90% защиты).')
      : 'Изоляция без специалиста защиты дала только 35% защиты: атака не устранена.';
  return [
    `Причина: ${r.cause}. ${outcome}`,
    `Беллман: p=${pText} — оценка вероятности локального сбоя при отправке, а не знание причины. D = p×90 + (1−p)×${cyber} − ${cost} = ${scoreFmt(r.p * 90)} + ${scoreFmt((1 - r.p) * cyber)} − ${cost} = ${scoreFmt(r.diagnosisScore)}; сброс = ${r.resetScore} (ожидаемые оценки, не фактическая защита). ${hasDefender ? 'При диагностике атаки специалист защиты ('+defenders.join(', ')+') повышает защиту с 35 до 65; бонус не складывается.' : 'При диагностике атаки без специалиста защиты защита — 35.'} ${diagnose ? 'Выше порога 60 → диагностика.' : r.diagnosisScore > 60 ? 'Практически равно порогу 60 (допуск 1e−9) → сброс.' : 'Не выше порога 60 → сброс.'}`,
    `Время: до отправки ${fmt(d.dispatchAt - d.openedAt)} с, до прибытия всего экипажа ${fmt(d.arrivalAt - d.dispatchAt)} с. Запас до срока прибытия: ${fmt(d.deadline - d.arrivalAt)} с. Работа ${fmt(d.finishAt - d.arrivalAt)} с; занятость ${fmt(d.finishAt - d.dispatchAt)} с × ${r.team.length} чел. = ${fmt((d.finishAt - d.dispatchAt) * r.team.length)} чел.-с.`,
    `Профиль: нужен «${roleNames[d.requiredProfile]}». Ведущий — ${d.leaderName}; экипаж — ${d.crew.map(person => person.name).join(' + ')}. ${d.profileMatch ? 'нужный специалист в составе, штрафа нет.' : 'нужного специалиста в составе нет: +28 с.'} Совпадение профиля влияет на время работы, не на вероятности и защиту.`,
    `Имплант ${r.chipId}: стоимость ${cost} вычтена в D; темп ${tempo}, устойчивость ${resistance} (помехи ${interferenceRaw} → ${interference}); нагрев = темп + помехи + ${diagnose ? '1 за диагностику' : '0 за сброс'} = ${tempo} + ${interference} + ${diagnose ? 1 : 0} = ${r.heat}, охлаждение ${cooling} — ${r.hot ? 'перегрев +20 с' : 'без перегрева'}. Работа = ${base} − ${4 * tempo} + ${r.hot ? 20 : 0} + ${profilePenalty} = ${r.seconds} с.`
  ];
}
