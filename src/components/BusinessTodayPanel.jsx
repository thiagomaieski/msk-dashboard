import MotionSequence from './ui/MotionSequence';
import CountUp from './ui/CountUp';
import Icon from './ui/Icon';
import { fmtBRL } from '../store/useStore';
import { getHrefForPage } from '../utils/routes';
import { useDash } from '../store/useStore';
import { isPageOn } from '../config/modules';

function quantity(n, singular, plural) {
  return `${n} ${n === 1 ? singular : plural}`;
}

function ModuleLink({ page, goTo, className, children, intent }) {
  return (
    <a className={className} href={getHrefForPage(page)} onClick={event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (intent) useDash.getState().setNavIntent(intent);
      goTo(page);
    }}>
      {children}
    </a>
  );
}

export default function BusinessTodayPanel({ stats, month, goTo }) {
  const modules = useDash(s => s.configData?.modules);
  const remainingLeads = Math.max(0, stats.metaAbordagens - stats.abordagensHoje);
  const pendingClosing = stats.nfsPendentes + stats.mensalidadesPendentes;
  const forecastReached = stats.faltaFecharMes <= 0;
  const percent = stats.metaMensal > 0 ? Math.max(0, Math.floor(stats.garantidoMes / stats.metaMensal * 100)) : 0;
  const rows = [
    {
      page: 'leads', icon: 'target', label: 'Abordagens de hoje',
      detail: [
        remainingLeads === 1 ? 'Falta 1 para a meta' : remainingLeads ? `Faltam ${remainingLeads} para a meta` : 'Meta diária atingida',
        stats.retornosPendentes > 0 && quantity(stats.retornosPendentes, 'retorno pendente', 'retornos pendentes'),
      ].filter(Boolean).join(' · '),
      // Com retornos vencidos, o atalho abre a lista de Leads já filtrada por eles.
      intent: stats.retornosPendentes > 0 ? { page: 'leads', filters: { quickFilter: 'retornos' } } : undefined,
      status: `${stats.abordagensHoje} de ${stats.metaAbordagens}`, tone: remainingLeads ? 'neutral' : 'success',
    },
    {
      page: 'recorrencia', icon: 'repeat', label: 'Recorrências do mês',
      detail: pendingClosing
        ? [stats.nfsPendentes && quantity(stats.nfsPendentes, 'nota a emitir', 'notas a emitir'),
          stats.mensalidadesPendentes && quantity(stats.mensalidadesPendentes, 'mensalidade a receber', 'mensalidades a receber')].filter(Boolean).join(' · ')
        : 'Nenhuma pendência no mês',
      status: pendingClosing ? 'Pendente' : 'Em dia', tone: pendingClosing ? 'warning' : 'success',
    },
    {
      page: 'financas-negocio', icon: 'file-text', label: 'Impostos e despesas',
      detail: [stats.dasPendente && 'DAS vence dia 20', stats.despNegocioPendentes
        ? quantity(stats.despNegocioPendentes, 'despesa a pagar', 'despesas a pagar') : 'Sem despesas a pagar'].filter(Boolean).join(' · '),
      status: stats.dasPendente ? 'DAS pendente' : stats.dasPago ? 'DAS pago' : 'Sem DAS pendente',
      tone: stats.dasPendente ? 'warning' : stats.dasPago ? 'success' : 'neutral',
    },
    {
      page: 'uptime', icon: 'activity', label: 'Sites monitorados',
      detail: stats.totalMonitors ? quantity(stats.totalMonitors, 'site no monitoramento', 'sites no monitoramento') : 'Nenhum site cadastrado',
      status: stats.offlineSites ? `${stats.offlineSites} fora do ar` : stats.onlineSites ? `${stats.onlineSites} online` : 'Sem leitura',
      tone: stats.offlineSites ? 'danger' : stats.onlineSites ? 'success' : 'neutral',
    },
  ];

  return (
    <section className="dashboard-operations-panel" aria-labelledby="business-today-title">
      <h2 id="business-today-title">Seu negócio hoje</h2>
      <ModuleLink page="financas-negocio" goTo={goTo} className="dashboard-operation business-forecast">
        <span className="business-forecast-main">
          <span className="business-forecast-label">Receita garantida em {month.toLowerCase()}</span>
          <strong><CountUp value={stats.garantidoMes} format={fmtBRL} /></strong>
          <span>Meta mensal de {fmtBRL(stats.metaMensal)}</span>
        </span>
        <span className="business-gauge" style={{ '--filled': `${Math.min(100, percent)}%` }}>
          <strong><CountUp value={percent} order={1} />%</strong><span>da meta</span>
        </span>
        <span className="business-forecast-footer">
          <span>{forecastReached ? 'Meta do mês atingida' : `Falta fechar ${fmtBRL(stats.faltaFecharMes)}`}
            {!forecastReached && stats.projFaltantesMes > 0 && <small> · ≈ {quantity(stats.projFaltantesMes, 'projeto', 'projetos')}</small>}
          </span>
          <Icon name="arrow-up-right" size={16} />
        </span>
      </ModuleLink>
      <MotionSequence className="business-routines">
        {rows.filter(row => isPageOn(modules, row.page)).map(row => (
          <ModuleLink key={row.page} page={row.page} goTo={goTo} intent={row.intent} className="dashboard-operation business-routine">
            <span className="business-routine-icon"><Icon name={row.icon} size={17} /></span>
            <span className="business-routine-copy"><strong>{row.label}</strong><small>{row.detail}</small></span>
            <span className={`business-status business-status-${row.tone}`}>{row.status}</span>
            <Icon name="chevron-right" size={14} className="business-chevron" />
          </ModuleLink>
        ))}
      </MotionSequence>
    </section>
  );
}
