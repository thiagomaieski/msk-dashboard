import { forwardRef } from 'react';

const STATUS_CONFIG = {
  // CRM / Leads
  'Novo': { label: 'Novo', color: 'var(--blue)' },
  'Abordado': { label: 'Abordado', color: 'var(--amber)' },
  'Em negociação': { label: 'Em negociação', color: 'var(--purple)' },
  'Follow-up': { label: 'Follow-up', color: 'var(--cyan, #38bdf8)' },
  'Fechado': { label: 'Fechado', color: 'var(--green)' },
  'Perdido': { label: 'Perdido', color: 'var(--red)' },

  // Recorrência & Status Geral
  'Ativo': { label: 'Ativo', color: 'var(--green)' },
  'Inativo': { label: 'Inativo', color: 'var(--text3)' },
  'Pendente': { label: 'Pendente', color: 'var(--amber)' },
  'Pago': { label: 'Pago', color: 'var(--green)' },
  'Parcial (50%)': { label: 'Parcial (50%)', color: 'var(--blue)' },
  '50% adiantado': { label: 'Parcial (50%)', color: 'var(--blue)' },

  // Projetos
  'Em andamento': { label: 'Em andamento', color: 'var(--blue)' },
  'Aguardando Aprovação': { label: 'Aguardando Aprovação', color: 'var(--purple)' },
  'Aguardando cliente': { label: 'Aguardando cliente', color: 'var(--amber)' },
  'Concluído': { label: 'Concluído', color: 'var(--green)' },
  'Cancelado': { label: 'Cancelado', color: 'var(--red)' },
  'Pausado': { label: 'Pausado', color: 'var(--text3)' },

  // Finanças
  'Receita': { label: 'Receita', color: 'var(--green)' },
  'Despesa': { label: 'Despesa', color: 'var(--red)' },

  // NF
  'sim': { label: 'Com NF', color: 'var(--green)' },
  'nao': { label: 'Sem NF', color: 'var(--text3)' },
  'pendente': { label: 'NF Pendente', color: 'var(--amber)' },

  // Prioridades
  'Alta': { label: 'Alta', color: 'var(--red)' },
  'Média': { label: 'Média', color: 'var(--amber)' },
  'Baixa': { label: 'Baixa', color: 'var(--text3)' },

  // Uptime
  'pending': { label: 'Pendente', color: 'var(--text3)' },
  'paused': { label: 'Pausado', color: 'var(--amber)' },
  'online': { label: 'Online', color: 'var(--green)' },
  'offline': { label: 'Offline', color: 'var(--red)' },

  // Semantic defaults
  'success': { label: 'Sucesso', color: 'var(--green)' },
  'danger': { label: 'Erro', color: 'var(--red)' },
  'warning': { label: 'Atenção', color: 'var(--amber)' },
  'info': { label: 'Info', color: 'var(--blue)' },
  'neutral': { label: 'Neutro', color: 'var(--text3)' },
};

/**
 * Badge / StatusChip Component
 * Dot colorido + rótulo; suporte a avanço de status por clique
 */
export const Badge = forwardRef(function Badge(
  {
    status,
    variant,
    children,
    dot = true,
    emphasis = false,
    clickable = false,
    onClick,
    size = 'md',
    className = '',
    style = {},
    ...props
  },
  ref
) {
  const key = status || variant || 'neutral';
  const cfg = STATUS_CONFIG[key] || {
    label: String(children || key),
    color: 'var(--text3)',
  };

  const label = children !== undefined ? children : cfg.label;

  const isSmall = size === 'sm';

  return (
    <span
      ref={ref}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onClick : undefined}
      onKeyDown={clickable && onClick ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(e);
        }
      } : undefined}
      className={`ui-badge ${clickable ? 'ui-badge-clickable' : ''} ${className}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: isSmall ? '3px 8px' : '4px 10px',
        borderRadius: 'var(--radius-pill, 999px)',
        background: emphasis ? cfg.color : 'var(--badge-fill)',
        color: emphasis ? 'var(--bg)' : 'var(--text)',
        fontSize: isSmall ? 11 : 12,
        fontWeight: 600,
        letterSpacing: 'normal',
        border: 'none',
        cursor: clickable ? 'pointer' : 'default',
        userSelect: 'none',
        lineHeight: 1.3,
        whiteSpace: 'nowrap',
        transition: 'all var(--t-fast, 120ms) ease',
        ...style,
      }}
      {...props}
    >
      {dot && !emphasis && (
        <span
          style={{
            width: isSmall ? 5 : 6,
            height: isSmall ? 5 : 6,
            borderRadius: '50%',
            background: cfg.color,
            flexShrink: 0,
            display: 'inline-block',
          }}
        />
      )}
      <span>{label}</span>
      {clickable && (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          style={{ width: 10, height: 10, opacity: 0.7, marginLeft: -2 }}
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      )}
    </span>
  );
});

export const StatusChip = Badge;
export default Badge;
