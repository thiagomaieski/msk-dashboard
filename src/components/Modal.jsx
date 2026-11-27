import MotionLayer from './ui/MotionLayer';
import { useRef } from 'react';
import '../pages/FinancasNegocioPage.css';
import '../pages/FinancasPessoaisPage.css';
import { useDialogFocus } from './ui/useDialogFocus';
import { useDash } from '../store/useStore';
import ImportFinancasModal from './ImportFinancasModal';
import ImportLeadsModal from './ImportLeadsModal';
import FeedbackModal from './FeedbackModal';
import LeadForm from './modals/LeadForm';
import LeadDrawer from './modals/LeadDrawer';
import { FEATURES } from '../config/features';
import ClienteForm from './modals/ClienteForm';
import ProjetoForm from './modals/ProjetoForm';
import RecorrenciaForm from './modals/RecorrenciaForm';
import FinancaForm, { PessoalForm, ParcelaForm } from './modals/FinancaForm';
import PessoalInvestimentoForm from './modals/PessoalInvestimentoForm';
import DespesaFixaForm from './modals/DespesaFixaForm';
import LembreteForm, { VerNotaModal } from './modals/LembreteForm';
import { CsvProgressModal, ChangePasswordForm, PagarRecorrenciaForm, AtividadeManutencaoForm } from './modals/SupportForms';
import NovoFechamentoModal from './modals/NovoFechamentoModal';

export default function Modal({ modalType: retainedType, modalTitle: retainedTitle, modalSize: retainedSize } = {}) {
  const modalType = useDash(s => retainedType ?? s.modalType);
  const modalTitle = useDash(s => retainedType ? retainedTitle : s.modalTitle);
  const modalSize = useDash(s => retainedType ? retainedSize : s.modalSize);
  const present = useDash(s => s.modalOpen && (!retainedType || retainedType === s.modalType));
  const closeModal = useDash(s => s.closeModal);
  const paymentSubmitting = useDash(s => s.pagamentoRecorrenciaSubmitting);
  const data = useDash(s => s.data);
  const editingId = useDash(s => s.editingId);
  const isFinancePF = ['pessoalReceita', 'pessoalDespesa', 'pessoalInvestimento'].includes(modalType);
  const isFinancePJ = ['negocioReceita', 'negocioDespesa', 'transacao', 'parcela'].includes(modalType)
    || (modalType === 'importFinancas' && editingId.importType === 'negocio')
    || (modalType === 'despesaFixa' && (data.despesasFixas.find(x => x.id === editingId.despesasFixas)?.contexto || editingId.despesaFixaExtra?.contexto) === 'negocio');
  const displayTitle = modalType === 'pessoalInvestimento' ? 'Investimento pessoal' : modalTitle;
  const overlayClickRef = useRef(false);
  const panelRef = useRef(null);
  useDialogFocus(present && !(modalType === 'lead' && FEATURES.LEADS_DRAWER), panelRef, closeModal);


  if (!present && !retainedType) return null;
  if (modalType === 'lead' && FEATURES.LEADS_DRAWER) {
    const leadItem = editingId.leads ? (data.leads || []).find(x => x.id === editingId.leads) : null;
    return <LeadDrawer isOpen={present} onClose={closeModal} item={leadItem} />;
  }

  const handleMouseDown = (e) => {
    overlayClickRef.current = e.target === e.currentTarget;
  };

  const handleMouseUp = (e) => {
    if (e.target === e.currentTarget && overlayClickRef.current) {
      closeModal();
    }
    overlayClickRef.current = false;
  };

  return (
    <MotionLayer kind="scrim"
      className="modal-overlay open" 
      onMouseDown={handleMouseDown} 
      onMouseUp={handleMouseUp}
    >
      <MotionLayer ref={panelRef} role="dialog" aria-modal="true" aria-label={displayTitle} tabIndex={-1} className={`modal ${modalSize ? 'modal-' + modalSize : ''} ${modalType === 'lead' ? 'modal-lead' : ''} ${isFinancePJ ? 'modal-finance-pj' : ''} ${isFinancePF ? 'modal-finance-pf' : ''}`}>
        <div className="modal-header">
          <div className="modal-header-left" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div className="modal-title">{displayTitle}</div>
          </div>
          <div className="modal-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {modalType === 'lead' && (
              <button
                type="submit"
                form="lead-modal-form"
                className="btn btn-sm btn-primary lead-header-save-btn"
                title="Salvar alterações (Ctrl+S)"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ width: 13, height: 13 }}>
                  <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                  <polyline points="17 21 17 13 7 13 7 21"/>
                  <polyline points="7 3 7 8 15 8"/>
                </svg>
                <span>Salvar</span>
              </button>
            )}
            <button className="modal-close" disabled={modalType === 'pagarRecorrencia' && paymentSubmitting} onClick={closeModal} title="Fechar modal (Esc)">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
        <div className="modal-body">
          <ModalContent type={modalType} />
        </div>
      </MotionLayer>
    </MotionLayer>
  );
}

function ModalContent({ type }) {
  const data = useDash(s => s.data);
  const editingId = useDash(s => s.editingId);
  const closeModal = useDash(s => s.closeModal);

  if (type === 'lead') return <LeadForm item={data.leads.find(x => x.id === editingId.leads)} />;
  if (type === 'projeto') return <ProjetoForm key={editingId.projetos || 'new'} item={data.projetos.find(x => x.id === editingId.projetos)} />;
  if (type === 'recorrencia') return <RecorrenciaForm key={editingId.recorrencia || 'new'} item={data.recorrencia.find(x => x.id === editingId.recorrencia)} />;
  if (type === 'negocioReceita' || type === 'transacao') return <FinancaForm item={data.negocio.find(x => x.id === editingId.negocio)} defaultTipo="Receita" />;
  if (type === 'negocioDespesa') return <FinancaForm item={data.negocio.find(x => x.id === editingId.negocio)} defaultTipo="Despesa" />;
  if (type === 'parcela') return <ParcelaForm item={data.negocio.find(x => x.id === editingId.negocio)} />;
  if (type === 'pagarRecorrencia') return <PagarRecorrenciaForm key={`${editingId.recorrencia || 'new'}_${editingId.pagarCompetencia || ''}`} recorrenciaId={editingId.recorrencia} />;
  if (type === 'pessoalReceita') return <PessoalForm item={data.pessoal.find(x => x.id === editingId.pessoal)} defaultTipo="Receita" />;
  if (type === 'pessoalDespesa') return <PessoalForm item={data.pessoal.find(x => x.id === editingId.pessoal)} defaultTipo="Despesa" />;
  if (type === 'pessoalInvestimento') return <PessoalInvestimentoForm item={data.pessoal.find(x => x.id === editingId.pessoal)} />;
  if (type === 'cliente') return <ClienteForm item={data.clientes.find(x => x.id === editingId.clientes)} />;
  if (type === 'lembrete') {
    const found = data.lembretes.find(x => x.id === editingId.lembretes);
    const item = found || (editingId.lembretePrazo ? { prazo: editingId.lembretePrazo } : null);
    return <LembreteForm item={item} />;
  }
  if (type === 'verNota') return <VerNotaModal item={data.lembretes.find(x => x.id === editingId.lembretes)} />;
  if (type === 'despesaFixa') return <DespesaFixaForm item={data.despesasFixas.find(x => x.id === editingId.despesasFixas)} />;
  if (type === 'csvInfo') return <ImportLeadsModal />;
  if (type === 'csvProgress') return <CsvProgressModal />;
  if (type === 'changePassword') return <ChangePasswordForm />;
  if (type === 'feedback') return <FeedbackModal onClose={closeModal} />;
  if (type === 'importFinancas') return <ImportFinancasModal type={editingId.importType} />;
  if (type === 'atividadeManutencao') {
    const rec = data.recorrencia.find(x => x.id === editingId.recorrencia);
    const atividade = rec && editingId.atividadeManutencaoId
      ? (rec.atividades || []).find(a => a.id === editingId.atividadeManutencaoId)
      : null;
    return <AtividadeManutencaoForm key={editingId.atividadeManutencaoId || 'new'} recorrenciaId={editingId.recorrencia} atividade={atividade} />;
  }
  if (type === 'novoFechamento') {
    const lead = editingId.novoFechamentoLeadId
      ? (data.leads || []).find(x => x.id === editingId.novoFechamentoLeadId) || null
      : null;
    return <NovoFechamentoModal lead={lead} />;
  }
  return null;
}
