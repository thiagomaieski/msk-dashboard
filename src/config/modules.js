// Módulos que o usuário liga/desliga em Configurações → Sistema.
// Regra única: um módulo só some quando foi desligado explicitamente (false).
// Cadastros antigos sem a chave continuam vendo o módulo.

/** Página → chave do módulo em configData.modules. Páginas fora daqui estão sempre disponíveis. */
export const PAGE_MODULE = {
  leads: 'leads',
  projetos: 'projetos',
  recorrencia: 'recorrencia',
  'financas-negocio': 'negocio',
  'financas-pessoais': 'pessoal',
  uptime: 'uptime',
};

/** Modal de criação → módulo de que depende. */
export const MODAL_MODULE = {
  lead: 'leads',
  projeto: 'projetos',
  recorrencia: 'recorrencia',
  negocioReceita: 'negocio',
  negocioDespesa: 'negocio',
  pessoalDespesa: 'pessoal',
  pessoalReceita: 'pessoal',
};

export const isModuleOn = (modules, key) => !key || modules?.[key] !== false;
export const isPageOn = (modules, page) => isModuleOn(modules, PAGE_MODULE[page]);
export const isModalOn = (modules, modal) => isModuleOn(modules, MODAL_MODULE[modal]);
