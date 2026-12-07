import MotionSequence from '../components/ui/MotionSequence';
import CountUp from '../components/ui/CountUp';
import WaveTitle from '../components/ui/WaveTitle';
import SelectionTrack from '../components/ui/SelectionTrack';
import OverlayPresence from '../components/ui/OverlayPresence';
import MotionLayer from '../components/ui/MotionLayer';
import { useDialogFocus } from '../components/ui/useDialogFocus';
import { useOutreachDay } from '../hooks/useOutreachDay';
import { useState, useMemo, useEffect, useRef } from 'react';
import { useDash, sortData } from '../store/useStore';
import { CopyCell, EmptyState, NumberStepper } from '../components/shared';
import { getWaLink } from '../store/useStore';
import { leadHasValidSite } from '../utils/prequalUtils';
import LeadsFollowUpQueue from '../components/LeadsFollowUpQueue';
import LeadsCRMAnalytics from '../components/LeadsCRMAnalytics';
import { computePendingResponseLeads, wasApproachedOn, dailyOutreachGoal, computeLoteSummary, LEAD_STATUSES, QUAL_CHIP_LABELS, leadNeedsReply, isFollowUpDue, phoneDDD, leadStatusColor, isLeadClosed } from '../utils/crmAnalyticsUtils';
import CustomSelect from '../components/CustomSelect';
import { FEATURES } from '../config/features';
import './LeadsPage.css';
import LeadActionsMenu from '../components/LeadActionsMenu';
import { Button } from '../components/ui/Button';
import { Badge as StatusBadge } from '../components/ui/Badge';

const PAGE_SIZE_OPTIONS = [15, 30, 50, 100];

function getPaginationItems(currentPage, pagesCount) {
  if (pagesCount <= 7) {
    return Array.from({ length: pagesCount }, (_, i) => i + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', pagesCount];
  }
  if (currentPage >= pagesCount - 3) {
    return [1, '...', pagesCount - 4, pagesCount - 3, pagesCount - 2, pagesCount - 1, pagesCount];
  }
  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', pagesCount];
}

/* ─── Mobile Filter Sheet ─────────────────────────────────────────── */
function MobileFilterSheet({ open, onClose, children, hasActiveFilters, onClear }) {
  const panel = useRef(null);
  useDialogFocus(open, panel, onClose);
  return (
    <OverlayPresence identity={open}>
    <MotionLayer kind="scrim" className="mobile-filter-overlay" onClick={onClose}>
      <MotionLayer ref={panel} role="dialog" aria-modal="true" aria-label="Filtros" className="mobile-filter-sheet" onClick={e => e.stopPropagation()}>
        <div className="mobile-filter-sheet-header">
          <span>Filtros</span>
          <button className="mobile-drawer-close" aria-label="Fechar filtros" onClick={onClose}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 6 6 18M6 6l12 12"/>
            </svg>
          </button>
        </div>
        <div className="mobile-filter-sheet-body">
          {children}
        </div>
        <div className="mobile-filter-sheet-footer" style={{ display: 'flex', gap: 10 }}>
          {hasActiveFilters && (
            <button className="btn btn-secondary" style={{ flex: 1, color: 'var(--red)', borderColor: 'rgba(239, 68, 68, 0.2)', background: 'var(--red-bg)' }} onClick={() => { onClear(); onClose(); }}>Limpar</button>
          )}
          <button className="btn btn-primary" style={{ flex: hasActiveFilters ? 2 : 1 }} onClick={onClose}>Aplicar Filtros</button>
        </div>
      </MotionLayer>
    </MotionLayer>
    </OverlayPresence>
  );
}

/* ─── Pré-Qual: helpers de steps ────────────────────────────────────────────── */
const STEP_LABELS = { pagespeed: 'PageSpeed', instagram: 'Instagram', screenshot: 'Screenshot', ai: 'Qualificação IA' };
const STEP_ORDER = ['pagespeed', 'instagram', 'screenshot', 'ai'];

function StepRow({ stepKey, step }) {
  if (!step) return null;
  const label = STEP_LABELS[stepKey] || stepKey;
  const { status, count, mobile, desktop, followers, prioridade, error } = step;

  let detail = null;
  if (status === 'done') {
    if (stepKey === 'pagespeed') {
      detail = (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {mobile != null && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 10, height: 10 }}><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><path d="M12 18h.01"/></svg>
              {mobile}
            </span>
          )}
          {desktop != null && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 10, height: 10 }}><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
              {desktop}
            </span>
          )}
        </span>
      );
    }
    if (stepKey === 'instagram')  detail = followers != null ? (followers >= 1000 ? (followers/1000).toFixed(1)+'k' : followers) + ' seguidores' : null;
    if (stepKey === 'screenshot') detail = 'Capturado';
    if (stepKey === 'ai')         detail = prioridade ? `Prioridade ${prioridade}` : 'Qualificado';
  }
  if (status === 'skipped') detail = error || 'Ignorado';
  if (status === 'error')   detail = error || 'Erro';

  return (
    <div className={"prequal-step-row prequal-step-row--" + status}>
      <div className="prequal-step-icon">
        {status === 'running' && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 10, height: 10, animation: 'spin 1s linear infinite' }}><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>}
        {status === 'done'    && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><path d="M20 6 9 17l-5-5"/></svg>}
        {status === 'error'   && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><path d="M18 6 6 18M6 6l12 12"/></svg>}
        {status === 'skipped' && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 10, height: 10 }}><path d="M5 12h14"/></svg>}
      </div>
      <span className="prequal-step-label">{label}</span>
      {detail && <span className="prequal-step-detail">{detail}</span>}
    </div>
  );
}

/* ─── PreQual Progress Modal ──────────────────────────────────────────────── */
const STATUS_ICON = {
  pending: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14, color: 'var(--text3)', flexShrink: 0 }}>
      <circle cx="12" cy="12" r="10" />
    </svg>
  ),
  processing: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14, color: '#818cf8', animation: 'spin 1s linear infinite', flexShrink: 0 }}>
      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
    </svg>
  ),
  success: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: 'var(--green)', flexShrink: 0 }}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  ),
  skipped: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14, color: 'var(--amber)', flexShrink: 0 }}>
      <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
    </svg>
  ),
  error: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14, color: 'var(--red)', flexShrink: 0 }}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  ),
};

function PreQualProgressModal({ modal, onClose }) {
  if (!modal) return null;
  const { items, done, processed, skipped: skippedCount } = modal;
  const total = items.length;
  const doneCount = items.filter(i => ['success', 'error', 'skipped'].includes(i.status)).length;
  const progressPct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  const errorCount = items.filter(i => i.status === 'error').length;

  return (
    <div className="prequal-progress-overlay" onClick={done ? onClose : undefined}>
      <div className="prequal-progress-modal" onClick={e => e.stopPropagation()}>

        <div className="prequal-progress-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {!done ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 15, height: 15, color: '#818cf8', animation: 'spin 1s linear infinite' }}>
                <path d="M21 12a9 9 0 1 1-6.219-8.56" />
              </svg>
            ) : errorCount === 0 ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 15, height: 15, color: 'var(--green)' }}>
                <path d="M20 6 9 17l-5-5" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 15, height: 15, color: 'var(--amber)' }}>
                <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
            )}
            <span style={{ fontSize: 13, fontWeight: 600 }}>
              {done ? 'Pré-Qualificação Concluída' : 'Executando Pré-Qualificação...'}
            </span>
          </div>
          {done && (
            <button className="modal-close" onClick={onClose} style={{ position: 'static' }}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          )}
        </div>

        <div className="prequal-progress-bar-track">
          <div
            className="prequal-progress-bar-fill"
            style={{
              width: progressPct + '%',
              background: done && errorCount > 0
                ? 'linear-gradient(90deg, var(--green), var(--amber))'
                : done ? 'var(--green)'
                : 'linear-gradient(90deg, #6366f1, #8b5cf6)',
            }}
          />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text3)', margin: '0 20px 12px' }}>
          <span>{doneCount} de {total} processados</span>
          <span>{progressPct}%</span>
        </div>

        {modal.aiLimitWarning && (
          <div style={{ margin: '0 20px 12px', padding: '8px 12px', borderRadius: 8, background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.4)', fontSize: 12, color: 'var(--amber)', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14, flexShrink: 0 }}>
              <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
              <path d="M12 9v4M12 17h.01" />
            </svg>
            <span>{modal.aiLimitWarning}</span>
          </div>
        )}

        <div className="prequal-progress-list">
          {items.map(item => (
            <div key={item.id} className={"prequal-progress-item prequal-progress-item--" + item.status}>
              <div className="prequal-progress-item-icon">{STATUS_ICON[item.status]}</div>
              <div className="prequal-progress-item-body">
                <div className="prequal-progress-item-name">{item.name}</div>
                {item.site && (
                  <div className="prequal-progress-item-site">{item.site.replace(/^https?:\/\//, '')}</div>
                )}
                {/* Step log: visível durante processamento e após sucesso com steps */}
                {Object.keys(item.steps || {}).length > 0 && (
                  <div className="prequal-step-log">
                    {STEP_ORDER.map(key => <StepRow key={key} stepKey={key} step={item.steps[key]} />)}
                  </div>
                )}
                {item.status === 'success' && item.result && (
                  <div className="prequal-progress-item-tags">
                    {item.result.pagespeedMobile != null && (
                      <span className={"prequal-tag prequal-tag--" + (item.result.pagespeedMobile >= 90 ? 'green' : item.result.pagespeedMobile >= 50 ? 'amber' : 'red')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><path d="M12 18h.01"/></svg>
                        {item.result.pagespeedMobile}
                      </span>
                    )}
                    {item.result.pagespeedDesktop != null && (
                      <span className={"prequal-tag prequal-tag--" + (item.result.pagespeedDesktop >= 90 ? 'green' : item.result.pagespeedDesktop >= 50 ? 'amber' : 'red')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
                        {item.result.pagespeedDesktop}
                      </span>
                    )}
                    {item.result.hasInstagram && (
                      <span className="prequal-tag prequal-tag--pink" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
                        Instagram
                      </span>
                    )}
                    {item.result.hasScreenshot && (
                      <span className="prequal-tag prequal-tag--blue" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>
                        Screenshot
                      </span>
                    )}
                    {item.result.aiPrioridade && (
                      <span className={"prequal-tag prequal-tag--" + (item.result.aiPrioridade === 'alta' ? 'red' : item.result.aiPrioridade === 'media' ? 'amber' : 'green')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 10, height: 10 }}>
                          <path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3L12 3Z" />
                        </svg>
                        <span>IA ({item.result.aiPrioridade})</span>
                      </span>
                    )}
                  </div>
                )}
                {(item.status === 'skipped' || item.status === 'error') && item.reason && (
                  <div className="prequal-progress-item-reason">{item.reason}</div>
                )}
              </div>
              <div className="prequal-progress-item-badge">
                {item.status === 'pending' && <span style={{ fontSize: 10, color: 'var(--text3)' }}>Aguardando</span>}
                {item.status === 'processing' && <span style={{ fontSize: 10, color: '#818cf8' }}>Processando</span>}
                {item.status === 'success' && <span style={{ fontSize: 10, color: 'var(--green)' }}>OK</span>}
                {item.status === 'skipped' && <span style={{ fontSize: 10, color: 'var(--amber)' }}>Ignorado</span>}
                {item.status === 'error' && <span style={{ fontSize: 10, color: 'var(--red)' }}>Erro</span>}
              </div>
            </div>
          ))}
        </div>

        {done && (
          <div className="prequal-progress-footer">
            <div className="prequal-progress-summary">
              {processed > 0 && (
                <span className="prequal-summary-chip prequal-summary-chip--green">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><path d="M20 6 9 17l-5-5"/></svg>
                  {processed} qualificado{processed > 1 ? 's' : ''}
                </span>
              )}
              {errorCount > 0 && (
                <span className="prequal-summary-chip prequal-summary-chip--red">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><path d="M18 6 6 18M6 6l12 12"/></svg>
                  {errorCount} com erro
                </span>
              )}
              {skippedCount > 0 && (
                <span className="prequal-summary-chip prequal-summary-chip--amber">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 10, height: 10 }}><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                  {skippedCount} ignorado{skippedCount > 1 ? 's' : ''}
                </span>
              )}
            </div>
            <button className="btn btn-primary" style={{ fontSize: 12, padding: '7px 20px' }} onClick={onClose}>
              Fechar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const formatLeadCount = value => Math.round(value).toLocaleString('pt-BR');

// ── Filtros persistentes: sobrevivem à troca de página e ao recarregar ───────
const FILTERS_STORAGE_KEY = 'msk_leads_filters_v1';
const DEFAULT_FILTERS = {
  search: '', status: '', nicho: '', cidade: '', lote: '', ddd: '',
  prequalFilter: '', quickFilter: '', sort: 'criadoDesc', pageSize: 30,
};

function loadInitialFilters() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(FILTERS_STORAGE_KEY) || '{}') || {};
  } catch {
    stored = {};
  }
  // Atalhos de outros módulos (ex.: Dashboard → "Leads novos") substituem os filtros.
  const intent = useDash.getState().navIntent;
  if (intent?.page === 'leads' && intent.filters) {
    return { ...DEFAULT_FILTERS, pageSize: stored.pageSize || DEFAULT_FILTERS.pageSize, ...intent.filters };
  }
  return { ...DEFAULT_FILTERS, ...stored };
}

// Agrupa valores ignorando maiúsculas/espaços e mantém a grafia mais usada.
function uniqueCaseInsensitive(values) {
  const map = new Map();
  for (const raw of values) {
    const value = (raw || '').trim();
    if (!value) continue;
    const key = value.toLocaleLowerCase('pt-BR');
    const entry = map.get(key) || { counts: new Map() };
    entry.counts.set(value, (entry.counts.get(value) || 0) + 1);
    map.set(key, entry);
  }
  return Array.from(map.values())
    .map(({ counts }) => [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0])
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

const sameText = (a, b) => (a || '').trim().toLocaleLowerCase('pt-BR') === (b || '').trim().toLocaleLowerCase('pt-BR');

export default function LeadsPage() {
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const data = useDash(s => s.data);
  const configData = useDash(s => s.configData);
  const openModal = useDash(s => s.openModal);
  const deleteItem = useDash(s => s.deleteItem);
  const selectedItems = useDash(s => s.selectedItems);
  const toggleSelect = useDash(s => s.toggleSelect);
  const selectAll = useDash(s => s.selectAll);
  const convertLeadToCliente = useDash(s => s.convertLeadToCliente);
  const openLeadCliente = useDash(s => s.openLeadCliente);
  const runPreQualification = useDash(s => s.runPreQualification);
  const saveLead = useDash(s => s.saveLead);
  const logLeadContact = useDash(s => s.logLeadContact);
  const toggleLeadBotBarreira = useDash(s => s.toggleLeadBotBarreira);
  const saveLeadFilter = useDash(s => s.saveLeadFilter);
  const deleteLeadFilter = useDash(s => s.deleteLeadFilter);
  const setFilteredLeadIds = useDash(s => s.setFilteredLeadIds);

  const prequalModal = useDash(s => s.prequalModal);
  const setPrequalModal = useDash(s => s.setPrequalModal);
  const isPrequaling = prequalModal !== null && !prequalModal.done;

  const [viewMode, setViewMode] = useState('list');
  const effectiveViewMode = (
    (viewMode === 'kanban' && !FEATURES.LEADS_KANBAN) ||
    (viewMode === 'fila' && !FEATURES.LEADS_FILA) ||
    (viewMode === 'analytics' && !FEATURES.LEADS_ANALYTICS)
  ) ? 'list' : viewMode;
  const hasAlternativeViews = FEATURES.LEADS_KANBAN || FEATURES.LEADS_FILA || FEATURES.LEADS_ANALYTICS;
  const [initialFilters] = useState(loadInitialFilters);
  const [search, setSearch] = useState(initialFilters.search);
  const [status, setStatus] = useState(initialFilters.status);
  const [nicho, setNicho] = useState(initialFilters.nicho);
  const [cidade, setCidade] = useState(initialFilters.cidade);
  const [loteFilter, setLoteFilter] = useState(initialFilters.lote);
  const [ddd, setDdd] = useState(initialFilters.ddd);
  const [prequalFilter, setPrequalFilter] = useState(initialFilters.prequalFilter);
  // 'abordadosHoje' | 'aguardandoRetorno' (responderam, sua vez) | 'retornos' | 'botBarreira'
  const [quickFilter, setQuickFilter] = useState(initialFilters.quickFilter);
  const [sort, setSort] = useState(initialFilters.sort);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(initialFilters.pageSize);
  const clearBulk = useDash(s => s.clearBulk);
  const selectIds = useDash(s => s.selectIds);

  // O atalho vindo de outro módulo já foi aplicado no estado inicial.
  useEffect(() => { useDash.getState().consumeNavIntent('leads'); }, []);

  useEffect(() => {
    try {
      localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify({
        search, status, nicho, cidade, lote: loteFilter, ddd, prequalFilter, quickFilter, sort,
        pageSize: Number(pageSize) || DEFAULT_FILTERS.pageSize,
      }));
    } catch { /* armazenamento indisponível: filtros só nesta sessão */ }
  }, [search, status, nicho, cidade, loteFilter, ddd, prequalFilter, quickFilter, sort, pageSize]);

  // Seleção só vale para o que está visível: mudar filtros limpa a seleção,
  // evitando ações em massa sobre leads ocultos.
  const filtersKey = [search, status, nicho, cidade, loteFilter, ddd, prequalFilter, quickFilter].join('|');
  const lastFiltersKey = useRef(filtersKey);
  useEffect(() => {
    if (lastFiltersKey.current === filtersKey) return;
    lastFiltersKey.current = filtersKey;
    if (useDash.getState().currentBulkCol === 'leads') clearBulk();
  }, [filtersKey, clearBulk]);
  const [columnSort, setColumnSort] = useState({ key: null, direction: 'asc' });
  const [filterOpen, setFilterOpen] = useState(false);
  const [statusMenuLeadId, setStatusMenuLeadId] = useState(null);
  const [undoAction, setUndoAction] = useState(null);
  const [savingFilterOpen, setSavingFilterOpen] = useState(false);
  const [savingFilterName, setSavingFilterName] = useState('');
  const [showLoteSummary, setShowLoteSummary] = useState(false);
  const [pendingWaLead, setPendingWaLead] = useState(null);
  const [waPromptLead, setWaPromptLead] = useState(null);

  useEffect(() => {
    if (!pendingWaLead) return;
    const checkReturn = () => {
      if (document.visibilityState && document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - pendingWaLead.clickedAt;
      if (elapsed <= 10 * 60 * 1000) {
        setWaPromptLead(pendingWaLead);
      }
      setPendingWaLead(null);
    };
    const onVisChange = () => {
      if (document.visibilityState === 'visible') checkReturn();
    };
    window.addEventListener('focus', checkReturn);
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      window.removeEventListener('focus', checkReturn);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [pendingWaLead]);

  const handleWaClick = (lead, e) => {
    if (e) e.stopPropagation();
    setWaPromptLead(null);
    setPendingWaLead({
      id: lead.id,
      nome: lead.nome || 'Lead',
      status: lead.status || 'Novo',
      clickedAt: Date.now(),
    });
  };

  useEffect(() => {
    const onCustomWaClick = (ev) => {
      if (ev?.detail?.id) {
        setWaPromptLead(null);
        setPendingWaLead({
          id: ev.detail.id,
          nome: ev.detail.nome || 'Lead',
          status: ev.detail.status || 'Novo',
          clickedAt: Date.now(),
        });
      }
    };
    window.addEventListener('msk:wa-clicked', onCustomWaClick);
    return () => window.removeEventListener('msk:wa-clicked', onCustomWaClick);
  }, []);

  const handleConfirmWaSent = async () => {
    if (!waPromptLead) return;
    const lead = (data.leads || []).find(l => l.id === waPromptLead.id);
    setWaPromptLead(null);
    if (!lead) return;
    const prevSnapshot = { ...lead, interacoes: [...(lead.interacoes || [])], historicoStatus: [...(lead.historicoStatus || [])] };
    const isNovo = (lead.status || 'Novo') === 'Novo';
    const tipo = isNovo ? 'abordagem_inicial' : 'follow_up';
    const novoStatus = isNovo ? 'Abordado' : (lead.status || 'Abordado');
    await logLeadContact(lead.id, {
      tipo,
      texto: isNovo ? 'Abordagem via WhatsApp' : 'Follow-up via WhatsApp',
      novoStatus,
    });
    setUndoAction({
      id: Date.now(),
      label: `Contato registrado para "${lead.nome || 'Lead'}" (${novoStatus})`,
      onUndo: async () => {
        await saveLead({
          id: lead.id,
          status: prevSnapshot.status || 'Novo',
          interacoes: prevSnapshot.interacoes,
          historicoStatus: prevSnapshot.historicoStatus,
          dataAbordagem: prevSnapshot.dataAbordagem || null,
          ultimoContato: prevSnapshot.ultimoContato || null,
          proximoContato: prevSnapshot.proximoContato || null,
        }, { restoreHistory: true, keepOpen: true });
      },
    });
  };

  const loteSummary = useMemo(() => computeLoteSummary(data.leads), [data.leads]);

  useEffect(() => {
    if (!undoAction) return;
    const t = setTimeout(() => setUndoAction(null), 8000);
    return () => clearTimeout(t);
  }, [undoAction]);

  useEffect(() => {
    if (!statusMenuLeadId) return;
    const closeMenu = () => setStatusMenuLeadId(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, [statusMenuLeadId]);

  const hasActiveFilters = !!(search || status || nicho || cidade || loteFilter || ddd || prequalFilter || quickFilter || sort !== 'criadoDesc');

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (search) count++;
    if (status) count++;
    if (nicho) count++;
    if (cidade) count++;
    if (loteFilter) count++;
    if (ddd) count++;
    if (prequalFilter) count++;
    if (quickFilter) count++;
    if (sort !== 'criadoDesc') count++;
    return count;
  }, [search, status, nicho, cidade, loteFilter, ddd, prequalFilter, quickFilter, sort]);

  // Métricas para os filtros rápidos e meta do dia
  const today = useOutreachDay();
  const approachedToday = useMemo(() => new Set(data.leads.filter(lead => wasApproachedOn(lead, today)).map(lead => lead.id)), [data.leads, today]);
  const metaAbordagensDia = dailyOutreachGoal(configData);
  const aguardandoRetorno = useMemo(() => computePendingResponseLeads(data.leads), [data.leads]);
  const retornosPendentes = useMemo(() => (data.leads || []).filter(l => isFollowUpDue(l, today)).length, [data.leads, today]);
  const botBarreiraCount = useMemo(() => (data.leads || []).filter(l => l.botBarreira).length, [data.leads]);

  const cidadesDisponiveis = useMemo(() => uniqueCaseInsensitive((data.leads || []).map(l => l.cidade)), [data.leads]);
  const lotesDisponiveis = useMemo(() => uniqueCaseInsensitive((data.leads || []).map(l => l.lote)), [data.leads]);
  // Nichos configurados + nichos presentes nos leads (ex.: vindos de importação).
  const nichosDisponiveis = useMemo(() => {
    const extras = uniqueCaseInsensitive((data.leads || []).map(l => l.nicho))
      .filter(n => !(configData.nichos || []).some(c => sameText(c, n)));
    return [...(configData.nichos || []), ...extras];
  }, [data.leads, configData.nichos]);

  const handleClearFilters = () => {
    setSearch('');
    setStatus('');
    setNicho('');
    setCidade('');
    setLoteFilter('');
    setDdd('');
    setPrequalFilter('');
    setQuickFilter('');
    setSort('criadoDesc');
    setPage(1);
    setColumnSort({ key: null, direction: 'asc' });
  };

  const resolvedPageSize = Math.max(1, parseInt(pageSize, 10) || 30);
  const { totalLeadsNovos, totalLeadsAbordados, totalLeadsFollowUp, totalLeadsEmNegociacao, totalLeadsPerdidos, totalLeadsFechados, list, paginated, totalItems, totalPages, safePage } = useMemo(() => {
    const leads = data.leads;
    const totals = {
      totalLeadsNovos: leads.filter(l => (l.status || 'Novo') === 'Novo').length,
      totalLeadsAbordados: leads.filter(l => l.status === 'Abordado').length,
      totalLeadsFollowUp: leads.filter(l => l.status === 'Follow-up').length,
      totalLeadsEmNegociacao: leads.filter(l => l.status === 'Em negociação').length,
      totalLeadsPerdidos: leads.filter(l => l.status === 'Perdido').length,
      totalLeadsFechados: leads.filter(l => l.status === 'Fechado').length,
    };

    const q = search.trim().toLowerCase();
    const qDigits = search.replace(/\D/g, '');
    const dddDigits = ddd.replace(/\D/g, '');
    let filtered = leads.filter((l) => {
      if (q) {
        const textHit = [l.nome, l.nicho, l.cidade, l.lote, l.site].some(v => (v || '').toLowerCase().includes(q));
        // Telefone: compara só dígitos (ignora máscara), a partir de 3 dígitos digitados.
        const phoneHit = qDigits.length >= 3 && (l.telefone || '').replace(/\D/g, '').includes(qDigits);
        if (!textHit && !phoneHit) return false;
      }
      if (status && (l.status || 'Novo') !== status) return false;
      if (nicho && !sameText(l.nicho, nicho)) return false;
      if (cidade && !sameText(l.cidade, cidade)) return false;
      if (loteFilter === '__SEM_LOTE__' && (l.lote || '').trim() !== '') return false;
      if (loteFilter && loteFilter !== '__SEM_LOTE__' && !sameText(l.lote, loteFilter)) return false;
      // DDD ignora máscara e o DDI 55.
      if (dddDigits && !phoneDDD(l.telefone).startsWith(dddDigits)) return false;
      if (prequalFilter === 'sim' && !l.prequalData) return false;
      if (prequalFilter === 'nao' && l.prequalData) return false;
      // Filtros rápidos
      if (quickFilter === 'abordadosHoje' && !approachedToday.has(l.id)) return false;
      if (quickFilter === 'aguardandoRetorno' && !leadNeedsReply(l)) return false;
      if (quickFilter === 'retornos' && !isFollowUpDue(l, today)) return false;
      if (quickFilter === 'botBarreira' && !l.botBarreira) return false;
      return true;
    });

    filtered = sortData(filtered, sort);
    if (quickFilter === 'retornos' && sort === 'criadoDesc' && !columnSort.key) {
      // Na ordenação padrão, retornos mais atrasados primeiro.
      filtered = [...filtered].sort((a, b) => (a.proximoContato || '').localeCompare(b.proximoContato || ''));
    }
    if (columnSort.key) {
      filtered = [...filtered].sort((a, b) => {
        const aValue = (a[columnSort.key] || '').toString().toLowerCase();
        const bValue = (b[columnSort.key] || '').toString().toLowerCase();
        const result = aValue.localeCompare(bValue, 'pt-BR');
        return columnSort.direction === 'asc' ? result : -result;
      });
    }

    const tItems = filtered.length;
    const tPages = Math.max(1, Math.ceil(tItems / resolvedPageSize));
    const sPage = Math.min(page, tPages);
    const pag = filtered.slice((sPage - 1) * resolvedPageSize, sPage * resolvedPageSize);

    return { ...totals, list: filtered, paginated: pag, totalItems: tItems, totalPages: tPages, safePage: sPage };
  }, [data.leads, search, status, nicho, cidade, loteFilter, ddd, prequalFilter, quickFilter, approachedToday, today, sort, columnSort, page, resolvedPageSize]);

  useEffect(() => {
    setFilteredLeadIds(list.map(l => l.id));
  }, [list, setFilteredLeadIds]);

  const kanbanFilteredLeads = useMemo(() => {
    let filtered = (data.leads || []).filter((l) => {
      const q = search.trim().toLowerCase();
      if (q && ![l.nome, l.nicho, l.cidade, l.site, l.telefone].some(v => (v || '').toLowerCase().includes(q))) return false;
      if (nicho && !sameText(l.nicho, nicho)) return false;
      if (cidade && !sameText(l.cidade, cidade)) return false;
      if (ddd && !phoneDDD(l.telefone).startsWith(ddd.replace(/\D/g, ''))) return false;
      if (prequalFilter === 'sim' && !l.prequalData) return false;
      if (prequalFilter === 'nao' && l.prequalData) return false;
      if (quickFilter === 'abordadosHoje' && !approachedToday.has(l.id)) return false;
      if (quickFilter === 'aguardandoRetorno' && !leadNeedsReply(l)) return false;
      if (quickFilter === 'retornos' && !isFollowUpDue(l, today)) return false;
      if (quickFilter === 'botBarreira' && !l.botBarreira) return false;
      return true;
    });
    return sortData(filtered, sort);
  }, [data.leads, search, nicho, cidade, ddd, prequalFilter, quickFilter, approachedToday, today, sort]);

  const totalLeads = data.leads.length;
  const pageIds = paginated.map(x => x.id).join(',');
  const selectedSet = useMemo(() => new Set(selectedItems), [selectedItems]);
  const allPageSelected = paginated.length > 0 && paginated.every(p => selectedSet.has(p.id));
  const allFilteredSelected = list.length > 0 && list.every(p => selectedSet.has(p.id));

  const updateFilter = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
    if (setter === setSort) setColumnSort({ key: null, direction: 'asc' });
  };

  const handleColumnSort = (key) => {
    setColumnSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const sortIndicator = (key) => {
    if (columnSort.key !== key) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 11, height: 11, verticalAlign: '-1px', marginLeft: 3 }}>
          <path d="m7 15 5 5 5-5M7 9l5-5 5 5" />
        </svg>
      );
    }
    return columnSort.direction === 'asc' ? (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 11, height: 11, verticalAlign: '-1px', marginLeft: 3 }}>
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    ) : (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 11, height: 11, verticalAlign: '-1px', marginLeft: 3 }}>
        <path d="M12 5v14M18 13l-6 6-6-6" />
      </svg>
    );
  };

  const copyLeadInfo = async (l) => {
    const lines = [
      `Nome: ${l.nome || ''}`,
      `Telefone: ${l.telefone || ''}`,
      `Nicho: ${l.nicho || ''}`,
      `Site: ${l.site || ''}`,
      `Status: ${l.status || ''}`,
      `Qualificação: ${l.observacoes || ''}`
    ];

    if (l.prequalData) {
      lines.push('\n--- PRÉ-QUALIFICAÇÃO ---');
      const pq = l.prequalData;
      if (pq.site) lines.push(`Site Qualificado: ${pq.site}`);
      if (pq.instagram) lines.push(`Instagram: ${pq.instagram}`);
      if (pq.pagespeed?.mobile) lines.push(`PageSpeed Mobile: ${pq.pagespeed.mobile}%`);
      if (pq.pagespeed?.desktop) lines.push(`PageSpeed Desktop: ${pq.pagespeed.desktop}%`);
      if (pq.instagramData) {
        const inst = pq.instagramData;
        if (inst.followers !== null && inst.followers !== undefined) {
          lines.push(`Seguidores: ${inst.followers.toLocaleString('pt-BR')}`);
        }
        if (inst.bio) lines.push(`Bio: ${inst.bio}`);
        if (inst.bioLink) lines.push(`Link na Bio: ${inst.bioLink}`);
        if (inst.lastPost) lines.push(`Último Post: ${inst.lastPost}`);
      }
      if (pq.prequalizedAt) {
        lines.push(`Qualificado em: ${new Date(pq.prequalizedAt).toLocaleString('pt-BR')}`);
      }
    }

    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      useDash.getState().toast('Dados copiados!');
    } catch {
      useDash.getState().toast('Falha ao copiar.', 'error');
    }
  };

  const handleChangeStatus = async (lead, nextStatus, e) => {
    if (e) e.stopPropagation();
    const currentStatus = lead.status || 'Novo';
    if (nextStatus === currentStatus) {
      setStatusMenuLeadId(null);
      return;
    }
    setStatusMenuLeadId(null);
    // Todo lead fechado vira cliente: "Fechado" abre o assistente de fechamento.
    if (nextStatus === 'Fechado') {
      convertLeadToCliente(lead.id);
      return;
    }
    const prevLeadSnapshot = { ...lead };
    const hadScreenshot = nextStatus === 'Perdido' && !!lead.prequalData?.screenshotPath;
    // Grava só o status (não reescreve o lead inteiro com campos de tela).
    await saveLead({ id: lead.id, status: nextStatus });
    setUndoAction({
      id: Date.now(),
      label: `Status de "${lead.nome || 'Lead'}" alterado para ${nextStatus}${hadScreenshot ? ' (print removido)' : ''}`,
      onUndo: async () => {
        await saveLead({ id: lead.id, status: currentStatus, historicoStatus: prevLeadSnapshot.historicoStatus || [] }, { restoreHistory: true });
      },
    });
  };

  const outreachFilter = (
    <button type="button" className={`leads-quick-btn outreach-filter ${quickFilter === 'abordadosHoje' ? 'active' : ''}`}
      aria-pressed={quickFilter === 'abordadosHoje'}
      aria-label={`Abordados hoje: ${approachedToday.size} de ${metaAbordagensDia} leads`}
      title="Filtrar os leads abordados hoje"
      onClick={() => { setQuickFilter(q => q === 'abordadosHoje' ? '' : 'abordadosHoje'); setPage(1); }}>
      Abordados hoje <strong>{approachedToday.size}/{metaAbordagensDia}</strong>
    </button>
  );

  return (
    <div className="leads-list-page">
      {/* ─── DESKTOP HEADER BAR ────────────────────────────────────── */}
      <div className="leads-page-header desktop-only">
        <div className="leads-page-header-left">
          <div className="leads-page-title-wrap" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <WaveTitle className="leads-page-title page-title">Leads & CRM</WaveTitle>
            <span className="leads-page-count-badge">
              <CountUp value={totalLeads} format={formatLeadCount} /> leads
            </span>
          </div>
          <p className="leads-page-description">Organize sua prospecção e acompanhe cada oportunidade.</p>
        </div>

        <div className="leads-page-header-right">
          {/* Alternador de Visualização em Segmented Pill */}
          {hasAlternativeViews && (
            <div className="pill-tab-group">
              <button className={`pill-tab-btn ${effectiveViewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')} title="Visualização em Lista">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
                <span>Lista</span>
              </button>
              {FEATURES.LEADS_KANBAN && (
                <button className={`pill-tab-btn ${effectiveViewMode === 'kanban' ? 'active' : ''}`} onClick={() => setViewMode('kanban')} title="Visualização em Kanban">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                  <span>Kanban</span>
                </button>
              )}
              {FEATURES.LEADS_FILA && (
                <button className={`pill-tab-btn ${effectiveViewMode === 'fila' ? 'active' : ''}`} onClick={() => setViewMode('fila')} title="Fila do Dia">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                  <span>Fila do Dia</span>
                </button>
              )}
              {FEATURES.LEADS_ANALYTICS && (
                <button className={`pill-tab-btn ${effectiveViewMode === 'analytics' ? 'active' : ''}`} onClick={() => setViewMode('analytics')} title="Dashboard Analytics">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                  <span>Analytics</span>
                </button>
              )}
            </div>
          )}

          <Button variant="secondary"
            onClick={() => setShowLoteSummary(s => !s)}
            aria-expanded={showLoteSummary}
            title="Ver desempenho e taxas por lote"
            style={showLoteSummary ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : {}}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}>
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
              <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
              <line x1="12" y1="22.08" x2="12" y2="12"/>
            </svg>
            <span>Resumo por Lote</span>
          </Button>

          <Button variant="secondary" onClick={() => openModal('csvInfo')} title="Importar arquivo CSV de leads">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 14, height: 14 }}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span>Importar CSV</span>
          </Button>

          <Button variant="primary" onClick={() => openModal('lead')} title="Adicionar novo lead">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 14, height: 14 }}><path d="M12 5v14M5 12h14" /></svg>
            <span>Novo Lead</span>
          </Button>
        </div>
      </div>

      {/* ─── RESUMO POR LOTE (T3.7 - painel recolhível) ────────── */}
      {effectiveViewMode === 'list' && showLoteSummary && (
        <div className="leads-lote-summary"
          style={{
            background: 'var(--bg2)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            padding: 16,
            marginBottom: 16,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)' }}>Resumo por Lote</span>
              <span style={{ fontSize: 11, color: 'var(--text3)' }}>
                Clique em um lote para filtrar a lista
              </span>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setShowLoteSummary(false)}
              style={{ fontSize: 11, padding: '3px 10px' }}
            >
              Recolher
            </button>
          </div>

          <div className="table-wrap" style={{ margin: 0 }}>
            <table style={{ fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Lote</th>
                  <th style={{ textAlign: 'right' }}>Leads</th>
                  <th style={{ textAlign: 'right' }}>Abordados</th>
                  <th style={{ textAlign: 'right' }}>Respostas</th>
                  <th style={{ textAlign: 'right' }}>Bot no WhatsApp</th>
                  <th style={{ textAlign: 'right' }}>Em negociação</th>
                  <th style={{ textAlign: 'right' }}>Fechados</th>
                </tr>
              </thead>
              <MotionSequence as="tbody">
                {loteSummary.map(row => {
                  const filterVal = row.isSemLote ? '__SEM_LOTE__' : row.lote;
                  const isSelected = loteFilter === filterVal;
                  return (
                    <tr
                      key={filterVal}
                      onClick={() => {
                        setLoteFilter(curr => curr === filterVal ? '' : filterVal);
                        setPage(1);
                      }}
                      style={{
                        cursor: 'pointer',
                        background: isSelected ? 'rgba(99,102,241,0.12)' : undefined,
                      }}
                    >
                      <td style={{ fontWeight: 600, color: isSelected ? 'var(--accent)' : 'var(--text)' }}>
                        {row.lote}
                        {isSelected && <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--accent)' }}>• filtrado</span>}
                      </td>
                      <td style={{ textAlign: 'right', fontWeight: 600 }}>{row.total}</td>
                      <td style={{ textAlign: 'right' }}>
                        {row.abordados} <span style={{ color: 'var(--text3)', fontSize: 11 }}>({row.taxaAbordagem}%)</span>
                      </td>
                      <td style={{ textAlign: 'right', color: row.respostas > 0 ? 'var(--green)' : 'var(--text2)', fontWeight: row.respostas > 0 ? 600 : 400 }}>
                        {row.respostas} <span style={{ color: 'var(--text3)', fontSize: 11, fontWeight: 400 }}>({row.taxaResposta}%)</span>
                      </td>
                      <td style={{ textAlign: 'right', color: row.botBarreira > 0 ? 'var(--amber)' : 'var(--text2)' }}>
                        {row.botBarreira} <span style={{ color: 'var(--text3)', fontSize: 11 }}>({row.taxaBot}%)</span>
                      </td>
                      <td style={{ textAlign: 'right', color: row.emNegociacao > 0 ? '#a855f7' : 'var(--text2)' }}>
                        {row.emNegociacao}
                      </td>
                      <td style={{ textAlign: 'right', color: row.fechados > 0 ? 'var(--green)' : 'var(--text2)', fontWeight: row.fechados > 0 ? 700 : 400 }}>
                        {row.fechados} <span style={{ color: 'var(--text3)', fontSize: 11, fontWeight: 400 }}>({row.taxaFechamento}%)</span>
                      </td>
                    </tr>
                  );
                })}
              </MotionSequence>
            </table>
          </div>
        </div>
      )}

      {/* ─── FILTERS & SEARCH TOOLBAR (LIST VIEW ONLY) ────────── */}
      {effectiveViewMode === 'list' && (
        <div className="leads-toolbar desktop-only">
          {/* Busca e filtros rápidos; quantidade por página no cabeçalho da tabela. */}
          <div className="leads-toolbar-row leads-toolbar-row-top">
            <div className="leads-search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="leads-search-icon">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
              <input
                className="leads-search-input" aria-label="Buscar leads"
                placeholder="Buscar leads por nome, telefone, nicho, cidade ou site..."
                value={search}
                onChange={updateFilter(setSearch)}
              />
              {search && (
                <button
                  type="button"
                  className="leads-search-clear"
                  onClick={() => { setSearch(''); setPage(1); }}
                  title="Limpar busca"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 12, height: 12 }}>
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            <div className="leads-quick-filters">
              {outreachFilter}

              <button
                type="button"
                aria-pressed={quickFilter === 'aguardandoRetorno'}
                className={`leads-quick-btn ${quickFilter === 'aguardandoRetorno' ? 'active' : ''}`}
                onClick={() => { setQuickFilter(q => q === 'aguardandoRetorno' ? '' : 'aguardandoRetorno'); setPage(1); }}
                title="Leads cuja última mensagem foi deles: a próxima resposta é sua"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>Responderam</span>
                {aguardandoRetorno > 0 && <span className="leads-quick-badge">{aguardandoRetorno}</span>}
              </button>

              <button
                type="button"
                aria-pressed={quickFilter === 'retornos'}
                className={`leads-quick-btn ${quickFilter === 'retornos' ? 'active' : ''}`}
                onClick={() => { setQuickFilter(q => q === 'retornos' ? '' : 'retornos'); setPage(1); }}
                title="Leads com retorno agendado para hoje ou atrasado"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <span>Retornos</span>
                {retornosPendentes > 0 && <span className="leads-quick-badge">{retornosPendentes}</span>}
              </button>

              <button
                type="button"
                aria-pressed={quickFilter === 'botBarreira'}
                className={`leads-quick-btn ${quickFilter === 'botBarreira' ? 'active' : ''}`}
                onClick={() => { setQuickFilter(q => q === 'botBarreira' ? '' : 'botBarreira'); setPage(1); }}
                title="Filtrar leads com barreira de atendimento automático (Bot no WhatsApp)"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <rect x="3" y="11" width="18" height="10" rx="2" />
                  <circle cx="12" cy="5" r="2" />
                  <path d="M12 7v4" />
                  <line x1="8" y1="16" x2="8" y2="16" />
                  <line x1="16" y1="16" x2="16" y2="16" />
                </svg>
                <span>Bot no WhatsApp</span>
                {botBarreiraCount > 0 && <span className="leads-quick-badge">{botBarreiraCount}</span>}
              </button>
            </div>
            <Button size="sm" className="leads-filter-toggle" aria-expanded={filtersExpanded} aria-controls="leads-desktop-filters" onClick={() => setFiltersExpanded(v => !v)}>Filtros e ordenação {activeFiltersCount > 0 ? '(' + activeFiltersCount + ')' : ''}</Button>
          </div>

          {/* Linha 2: Barra de Chips de Filtro e Ordenação */}
          <div className={`leads-toolbar-row leads-toolbar-row-bottom ${filtersExpanded ? '' : 'is-collapsed'}`} id="leads-desktop-filters">
            <div className="leads-chips-group">
              {/* Lote */}
              <CustomSelect
                variant="chip"
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                    <polyline points="3.27 6.96 12 12.01 20.73 6.96"/>
                    <line x1="12" y1="22.08" x2="12" y2="12"/>
                  </svg>
                }
                label="Lote:"
                value={loteFilter}
                onChange={updateFilter(setLoteFilter)}
                title="Filtrar por Lote"
                placeholder="Todos"
                options={[
                  { value: '', label: 'Todos' },
                  ...lotesDisponiveis.map(item => ({ value: item, label: item })),
                  { value: '__SEM_LOTE__', label: 'Sem lote' },
                ]}
              />

              {/* Cidade */}
              <CustomSelect
                variant="chip"
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/>
                    <circle cx="12" cy="10" r="3"/>
                  </svg>
                }
                label="Cidade:"
                value={cidade}
                onChange={updateFilter(setCidade)}
                title="Filtrar por Cidade"
                placeholder="Todas"
                options={[
                  { value: '', label: 'Todas' },
                  ...cidadesDisponiveis.map(item => ({ value: item, label: item }))
                ]}
              />

              {/* Status */}
              <CustomSelect
                variant="chip"
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                }
                label="Status:"
                value={status}
                onChange={updateFilter(setStatus)}
                title="Filtrar por Status"
                placeholder="Todos"
                options={[
                  { value: '', label: 'Todos' },
                  ...LEAD_STATUSES.map(item => ({ value: item, label: item }))
                ]}
              />

              {/* Nicho */}
              <CustomSelect
                variant="chip"
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                    <line x1="7" y1="7" x2="7.01" y2="7" />
                  </svg>
                }
                label="Nicho:"
                value={nicho}
                onChange={updateFilter(setNicho)}
                title="Filtrar por Nicho"
                placeholder="Todos"
                options={[
                  { value: '', label: 'Todos' },
                  ...nichosDisponiveis.map(item => ({ value: item, label: item }))
                ]}
              />

              {/* DDD */}
              <label className={`filter-chip ${ddd ? 'active' : ''}`} title="Filtrar por DDD" style={{ cursor: 'text' }}>
                <span className="filter-chip-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                  </svg>
                </span>
                <span className="filter-chip-label">DDD:</span>
                <input
                  className="filter-chip-input"
                  placeholder="Ex: 11"
                  value={ddd}
                  onChange={updateFilter(setDdd)}
                  maxLength={3}
                />
              </label>

              {/* Pré-Qualificação */}
              <CustomSelect
                variant="chip"
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                  </svg>
                }
                label="Pré-Qual:"
                value={prequalFilter}
                onChange={updateFilter(setPrequalFilter)}
                title="Filtrar por Pré-Qualificação"
                placeholder="Todas"
                options={[
                  { value: '', label: 'Todas' },
                  { value: 'sim', label: 'Qualificados' },
                  { value: 'nao', label: 'Sem qualificação' }
                ]}
              />
            </div>

            <div className="leads-chips-actions">
              {/* Ordenação */}
              <CustomSelect
                variant="chip"
                icon={
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <path d="m3 16 4 4 4-4" />
                    <path d="M7 20V4" />
                    <path d="m21 8-4-4-4 4" />
                    <path d="M17 4v16" />
                  </svg>
                }
                label="Ordenar:"
                value={sort}
                onChange={updateFilter(setSort)}
                title="Ordenar lista"
                options={[
                  { value: 'criadoDesc', label: 'Mais recentes' },
                  { value: 'criadoAsc', label: 'Mais antigos' },
                  { value: 'nomeAz', label: 'Nome A-Z' },
                  { value: 'nomeZa', label: 'Nome Z-A' },
                  { value: 'modificadoDesc', label: 'Última modificação' }
                ]}
              />

              {/* Limpar Filtros */}
              {hasActiveFilters && (
                <>
                  {!savingFilterOpen ? (
                    <button
                      type="button"
                      className="filter-chip"
                      onClick={() => {
                        const parts = [loteFilter && loteFilter !== '__SEM_LOTE__' ? loteFilter : '', cidade, nicho, status].filter(Boolean);
                        setSavingFilterName(parts.join(' • ') || 'Meu filtro');
                        setSavingFilterOpen(true);
                      }}
                      title="Salvar combinação de filtros atual"
                      style={{ cursor: 'pointer', color: 'var(--accent)', borderColor: 'color-mix(in srgb, var(--accent) 35%, var(--border))', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 12, height: 12 }}>
                        <path d="M12 5v14M5 12h14" />
                      </svg>
                      <span>Salvar filtro</span>
                    </button>
                  ) : (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <input
                        className="form-input"
                        style={{ height: 28, fontSize: 11, padding: '2px 8px', width: 140 }}
                        placeholder="Nome do filtro..."
                        value={savingFilterName}
                        onChange={e => setSavingFilterName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            saveLeadFilter(savingFilterName, { status, nicho, cidade, lote: loteFilter, ddd, prequalFilter, quickFilter, search, sort });
                            setSavingFilterOpen(false);
                          }
                          if (e.key === 'Escape') setSavingFilterOpen(false);
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        style={{ padding: '4px 8px', fontSize: 11 }}
                        onClick={() => {
                          saveLeadFilter(savingFilterName, { status, nicho, cidade, lote: loteFilter, ddd, prequalFilter, quickFilter, search, sort });
                          setSavingFilterOpen(false);
                        }}
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        style={{ padding: '4px 6px', fontSize: 11, display: 'inline-flex', alignItems: 'center' }}
                        aria-label="Cancelar"
                        onClick={() => setSavingFilterOpen(false)}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 12, height: 12 }}>
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    className="filter-chip filter-chip-clear"
                    onClick={handleClearFilters}
                    title="Limpar todos os filtros ativos"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 12, height: 12 }}>
                      <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                    <span>Limpar</span>
                    <span className="filter-chip-clear-badge">{activeFiltersCount}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Linha 3: Filtros Salvos (chips acima da tabela) */}
          {Array.isArray(configData.leadFilters) && configData.leadFilters.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', paddingTop: 8, borderTop: '1px solid var(--border2)', marginTop: 8 }}>
              <span style={{ fontSize: 11, color: 'var(--text3)', fontWeight: 600 }}>Filtros salvos:</span>
              {configData.leadFilters.map(sf => {
                const isActive =
                  (sf.status || '') === status &&
                  (sf.nicho || '') === nicho &&
                  (sf.cidade || '') === cidade &&
                  (sf.lote || '') === loteFilter &&
                  (sf.ddd || '') === ddd &&
                  (sf.prequalFilter || '') === prequalFilter &&
                  (sf.quickFilter || '') === quickFilter &&
                  (sf.search || '') === search &&
                  (sf.sort || 'criadoDesc') === sort;
                return (
                  <div
                    key={sf.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isActive}
                    onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.currentTarget.click(); } }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '3px 8px 3px 10px',
                      borderRadius: 99,
                      fontSize: 11,
                      fontWeight: isActive ? 600 : 500,
                      background: isActive ? 'rgba(99,102,241,0.18)' : 'var(--bg3)',
                      border: `1px solid ${isActive ? 'var(--accent)' : 'var(--border)'}`,
                      color: isActive ? 'var(--accent)' : 'var(--text2)',
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      if (isActive) {
                        handleClearFilters();
                      } else {
                        setStatus(sf.status || '');
                        setNicho(sf.nicho || '');
                        setCidade(sf.cidade || '');
                        setLoteFilter(sf.lote || '');
                        setDdd(sf.ddd || '');
                        setPrequalFilter(sf.prequalFilter || '');
                        setQuickFilter(sf.quickFilter || '');
                        setSearch(sf.search || '');
                        setSort(sf.sort || 'criadoDesc');
                        setPage(1);
                      }
                    }}
                  >
                    <span>{sf.nome}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteLeadFilter(sf.id);
                      }}
                      title="Excluir filtro salvo"
                      aria-label={`Excluir filtro ${sf.nome}`}
                      style={{ background: 'transparent', border: 'none', color: 'var(--text3)', cursor: 'pointer', padding: 0, display: 'inline-flex', alignItems: 'center' }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 11, height: 11 }}>
                        <path d="M18 6 6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─── KANBAN TOOLBAR (Coherent Pipeline Filters) ────────── */}
      {FEATURES.LEADS_KANBAN && effectiveViewMode === 'kanban' && (
        <div className="leads-toolbar desktop-only leads-toolbar-kanban">
          <div className="leads-toolbar-row leads-toolbar-row-top">
            <div className="leads-search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="leads-search-icon">
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.35-4.35" />
              </svg>
              <input
                className="leads-search-input" aria-label="Buscar leads"
                placeholder="Filtrar cards no Kanban por nome, telefone, nicho ou cidade..."
                value={search}
                onChange={updateFilter(setSearch)}
              />
              {search && (
                <button
                  type="button"
                  className="leads-search-clear"
                  onClick={() => setSearch('')}
                  title="Limpar busca"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 12, height: 12 }}>
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            <div className="leads-quick-filters">
              {outreachFilter}

              <button
                type="button"
                aria-pressed={quickFilter === 'aguardandoRetorno'}
                className={`leads-quick-btn ${quickFilter === 'aguardandoRetorno' ? 'active' : ''}`}
                onClick={() => setQuickFilter(q => q === 'aguardandoRetorno' ? '' : 'aguardandoRetorno')}
                title="Leads cuja última mensagem foi deles: a próxima resposta é sua"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>Responderam</span>
                {aguardandoRetorno > 0 && <span className="leads-quick-badge">{aguardandoRetorno}</span>}
              </button>
            </div>

            <div className="leads-kanban-total-info">
              <span>Total no Kanban:</span>
              <strong>{kanbanFilteredLeads.length} leads</strong>
            </div>
          </div>

          <div className="leads-toolbar-row leads-toolbar-row-bottom">
            <div className="leads-chips-group">
              <CustomSelect
                variant="chip"
                icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>}
                label="Cidade:"
                value={cidade}
                onChange={updateFilter(setCidade)}
                title="Filtrar por Cidade"
                placeholder="Todas"
                options={[{ value: '', label: 'Todas' }, ...cidadesDisponiveis.map(item => ({ value: item, label: item }))]}
              />

              <CustomSelect
                variant="chip"
                icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>}
                label="Nicho:"
                value={nicho}
                onChange={updateFilter(setNicho)}
                title="Filtrar por Nicho"
                placeholder="Todos"
                options={[{ value: '', label: 'Todos' }, ...nichosDisponiveis.map(item => ({ value: item, label: item }))]}
              />

              <label className={`filter-chip ${ddd ? 'active' : ''}`} title="Filtrar por DDD" style={{ cursor: 'text' }}>
                <span className="filter-chip-icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>
                  </svg>
                </span>
                <span className="filter-chip-label">DDD:</span>
                <input
                  className="filter-chip-input"
                  placeholder="Ex: 11"
                  value={ddd}
                  onChange={updateFilter(setDdd)}
                  maxLength={3}
                />
              </label>

              <CustomSelect
                variant="chip"
                icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg>}
                label="Pré-Qual:"
                value={prequalFilter}
                onChange={updateFilter(setPrequalFilter)}
                title="Filtrar por Pré-Qualificação"
                placeholder="Todas"
                options={[{ value: '', label: 'Todas' }, { value: 'sim', label: 'Qualificados' }, { value: 'nao', label: 'Sem qualificação' }]}
              />
            </div>

            <div className="leads-chips-actions">
              <CustomSelect
                variant="chip"
                icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><path d="m3 16 4 4 4-4" /><path d="M7 20V4" /><path d="m21 8-4-4-4 4" /><path d="M17 4v16" /></svg>}
                label="Ordenar:"
                value={sort}
                onChange={updateFilter(setSort)}
                title="Ordenar cards"
                options={[
                  { value: 'criadoDesc', label: 'Mais recentes' },
                  { value: 'criadoAsc', label: 'Mais antigos' },
                  { value: 'nomeAz', label: 'Nome A-Z' },
                  { value: 'nomeZa', label: 'Nome Z-A' },
                  { value: 'modificadoDesc', label: 'Última modificação' }
                ]}
              />

              {(search || nicho || cidade || ddd || prequalFilter || quickFilter || sort !== 'criadoDesc') && (
                <button
                  type="button"
                  className="filter-chip filter-chip-clear"
                  onClick={() => {
                    setSearch('');
                    setNicho('');
                    setCidade('');
                    setDdd('');
                    setPrequalFilter('');
                    setQuickFilter('');
                    setSort('criadoDesc');
                  }}
                  title="Limpar todos os filtros do Kanban"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 12, height: 12 }}>
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                  <span>Limpar</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── MOBILE HEADER (Optimized) ─────────────────────────── */}
      <div className="page-header mobile-only">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <WaveTitle as="div" className="page-title">Leads</WaveTitle>
        </div>
        <div className="page-actions" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {hasAlternativeViews && (
            <div className="pill-tab-group">
              <button className={`pill-tab-btn ${effectiveViewMode === 'list' ? 'active' : ''}`} style={{ padding: '5px 8px' }} onClick={() => setViewMode('list')} title="Lista">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
              </button>
              {FEATURES.LEADS_KANBAN && (
                <button className={`pill-tab-btn ${effectiveViewMode === 'kanban' ? 'active' : ''}`} style={{ padding: '5px 8px' }} onClick={() => setViewMode('kanban')} title="Kanban">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
                </button>
              )}
              {FEATURES.LEADS_FILA && (
                <button className={`pill-tab-btn ${effectiveViewMode === 'fila' ? 'active' : ''}`} style={{ padding: '5px 8px' }} onClick={() => setViewMode('fila')} title="Fila do Dia">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                </button>
              )}
              {FEATURES.LEADS_ANALYTICS && (
                <button className={`pill-tab-btn ${effectiveViewMode === 'analytics' ? 'active' : ''}`} style={{ padding: '5px 8px' }} onClick={() => setViewMode('analytics')} title="Analytics">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
                </button>
              )}
            </div>
          )}
          <button className="btn-icon" onClick={() => openModal('csvInfo')} title="Importar CSV">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
          </button>
          <button className="btn-icon btn-icon-accent" onClick={() => openModal('lead')} title="Novo Lead">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
      </div>

      {/* MOBILE STATS CHIPS (7 statuses - List only) ───────────── */}
      {effectiveViewMode === 'list' && (
        <MotionSequence className="leads-stats-row mobile-only">
          {[
            { label: 'Total', status: '', value: totalLeads, color: 'var(--text3)', dot: '#94a3b8' },
            { label: 'Novos', status: 'Novo', value: totalLeadsNovos, color: leadStatusColor('Novo'), dot: leadStatusColor('Novo') },
            { label: 'Abordados', status: 'Abordado', value: totalLeadsAbordados, color: leadStatusColor('Abordado'), dot: leadStatusColor('Abordado') },
            { label: 'Follow-up', status: 'Follow-up', value: totalLeadsFollowUp, color: leadStatusColor('Follow-up'), dot: leadStatusColor('Follow-up') },
            { label: 'Em negociação', status: 'Em negociação', value: totalLeadsEmNegociacao, color: leadStatusColor('Em negociação'), dot: leadStatusColor('Em negociação') },
            { label: 'Fechados', status: 'Fechado', value: totalLeadsFechados, color: leadStatusColor('Fechado'), dot: leadStatusColor('Fechado') },
            { label: 'Perdidos', status: 'Perdido', value: totalLeadsPerdidos, color: leadStatusColor('Perdido'), dot: leadStatusColor('Perdido') },
          ].map((item, index) => {
            const isSelected = item.status === '' ? status === '' : status === item.status;
            return (
              <div
                key={item.label}
                className={`leads-stat-chip ${isSelected ? 'active' : ''}`}
                onClick={() => {
                  if (item.status === '') {
                    setStatus('');
                  } else {
                    setStatus(current => current === item.status ? '' : item.status);
                  }
                  setPage(1);
                }}
                style={{
                  borderColor: isSelected ? item.color : undefined,
                }}
              >
                <span className="leads-stat-dot" style={{ background: item.dot }} />
                <span className="leads-stat-val"><CountUp value={item.value} format={formatLeadCount} order={index} /></span>
                <span className="leads-stat-label">{item.label}</span>
              </div>
            );
          })}
        </MotionSequence>
      )}

      {/* MOBILE FILTERS (Optimized) ─────────────────────────────── */}
      {(effectiveViewMode === 'list' || (FEATURES.LEADS_KANBAN && effectiveViewMode === 'kanban')) && (
        <div className="filters mobile-only">
          <div className="search-wrap" style={{ flex: 1 }}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input className="filter-input" placeholder={effectiveViewMode === 'kanban' ? "Filtrar cards no Kanban..." : "Buscar lead..."} value={search} onChange={updateFilter(setSearch)} />
          </div>
          {outreachFilter}
          <button
            className={`btn-filter-toggle ${hasActiveFilters ? 'has-filters' : ''}`}
            onClick={() => setFilterOpen(true)}
            title="Filtros"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="4" y1="6" x2="20" y2="6"/>
              <line x1="8" y1="12" x2="16" y2="12"/>
              <line x1="11" y1="18" x2="13" y2="18"/>
            </svg>
            {hasActiveFilters && <span className="filter-active-dot" />}
          </button>
        </div>
      )}

      <MobileFilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} hasActiveFilters={hasActiveFilters} onClear={handleClearFilters}>
        <div className="mobile-filter-group">
          <label className="mobile-filter-label">DDD</label>
          <div className="search-wrap">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            <input className="filter-input" placeholder="Ex: 47" value={ddd} onChange={updateFilter(setDdd)} />
          </div>
        </div>
        {effectiveViewMode === 'list' && (
          <div className="mobile-filter-group">
            <label className="mobile-filter-label">Status</label>
            <CustomSelect
              variant="form"
              value={status}
              onChange={updateFilter(setStatus)}
              placeholder="Todos os status"
              options={[
                { value: '', label: 'Todos os status' },
                ...LEAD_STATUSES.map(item => ({ value: item, label: item }))
              ]}
            />
          </div>
        )}
        <div className="mobile-filter-group">
          <label className="mobile-filter-label">Nicho</label>
          <CustomSelect
            variant="form"
            value={nicho}
            onChange={updateFilter(setNicho)}
            placeholder="Todos os nichos"
            options={[
              { value: '', label: 'Todos os nichos' },
              ...nichosDisponiveis.map(item => ({ value: item, label: item }))
            ]}
          />
        </div>
        <div className="mobile-filter-group">
          <label className="mobile-filter-label">Lote</label>
          <CustomSelect
            variant="form"
            value={loteFilter}
            onChange={updateFilter(setLoteFilter)}
            placeholder="Todos os lotes"
            options={[
              { value: '', label: 'Todos os lotes' },
              ...lotesDisponiveis.map(item => ({ value: item, label: item })),
              { value: '__SEM_LOTE__', label: 'Sem lote' },
            ]}
          />
        </div>
        <div className="mobile-filter-group">
          <label className="mobile-filter-label">Cidade</label>
          <CustomSelect
            variant="form"
            value={cidade}
            onChange={updateFilter(setCidade)}
            placeholder="Todas as cidades"
            options={[
              { value: '', label: 'Todas as cidades' },
              ...cidadesDisponiveis.map(item => ({ value: item, label: item }))
            ]}
          />
        </div>
        <div className="mobile-filter-group">
          <label className="mobile-filter-label">Pré-Qualificação</label>
          <CustomSelect
            variant="form"
            value={prequalFilter}
            onChange={updateFilter(setPrequalFilter)}
            placeholder="Todas"
            options={[
              { value: '', label: 'Todas' },
              { value: 'sim', label: 'Pré-Qualificados' },
              { value: 'nao', label: 'Sem Pré-Qual.' }
            ]}
          />
        </div>
        <div className="mobile-filter-group">
          <label className="mobile-filter-label">Ordenar por</label>
          <CustomSelect
            variant="form"
            value={sort}
            onChange={updateFilter(setSort)}
            options={[
              { value: 'criadoDesc', label: 'Mais recentes' },
              { value: 'criadoAsc', label: 'Mais antigos' },
              { value: 'nomeAz', label: 'Nome A-Z' },
              { value: 'nomeZa', label: 'Nome Z-A' },
              { value: 'modificadoDesc', label: 'Últ. modificação' }
            ]}
          />
        </div>
        {effectiveViewMode === 'list' && (
          <div className="mobile-filter-group">
            <label className="mobile-filter-label">Leads por página</label>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {PAGE_SIZE_OPTIONS.map((item) => (
                <button
                  key={item}
                  className={`btn btn-sm ${Number(pageSize) === item ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ flex: 1 }}
                  onClick={() => { setPageSize(item); setPage(1); }}
                >
                  {item}
                </button>
              ))}
              <div className="leads-page-size-custom-box" style={{ height: 32 }}>
                <input
                  type="number"
                  min="1"
                  max="1000"
                  className="leads-page-size-custom-input" aria-label="Leads por página"
                  value={pageSize}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') setPageSize('');
                    else {
                      const num = parseInt(raw, 10);
                      setPageSize(isNaN(num) ? 30 : Math.max(1, Math.min(1000, num)));
                    }
                    setPage(1);
                  }}
                  onBlur={() => {
                    if (!pageSize || Number(pageSize) < 1) setPageSize(30);
                  }}
                />
              </div>
            </div>
          </div>
        )}
      </MobileFilterSheet>

      {/* ─── FILA DO DIA ──────────────────────────────── */}
      {FEATURES.LEADS_FILA && effectiveViewMode === 'fila' && <LeadsFollowUpQueue />}

      {/* ─── ANALYTICS ──────────────────────────────────── */}
      {FEATURES.LEADS_ANALYTICS && effectiveViewMode === 'analytics' && <LeadsCRMAnalytics />}

      {/* ─── KANBAN BOARD ───────────────────────────────── */}
      {FEATURES.LEADS_KANBAN && effectiveViewMode === 'kanban' && (
        <div          className="kanban-board"          onMouseDown={(e) => {
            const el = e.currentTarget;
            if (e.target.closest('.card-in')) return;
            el.dataset.grabbing = 'true';
            el.dataset.startX = e.pageX - el.offsetLeft;
            el.dataset.scrollLeft = el.scrollLeft;
            el.style.cursor = 'grabbing';
          }}
          onMouseMove={(e) => {
            const el = e.currentTarget;
            if (el.dataset.grabbing !== 'true') return;
            e.preventDefault();
            const x = e.pageX - el.offsetLeft;
            const walk = (x - parseFloat(el.dataset.startX)) * 1.5;
            el.scrollLeft = parseFloat(el.dataset.scrollLeft) - walk;
          }}
          onMouseUp={(e) => {
            const el = e.currentTarget;
            el.dataset.grabbing = 'false';
            el.style.cursor = 'auto';
          }}
          onMouseLeave={(e) => {
            const el = e.currentTarget;
            el.dataset.grabbing = 'false';
            el.style.cursor = 'auto';
          }}
          style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 16, marginTop: 16, minHeight: 400, userSelect: 'none' }}
        >
          {LEAD_STATUSES.map(colStatus => {
            const colLeads = kanbanFilteredLeads.filter(l => (l.status || 'Novo') === colStatus);
            return (
              <div                key={colStatus}                className="kanban-col"
                onDragOver={e => e.preventDefault()}
                onDrop={async (e) => {
                  e.preventDefault();
                  const leadId = e.dataTransfer.getData('leadId');
                  if (!leadId) return;
                  await useDash.getState().saveLead({ id: leadId, status: colStatus });
                }}
                style={{ minWidth: 280, maxWidth: 280, background: 'var(--bg2)', borderRadius: 10, padding: 12, border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 12 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600, fontSize: 14 }}>
                  <span>{colStatus}</span>
                  <span style={{ background: 'var(--bg3)', padding: '2px 8px', borderRadius: 12, fontSize: 12, color: 'var(--text3)' }}>{colLeads.length}</span>
                </div>
                <MotionSequence kind="card" className="kanban-cards-list" style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, overflowY: 'auto', maxHeight: 'calc(100vh - 280px)', paddingRight: 4, minHeight: 200 }}>
                  {!colLeads.length ? <div style={{ fontSize: 12, color: 'var(--text3)', textAlign: 'center', padding: '20px 0', border: '1px dashed var(--border)', borderRadius: 8 }}>Solte aqui</div> : colLeads.map(l => (
                    <div                      key={l.id}                      className="card-in"                      draggable                      onDragStart={e => {
                        e.dataTransfer.setData('leadId', l.id);
                        e.currentTarget.style.opacity = '0.5';
                      }}
                      onDragEnd={e => {
                        e.currentTarget.style.opacity = '1';
                      }}
                      style={{ background: 'var(--bg3)', border: '1px solid var(--border2)', borderRadius: 8, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, boxShadow: '0 2px 4px rgba(0,0,0,0.1)', cursor: 'grab' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div style={{ fontWeight: 500, cursor: 'pointer' }} onClick={() => openModal('lead', l.id)}>{l.nome || '-'}</div>
                      </div>
                      {l.nicho && <div style={{ fontSize: 11, color: 'var(--text3)', background: 'var(--bg3)', alignSelf: 'flex-start', padding: '2px 6px', borderRadius: 4 }}>{l.nicho}</div>}
                      {l.valorEstimado && <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--green)' }}>R$ {parseFloat(l.valorEstimado).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>}
                      {(() => {
                        if (!l.ultimoContato) return null;
                        const d = new Date(l.ultimoContato + 'T12:00:00');
                        const dias = Math.floor((new Date() - d) / (1000 * 3600 * 24));
                        if (dias > 5 && (l.status === 'Em negociação' || l.status === 'Follow-up')) {
                          return <div style={{ fontSize: 11, color: 'var(--red)', fontWeight: 600, background: 'var(--red-bg)', padding: '2px 6px', borderRadius: 4, alignSelf: 'flex-start' }}>Sem contato há {dias} dias</div>;
                        }
                        return null;
                      })()}
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12, color: 'var(--text3)' }}>{l.telefone || '-'}</span>
                          {l.telefone && l.telefone.replace(/\D/g, '').length >= 8 && (
                            <a href={getWaLink(l.telefone)} target="_blank" rel="noreferrer" title="Abrir WhatsApp" onClick={e => handleWaClick(l, e)}>
                              <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: 14, height: 14, color: '#25D366' }}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.414 0 .004 5.412.001 12.048c0 2.123.554 4.197 1.607 6.037L0 24l6.105-1.602a11.834 11.834 0 005.937 1.598h.005c6.637 0 12.048-5.414 12.052-12.052a11.815 11.815 0 00-3.414-8.522z"/></svg>
                            </a>
                          )}
                        </div>
                        <div className="row-actions">
                          {l.status === 'Fechado' && (
                            <button className="row-btn" onClick={() => convertLeadToCliente(l.id)} title="Converter em Cliente" style={{ color: 'var(--green)' }}>
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5c-1.1 0-2 .9-2 2v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>
                            </button>
                          )}
                          <button className="row-btn" onClick={() => openModal('lead', l.id)} title="Editar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/></svg></button>
                        </div>
                      </div>
                    </div>
                  ))}
                </MotionSequence>
              </div>
            );
          })}
        </div>
      )}

      {/* ─── PROMPT DE RETORNO DO WHATSAPP (T3.3) ──────────────── */}
      {waPromptLead && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 7000,
            width: 'min(520px, calc(100vw - 24px))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            background: 'var(--bg2)',
            backgroundImage: 'linear-gradient(rgba(37, 211, 102, 0.12), rgba(37, 211, 102, 0.12))',
            border: '1px solid rgba(37, 211, 102, 0.45)',
            borderRadius: 10,
            padding: '10px 16px',
            boxShadow: '0 12px 32px rgba(0,0,0,0.35)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--text)' }}>
            <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: 16, height: 16, color: '#25D366', flexShrink: 0 }}>
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.414 0 .004 5.412.001 12.048c0 2.123.554 4.197 1.607 6.037L0 24l6.105-1.602a11.834 11.834 0 005.937 1.598h.005c6.637 0 12.048-5.414 12.052-12.052a11.815 11.815 0 00-3.414-8.522z"/>
            </svg>
            <span>
              Enviou para <strong>{waPromptLead.nome}</strong>?
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              style={{ background: '#25D366', borderColor: '#25D366', color: '#fff', fontWeight: 600 }}
              onClick={handleConfirmWaSent}
            >
              Sim, registrar
            </button>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => setWaPromptLead(null)}
            >
              Não
            </button>
          </div>
        </div>
      )}

      {/* ─── LISTA (TABELA) ─────────────────────────────── */}
      {effectiveViewMode === 'list' && (
      <section className="leads-results" aria-label="Lista de leads">
        <div className="leads-results-heading">
          <MotionSequence className="leads-status-tabs desktop-only" role="group" aria-label="Indicadores e filtros de status dos leads">
            {[
              { label: 'Total de Leads', status: '', value: totalLeads, color: 'var(--text2)' },
              { label: 'Novos', status: 'Novo', value: totalLeadsNovos, color: leadStatusColor('Novo') },
              { label: 'Abordados', status: 'Abordado', value: totalLeadsAbordados, color: leadStatusColor('Abordado') },
              { label: 'Follow-up', status: 'Follow-up', value: totalLeadsFollowUp, color: leadStatusColor('Follow-up') },
              { label: 'Em Negociação', status: 'Em negociação', value: totalLeadsEmNegociacao, color: leadStatusColor('Em negociação') },
              { label: 'Fechados', status: 'Fechado', value: totalLeadsFechados, color: leadStatusColor('Fechado') },
              { label: 'Perdidos', status: 'Perdido', value: totalLeadsPerdidos, color: leadStatusColor('Perdido') },
            ].map((item, index) => {
              const isSelected = item.status === '' ? status === '' : status === item.status;
              return (
                <button
                  type="button"
                  aria-pressed={isSelected}
                  key={item.label}
                  className={`leads-status-tab ${isSelected ? 'selected' : ''}`}
                  onClick={() => {
                    if (item.status === '') {
                      setStatus('');
                    } else {
                      setStatus(current => current === item.status ? '' : item.status);
                    }
                    setPage(1);
                  }}
                  style={{ '--status-color': item.color }}
                  title={item.status ? `Filtrar por ${item.label}` : 'Ver todos os leads'}
                >
                  <span className="leads-status-mark" aria-hidden="true" />
                  <span>{item.label}</span>
                  <strong><CountUp value={item.value} format={formatLeadCount} order={index} /></strong>
                </button>
              );
            })}
          </MotionSequence>
          <h2>Leads <span>· {totalItems.toLocaleString('pt-BR')}</span></h2>
          <span aria-live="polite">{selectedItems.length > 0 ? `${selectedItems.length} selecionado(s)` : hasActiveFilters ? `${totalItems.toLocaleString('pt-BR')} resultado(s)` : ''}</span>
            <div className="leads-page-size-wrap">
              <span className="leads-page-size-label">Exibir:</span>
              <SelectionTrack value={pageSize} className="pill-tab-group" style={{ padding: 2 }}>
                {PAGE_SIZE_OPTIONS.map((item) => (
                  <button
                    key={item}
                    type="button"
                    className={`pill-tab-btn ${Number(pageSize) === item ? 'active' : ''}`}
                    aria-pressed={Number(pageSize) === item}
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => { setPageSize(item); setPage(1); }}
                  >
                    {item}
                  </button>
                ))}
              </SelectionTrack>
              <div className="leads-page-size-custom-box" title="Digite uma quantidade personalizada de itens">
                <input
                  type="number"
                  min="1"
                  max="1000"
                  className="leads-page-size-custom-input" aria-label="Leads por página"
                  value={pageSize}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      setPageSize('');
                    } else {
                      const num = parseInt(raw, 10);
                      setPageSize(isNaN(num) ? 30 : Math.max(1, Math.min(1000, num)));
                    }
                    setPage(1);
                  }}
                  onBlur={() => {
                    if (!pageSize || Number(pageSize) < 1) {
                      setPageSize(30);
                    }
                  }}
                />
                <span className="leads-page-size-custom-unit">por pág.</span>
              </div>
            </div>
        </div>
        <div className="table-wrap leads-table-scroll">
        <table className="leads-data-table" aria-label="Leads">
          <colgroup>
            <col style={{ width: 36 }} />
            <col style={{ width: '20%' }} />
            <col style={{ width: '15%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: 148 }} />
            <col style={{ width: '19%' }} />
            <col style={{ width: 54 }} />
          </colgroup>
          <thead>
            <tr>
              <th style={{ width: 30 }}>
                <input                  type="checkbox" aria-label="Selecionar leads desta página"
                  onChange={() => selectAll('leads', pageIds)}                  checked={paginated.length > 0 && paginated.every(p => selectedItems.includes(p.id))}                />
              </th>
              <th scope="col" aria-sort={columnSort.key === 'nome' ? (columnSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => handleColumnSort('nome')}>Nome / Empresa {sortIndicator('nome')}</button><button type="button" className="leads-niche-sort" aria-label="Ordenar por nicho" onClick={() => handleColumnSort('nicho')}>Nicho {sortIndicator('nicho')}</button></th>
              <th scope="col">Cidade / Lote</th>
              <th scope="col" aria-sort={columnSort.key === 'telefone' ? (columnSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => handleColumnSort('telefone')}>Telefone {sortIndicator('telefone')}</button></th>

              <th scope="col" aria-sort={columnSort.key === 'site' ? (columnSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => handleColumnSort('site')}>Site / Social {sortIndicator('site')}</button></th>
              <th scope="col" aria-sort={columnSort.key === 'status' ? (columnSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => handleColumnSort('status')}>Status {sortIndicator('status')}</button></th>
              <th scope="col" aria-sort={columnSort.key === 'observacoes' ? (columnSort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}><button type="button" onClick={() => handleColumnSort('observacoes')}>Qualificação {sortIndicator('observacoes')}</button></th>
              <th scope="col">Ações</th>
            </tr>
          </thead>
          <MotionSequence as="tbody">
            {!paginated.length ? (
              <EmptyState msg={hasActiveFilters ? "Nenhum lead encontrado. Ajuste a busca ou limpe os filtros." : "Nenhum lead cadastrado. Importe uma planilha ou crie seu primeiro lead."} colSpan={8} />
            ) : (
              paginated.map((l) => (
                <tr key={l.id} className={`row-in ${selectedItems.includes(l.id) ? "is-selected" : ""}`}>
                  <td><input type="checkbox" aria-label={`Selecionar ${l.nome || "lead"}`} checked={selectedItems.includes(l.id)} onChange={() => toggleSelect('leads', l.id)} /></td>
                  <td style={{ maxWidth: 220 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <button type="button" className="leads-name-button"
                          style={{ cursor: 'pointer', color: 'var(--text)', fontWeight: 500, display: 'inline-block', maxWidth: '100%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                          onClick={() => openModal('lead', l.id)}
                          title="Clique para editar"
                        >
                          {l.nome || '-'}
                        </button>

                      </div>
                      <span className="leads-company-niche">{l.nicho || 'Sem nicho'}</span>
                    </div>
                  </td>
                  <td className="leads-location-cell">
                    <span>{l.cidade || 'Sem cidade'}</span>
                    {l.lote ? <button type="button" className="leads-lote-link"
                      onClick={(e) => { e.stopPropagation(); setLoteFilter(curr => curr === l.lote ? '' : l.lote); setPage(1); }}
                      title="Filtrar por este lote">{l.lote}</button> : <span className="leads-cell-secondary">Sem lote</span>}
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <CopyCell text={l.telefone} />
                      {l.telefone && l.telefone.replace(/\D/g, '').length >= 8 && (
                        <a href={getWaLink(l.telefone)} target="_blank" rel="noreferrer" title="Abrir WhatsApp" onClick={e => handleWaClick(l, e)}>
                          <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: 15, height: 15, color: '#25D366', marginTop: 2 }}><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.414 0 .004 5.412.001 12.048c0 2.123.554 4.197 1.607 6.037L0 24l6.105-1.602a11.834 11.834 0 005.937 1.598h.005c6.637 0 12.048-5.414 12.052-12.052a11.815 11.815 0 00-3.414-8.522z"/></svg>
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="leads-site-cell">
                    {(l.site && (l.site.includes('.') || l.site.startsWith('http'))) ? (
                      <a                        href={l.site.trim().startsWith('http') ? l.site.trim() : `https://${l.site.trim()}`}                        target="_blank"                        rel="noreferrer"
                        className="link-btn"
                        style={{ fontSize: 11, display: 'inline-block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        onClick={e => e.stopPropagation()}
                      >
                        {l.site.replace(/^https?:\/\//, '')}
                      </a>
                    ) : <span style={{ color: 'var(--text3)', fontSize: 11 }}>{l.site || '-'}</span>}
                  </td>
                  <td style={{ position: 'relative' }} onKeyDown={e => {
                    if (e.key === 'Escape' && statusMenuLeadId === l.id) {
                      e.stopPropagation();
                      setStatusMenuLeadId(null);
                      e.currentTarget.querySelector('.status-badge-arrow')?.focus();
                    }
                  }}>
                    <div                      className="status-badge-interactive" role="group"
                      onClick={(e) => { e.stopPropagation(); setStatusMenuLeadId(prev => prev === l.id ? null : l.id); }}
                      title="Clique para mudar o status"
                    >
                      <StatusBadge status={l.status || 'Novo'}>
                        <button type="button" className="leads-status-advance" aria-label={`Mudar status de ${l.nome} (atual: ${l.status || 'Novo'})`} aria-expanded={statusMenuLeadId === l.id} onClick={(e) => { e.stopPropagation(); setStatusMenuLeadId(prev => prev === l.id ? null : l.id); }}>{l.status || 'Novo'}</button>
                        <button type="button" aria-label={`Escolher status de ${l.nome}`} aria-expanded={statusMenuLeadId === l.id}
                          className="status-badge-arrow"
                          onClick={(e) => {
                            e.stopPropagation();
                            setStatusMenuLeadId(prev => prev === l.id ? null : l.id);
                          }}
                          title="Escolher status diretamente"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <polyline points="6 9 12 15 18 9"/>
                          </svg>
                        </button>
                      </StatusBadge>
                    </div>
                    <div className="leads-contact-signals">
                        {leadNeedsReply(l) ? (
                          <span
                            title="A última interação foi uma resposta do lead — falta você responder"
                            style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'var(--green)', color: '#fff', border: '1px solid var(--green)', fontWeight: 700, flexShrink: 0 }}
                          >
                            Respondeu · responder
                          </span>
                        ) : (l.interacoes || []).some(i => i.tipo === 'resposta_recebida') && (
                          <span
                            title="Já respondeu mensagem em algum momento"
                            style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'var(--green-bg)', color: 'var(--green)', border: '1px solid rgba(16,185,129,0.3)', fontWeight: 600, flexShrink: 0 }}
                          >
                            Respondeu
                          </span>
                        )}
                        {l.proximoContato && !isLeadClosed(l) && (() => {
                          const late = l.proximoContato < today;
                          const isToday = l.proximoContato === today;
                          const [, mm, dd] = l.proximoContato.split('-');
                          const tone = late ? 'var(--red)' : isToday ? 'var(--amber)' : 'var(--text3)';
                          return (
                            <span
                              title={late ? 'Retorno atrasado' : isToday ? 'Retorno agendado para hoje' : 'Retorno agendado'}
                              style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, color: tone, border: `1px solid ${tone}`, fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap' }}
                            >
                              {late ? `Retorno atrasado (${dd}/${mm})` : isToday ? 'Retorno hoje' : `Retorno ${dd}/${mm}`}
                            </span>
                          );
                        })()}
                        {l.clienteId && (
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openLeadCliente(l.id); }}
                            title="Lead convertido — abrir cliente"
                            style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'transparent', color: 'var(--green)', border: '1px solid rgba(16,185,129,0.3)', fontWeight: 600, flexShrink: 0, cursor: 'pointer' }}
                          >
                            Cliente
                          </button>
                        )}
                        {l.botBarreira && (
                          <span
                            title="Barreira de atendimento automático (Bot no WhatsApp)"
                            style={{ fontSize: 10, padding: '1px 5px', borderRadius: 4, background: 'rgba(245,158,11,0.12)', color: 'var(--amber)', border: '1px solid rgba(245,158,11,0.3)', fontWeight: 600, flexShrink: 0 }}
                          >
                            Bot
                          </span>
                        )}
                    </div>
                    {statusMenuLeadId === l.id && (
                      <div className="leads-status-menu"
                        onClick={e => e.stopPropagation()}
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 8,
                          zIndex: 40,
                          marginTop: 4,
                          background: 'var(--bg2)',
                          border: '1px solid var(--border)',
                          borderRadius: 8,
                          boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
                          padding: 4,
                          minWidth: 145,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                        }}
                      >
                        {LEAD_STATUSES.map(st => {
                          const isCurr = (l.status || 'Novo') === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={(e) => handleChangeStatus(l, st, e)}
                              style={{
                                textAlign: 'left',
                                background: isCurr ? 'var(--bg3)' : 'transparent',
                                border: 'none',
                                borderRadius: 6,
                                padding: '6px 10px',
                                fontSize: 12,
                                fontWeight: isCurr ? 600 : 400,
                                color: isCurr ? 'var(--accent)' : 'var(--text)',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                              }}
                            >
                              <span>{st}</span>
                              {isCurr && (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" style={{ width: 12, height: 12 }}>
                                  <path d="m20 6-11 11-5-5" />
                                </svg>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td style={{ maxWidth: 190 }}>
                    <div className="lead-qual" title={l.observacoes || ''} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {Array.isArray(l.qualChips) && l.qualChips.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                          {l.qualChips.map(cid => (
                            <span
                              key={cid}
                              style={{
                                fontSize: 10,
                                padding: '1px 6px',
                                borderRadius: 99,
                                background: 'rgba(99,102,241,0.14)',
                                color: '#818cf8',
                                border: '1px solid rgba(99,102,241,0.3)',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {QUAL_CHIP_LABELS[cid] || cid}
                            </span>
                          ))}
                        </div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        {l.prequalData && (
                          <span                            title="Lead Pré-Qualificado"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: 16,
                              height: 16,
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                              color: '#fff',
                              flexShrink: 0,
                              boxShadow: '0 2px 4px rgba(99,102,241,0.3)',
                            }}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ width: 9, height: 9 }}>
                              <circle cx="11" cy="11" r="8" />
                              <path d="m21 21-4.35-4.35" />
                            </svg>
                          </span>
                        )}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                          {l.observacoes || (Array.isArray(l.qualChips) && l.qualChips.length > 0 ? '' : '-')}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <LeadActionsMenu name={l.nome}>
                      <button type="button" role="menuitem"
                        className="row-btn"
                        onClick={() => logLeadContact(l.id, { tipo: 'resposta_recebida', texto: 'Resposta recebida' })}
                        disabled={leadNeedsReply(l)}
                        title={leadNeedsReply(l) ? 'Resposta já registrada — falta você responder' : 'Marcar resposta recebida'}
                        style={{ color: leadNeedsReply(l) ? 'var(--green)' : undefined, opacity: leadNeedsReply(l) ? 0.7 : undefined }}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><polyline points="9 10 11 12 15 8"/></svg>
                      <span>{leadNeedsReply(l) ? 'Resposta registrada' : 'Marcar resposta recebida'}</span></button>
                      <button type="button" role="menuitem"
                        className="row-btn"
                        onClick={() => toggleLeadBotBarreira(l.id)}
                        title={l.botBarreira ? 'Remover flag Bot no WhatsApp' : 'Marcar Bot no WhatsApp'}
                        style={{ color: l.botBarreira ? 'var(--amber)' : undefined }}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4"/><line x1="8" y1="16" x2="8.01" y2="16"/><line x1="16" y1="16" x2="16.01" y2="16"/></svg>
                      <span>{l.botBarreira ? 'Remover Bot no WhatsApp' : 'Marcar Bot no WhatsApp'}</span></button>
                      <button type="button" role="menuitem" className="row-btn" onClick={() => convertLeadToCliente(l.id)} title={l.clienteId ? 'Abrir o cliente gerado por este lead' : 'Registrar fechamento e criar cliente'} style={{ color: 'var(--green)' }}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H5c-1.1 0-2 .9-2 2v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></svg>
                      <span>{l.clienteId ? 'Ver cliente' : 'Converter em cliente'}</span></button>
                      <button type="button" role="menuitem" className="row-btn" onClick={() => copyLeadInfo(l)} title="Copiar dados">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                      <span>Copiar dados</span></button>
                      <button type="button" role="menuitem" className="row-btn" onClick={() => openModal('lead', l.id)} title="Editar">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>
                      <span>Editar</span></button>
                      <button type="button" role="menuitem" className="row-btn del" onClick={() => deleteItem('leads', l.id, l.nome)} title="Excluir">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
                      <span>Excluir</span></button>
                    </LeadActionsMenu>
                  </td>
                </tr>
              ))
            )}
          </MotionSequence>
        </table>
        </div>
      </section>
      )}

      {effectiveViewMode === 'list' && (
        <div className="leads-pagination-bar">
          <div className="leads-pagination-info-group">
            <span className="leads-pagination-count">
              {totalItems === 0 ? (
                'Nenhum lead encontrado'
              ) : (
                <>
                  Mostrando <strong>{((safePage - 1) * resolvedPageSize) + 1}–{Math.min(safePage * resolvedPageSize, totalItems)}</strong> de <strong>{totalItems.toLocaleString('pt-BR')}</strong> leads
                </>
              )}
            </span>

            {allPageSelected && totalItems > paginated.length && !allFilteredSelected && (
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => selectIds('leads', list.map(x => x.id))}
                title="Selecionar todos os leads que batem com os filtros atuais, em todas as páginas"
              >
                Selecionar todos os {totalItems.toLocaleString('pt-BR')} filtrados
              </button>
            )}
            {allFilteredSelected && totalItems > paginated.length && (
              <span className="leads-pagination-count">
                <strong>{totalItems.toLocaleString('pt-BR')}</strong> selecionados ·{' '}
                <button type="button" className="link-btn" onClick={clearBulk}>limpar seleção</button>
              </span>
            )}
          </div>

          {totalPages > 1 && (
            <div className="leads-pagination-controls">
              <button
                className="leads-pagination-btn"
                disabled={safePage === 1}
                onClick={() => setPage(1)}
                title="Primeira página"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <polyline points="11 17 6 12 11 7"/><polyline points="18 17 13 12 18 7"/>
                </svg>
              </button>

              <button
                className="leads-pagination-btn"
                disabled={safePage === 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                title="Página anterior"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <polyline points="15 18 9 12 15 6"/>
                </svg>
                <span className="leads-pagination-nav-text">Anterior</span>
              </button>

              {getPaginationItems(safePage, totalPages).map((item, idx) => {
                if (item === '...') {
                  return (
                    <span key={`ellipsis-${idx}`} className="leads-pagination-ellipsis">
                      …
                    </span>
                  );
                }
                const pageNum = Number(item);
                const isCurrent = pageNum === safePage;
                return (
                  <button
                    key={pageNum}
                    className={`leads-pagination-btn ${isCurrent ? 'active' : ''}`}
                    onClick={() => setPage(pageNum)}
                    title={`Ir para a página ${pageNum}`}
                    aria-current={isCurrent ? 'page' : undefined}
                  >
                    {pageNum}
                  </button>
                );
              })}

              <button
                className="leads-pagination-btn"
                disabled={safePage === totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                title="Próxima página"
              >
                <span className="leads-pagination-nav-text">Próxima</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </button>

              <button
                className="leads-pagination-btn"
                disabled={safePage === totalPages}
                onClick={() => setPage(totalPages)}
                title="Última página"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 13, height: 13 }}>
                  <polyline points="13 17 18 12 13 7"/><polyline points="6 17 11 12 6 7"/>
                </svg>
              </button>
            </div>
          )}
        </div>
      )}

      {undoAction && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 999,
            background: 'var(--bg2)',
            border: '1px solid var(--accent)',
            borderRadius: 10,
            padding: '10px 16px',
            boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontSize: 13,
            color: 'var(--text)',
          }}
        >
          <span>{undoAction.label}</span>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            style={{ padding: '4px 10px', fontSize: 12 }}
            onClick={async () => {
              const fn = undoAction.onUndo;
              setUndoAction(null);
              if (fn) await fn();
              useDash.getState().toast('Alteração desfeita.');
            }}
          >
            Desfazer
          </button>
          <button
            type="button"
            onClick={() => setUndoAction(null)}
            style={{ background: 'transparent', border: 'none', color: 'var(--text3)', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}
            title="Fechar"
          >
            ×
          </button>
        </div>
      )}

      <PreQualProgressModal modal={prequalModal} onClose={() => setPrequalModal(null)} />
    </div>
  );
}
