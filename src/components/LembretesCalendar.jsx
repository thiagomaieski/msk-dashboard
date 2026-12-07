import { useState } from 'react';
import { useDash, fmtDate } from '../store/useStore';
import Icon from './ui/Icon';

const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const dayLabel = date => date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
const dateKey = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
const offsetDay = (date, offset) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
const monday = date => offsetDay(date, -((date.getDay() + 6) % 7));

export default function LembretesCalendar({ view }) {
  const lembretes = useDash(s => s.data.lembretes);
  const openModal = useDash(s => s.openModal);
  const toggleLembrete = useDash(s => s.toggleLembrete);
  const deleteLembrete = useDash(s => s.deleteLembrete);
  const today = new Date();
  const [anchor, setAnchor] = useState(() => new Date());
  const [selected, setSelected] = useState('');
  const monthly = view === 'mes';
  const first = monthly ? new Date(anchor.getFullYear(), anchor.getMonth(), 1) : monday(anchor);
  const last = monthly ? new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0) : offsetDay(first, 6);
  const gridStart = monday(first);
  const count = monthly ? Math.ceil((((first.getDay() + 6) % 7) + last.getDate()) / 7) * 7 : 7;
  const days = Array.from({ length: count }, (_, i) => offsetDay(gridStart, i));
  const startKey = dateKey(first);
  const endKey = dateKey(last);
  const todayKey = dateKey(today);
  const dated = (lembretes || []).filter(item => item.prazo).map(item => ({ item, day: item.prazo.split('T')[0] }))
    .sort((a, b) => a.day.localeCompare(b.day) || (a.item.horario || '99:99').localeCompare(b.item.horario || '99:99'));
  const period = dated.filter(({ day }) => day >= startKey && day <= endKey);
  const activeDay = selected >= startKey && selected <= endKey ? selected : '';
  // Pendências atrasadas de períodos anteriores aparecem no topo quando a visão inclui hoje.
  const showsToday = todayKey >= startKey && todayKey <= endKey;
  const overdue = !activeDay && showsToday ? dated.filter(({ item, day }) => !item.concluido && day < startKey) : [];
  const visible = activeDay ? period.filter(({ day }) => day === activeDay) : [...overdue, ...period];
  const timeNow = today.toTimeString().slice(0, 5);
  const upcoming = dated.filter(({ item, day }) => !item.concluido &&
    (day > todayKey || (day === todayKey && (!item.horario || item.horario >= timeNow))));
  const next = upcoming.find(entry => entry.day >= (activeDay || startKey)) || upcoming[0];
  const selectPeriod = date => { setAnchor(date); setSelected(''); };
  const move = delta => selectPeriod(monthly ? new Date(anchor.getFullYear(), anchor.getMonth() + delta, 1) : offsetDay(anchor, 7 * delta));
  const title = monthly ? anchor.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) :
    `${dayLabel(first)} a ${dayLabel(last)} · ${last.getFullYear()}`;

  return (
    <div className="dash-agenda">
      <div className="dash-agenda-nav">
        <strong aria-live="polite">{title}</strong>
        <div>
          <button type="button" onClick={() => move(-1)} aria-label={monthly ? 'Mês anterior' : 'Semana anterior'}>‹</button>
          <button type="button" onClick={() => selectPeriod(today)}>Hoje</button>
          <button type="button" onClick={() => move(1)} aria-label={monthly ? 'Próximo mês' : 'Próxima semana'}>›</button>
        </div>
      </div>
      <div className="dash-agenda-days">
        {weekdays.map(label => <small key={label}>{label}</small>)}
        {days.map(date => {
          const key = dateKey(date);
          const items = dated.filter(entry => entry.day === key);
          const pending = items.some(({ item }) => !item.concluido);
          return <button type="button" key={key} aria-pressed={activeDay === key}
            aria-current={key === todayKey ? 'date' : undefined}
            aria-label={`${dayLabel(date)}, ${items.length} atividades`}
            className={key < startKey || key > endKey ? 'outside' : ''}
            onClick={() => { setAnchor(date); setSelected(activeDay === key ? '' : key); }}>
            {date.getDate()}
            {items.length > 0 && <i className={pending ? 'pending' : ''} />}
          </button>;
        })}
      </div>
      {activeDay && <div className="dash-agenda-selection">
        <strong>{fmtDate(activeDay)}</strong>
        <button type="button" onClick={() => setSelected('')}>Ver {monthly ? 'mês' : 'semana'}</button>
        <button type="button" onClick={() => openModal('lembrete', null, { prazo: activeDay })}>Adicionar tarefa</button>
      </div>}
      {visible.length ? <div className="dash-agenda-items">
        {visible.map(({ item, day }) => (
          <div key={item.id} className="dash-agenda-item">
            <input type="checkbox" checked={!!item.concluido} aria-label={`Concluir ${item.titulo}`}
              onChange={() => toggleLembrete(item.id, item.concluido)} />
            <div className="dash-agenda-task">
              <button type="button" className={item.concluido ? 'done' : ''} onClick={() => openModal('lembrete', item.id)}>{item.titulo}</button>
              <small>{!item.concluido && day < todayKey && <strong style={{ color: 'var(--red)', fontWeight: 600 }}>Atrasado · </strong>}{[fmtDate(day), item.horario, item.categoria, item.prioridade].filter(Boolean).join(' · ')}</small>
            </div>
            {item.descricao && <button type="button" onClick={() => openModal('verNota', item.id)}>Nota</button>}
            <button type="button" aria-label={`Editar ${item.titulo}`} onClick={() => openModal('lembrete', item.id)}><Icon name="edit" size={14} /></button>
            <button type="button" aria-label={`Excluir ${item.titulo}`} onClick={() => deleteLembrete(item.id)}><Icon name="trash" size={14} /></button>
          </div>
        ))}
      </div> : <div className="dash-agenda-empty">
        <strong>{activeDay ? 'Nenhuma atividade neste dia' : monthly ? 'Nenhuma atividade neste mês' : 'Nenhuma atividade nesta semana'}</strong>
        {next && <button type="button" onClick={() => openModal('lembrete', next.item.id)}>
          Próxima atividade · {fmtDate(next.day)} {next.item.horario} · {next.item.titulo} ›
        </button>}
        {!activeDay && <button type="button" onClick={() => openModal('lembrete', null, { prazo: todayKey >= startKey && todayKey <= endKey ? todayKey : startKey })}>Adicionar tarefa</button>}
      </div>}
    </div>
  );
}
