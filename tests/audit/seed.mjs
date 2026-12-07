// Base sintética para a auditoria manual (nenhum dado real). Datas relativas a "hoje".
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const monthKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

export function buildSeed(today = new Date()) {
  const Y = today.getFullYear(), M = today.getMonth();
  const day = (offsetMonths, d) => new Date(Y, M + offsetMonths, Math.min(d, new Date(Y, M + offsetMonths + 1, 0).getDate()), 12);
  const addDays = n => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
  const ts = d => ({ __ts: new Date(d).toISOString() });
  let seq = 0; const id = p => `${p}-${String(++seq).padStart(3, '0')}`;

  const clientes = [
    { nome: 'Clínica Sorriso Pleno', razaoSocial: 'Sorriso Pleno Odontologia Ltda', cnpjCpf: '11222333000181', email: 'contato@sorriso.example.invalid', telefone: '(48) 99111-2222', status: 'Ativo' },
    { nome: 'Advocacia Ramos', razaoSocial: 'Ramos & Associados', cnpjCpf: '22333444000192', email: 'ramos@adv.example.invalid', telefone: '(48) 99222-3333', status: 'Ativo' },
    { nome: 'Pet Feliz', razaoSocial: 'Pet Feliz Comércio ME', cnpjCpf: '', email: 'pet@feliz.example.invalid', telefone: '(47) 98888-1111', status: 'Ativo' },
    { nome: 'Construtora Alicerce', razaoSocial: 'Alicerce Engenharia S/A', cnpjCpf: '33444555000103', email: 'obras@alicerce.example.invalid', telefone: '(41) 97777-0000', status: 'Ativo' },
    { nome: 'Studio Yoga Prana', razaoSocial: 'Prana Bem-Estar Ltda', cnpjCpf: '44555666000114', email: 'ola@prana.example.invalid', telefone: '(11) 96666-5555', status: 'Ativo' },
  ].map(c => ({ id: id('cli'), criadoEm: ts(day(-10, 3)), ...c }));
  const cli = n => clientes.find(c => c.nome === n);

  const leadStatuses = ['Novo', 'Novo', 'Novo', 'Abordado', 'Abordado', 'Follow-up', 'Follow-up', 'Em negociação', 'Fechado', 'Perdido', 'Novo', 'Abordado'];
  const leads = leadStatuses.map((status, i) => ({
    id: id('lead'), nome: ['Ótica Visão', 'Padaria Trigo', 'Academia Força', 'Escola Saber', 'Imobiliária Lar', 'Dr. Paulo Cardio', 'Estética Bella', 'Hotel Mar Azul', 'Restaurante Sabor', 'Loja Moda Viva', 'Auto Peças Turbo', 'Floricultura Jardim'][i],
    nicho: ['Varejo', 'Alimentação', 'Saúde', 'Educação', 'Imobiliário', 'Clínicas médicas', 'Estética', 'Turismo', 'Alimentação', 'Varejo', 'Automotivo', 'Varejo'][i],
    status, telefone: `(48) 9${8000 + i}-${1000 + i}`, cidade: 'Florianópolis', site: i % 3 ? `https://lead${i}.example.invalid` : '',
    proximoContato: status === 'Follow-up' || status === 'Abordado' ? iso(addDays(i % 2 ? -2 : 3)) : '',
    ultimoContato: status !== 'Novo' ? iso(addDays(-5)) : '',
    valorEstimado: 2500 + i * 300,
    criadoEm: ts(addDays(-20 + i)),
  }));

  const projetos = [
    { cliente: 'Construtora Alicerce', descricao: 'Site institucional + blog', valor: 6000, status: 'Em andamento', pagamento: '50% adiantado', prazo: iso(addDays(10)), fechadoEm: iso(day(-1, 5)), nf: 'pendente' },
    { cliente: 'Pet Feliz', descricao: 'Loja virtual', valor: 4500, status: 'Em andamento', pagamento: 'Pendente', prazo: iso(addDays(-3)), fechadoEm: iso(day(-1, 20)), nf: 'nao' },
    { cliente: 'Studio Yoga Prana', descricao: 'Landing page aulas', valor: 1800, status: 'Concluído', pagamento: 'Pago', prazo: iso(day(-2, 15)), fechadoEm: iso(day(-3, 1)), nf: 'sim' },
    { cliente: 'Advocacia Ramos', descricao: 'Redesign do site', valor: 3200, status: 'Aguardando cliente', pagamento: 'Parcial (50%)', prazo: iso(addDays(25)), fechadoEm: iso(day(0, 2)), nf: 'pendente' },
  ].map(p => ({ id: id('proj'), clienteId: cli(p.cliente)?.id || '', criadoEm: ts(p.fechadoEm), tarefas: [], ...p }));

  const recorrencia = [
    { cliente: 'Clínica Sorriso Pleno', plano: 'Manutenção + hospedagem', valor: 450, periodicidade: 'Mensal', vencimento: '10', dataInicio: iso(day(-11, 10)), metodoPagamento: 'PIX', limiteHoras: 4 },
    { cliente: 'Advocacia Ramos', plano: 'Hospedagem e suporte', valor: 250, periodicidade: 'Mensal', vencimento: '5', dataInicio: iso(day(-6, 5)), metodoPagamento: 'Boleto' },
    { cliente: 'Pet Feliz', plano: 'Gestão da loja', valor: 600, periodicidade: 'Mensal', vencimento: '20', dataInicio: iso(day(-3, 20)), metodoPagamento: 'PIX' },
    { cliente: 'Construtora Alicerce', plano: 'Hospedagem anual', valor: 1200, periodicidade: 'Anual', renovacao: iso(addDays(8)), dataInicio: iso(day(-12, 15)), metodoPagamento: 'PIX' },
    { cliente: 'Studio Yoga Prana', plano: 'SEO trimestral', valor: 900, periodicidade: 'Trimestral', renovacao: iso(day(1, 12)), dataInicio: iso(day(-2, 12)), metodoPagamento: 'Cartão' },
    { cliente: 'Studio Yoga Prana', plano: 'Plano antigo (cancelado)', valor: 300, periodicidade: 'Mensal', vencimento: '15', status: 'Inativo', dataInicio: iso(day(-12, 15)) },
    { cliente: 'Cliente Sem Cadastro', plano: 'Hospedagem simples', valor: 120, periodicidade: 'Mensal', vencimento: '1' }, // sem dataInicio (legado)
  ].map(r => ({ id: id('rec'), status: 'Ativo', clienteId: cli(r.cliente)?.id || '', criadoEm: ts(r.dataInicio || day(-1, 1)), competencias: {}, ...r }));

  const negocio = [];
  // Mensalidades pagas nos meses anteriores (com vínculo), mês atual só a da Advocacia.
  for (const r of recorrencia.filter(r => r.periodicidade === 'Mensal' && r.status === 'Ativo' && r.dataInicio)) {
    const start = new Date(r.dataInicio + 'T12:00:00');
    for (let off = -12; off <= 0; off++) {
      const d = day(off, parseInt(r.vencimento, 10));
      if (d < start) continue;
      if (off === 0 && r.cliente !== 'Advocacia Ramos') continue;
      const comp = monthKey(d);
      negocio.push({ tipo: 'Receita', descricao: r.plano, valor: r.valor, valorLiquido: r.valor, taxaGateway: 0, data: iso(d), categoria: 'Receita Recorrente', entidade: r.cliente, clienteId: r.clienteId, nf: off < -1 ? 'sim' : 'pendente', formaPagamento: r.metodoPagamento, origemAutomatica: 'recorrencia', recorrenciaId: r.id, competencia: comp, referenciaMes: comp, pago: true });
      if (off < -1) r.competencias[comp] = { nfEmitida: true, nfEmitidaEm: iso(d) };
    }
  }
  // Anual paga no ano passado (antes de existir o campo "pago").
  const anual = recorrencia.find(r => r.periodicidade === 'Anual');
  negocio.push({ tipo: 'Receita', descricao: anual.plano, valor: 1200, data: iso(day(-12, 15)), categoria: 'Receita Recorrente', entidade: anual.cliente, clienteId: anual.clienteId, nf: 'sim', origemAutomatica: 'recorrencia', recorrenciaId: anual.id, competencia: monthKey(day(-12, 15)) });
  // Trimestral pago no início.
  const tri = recorrencia.find(r => r.periodicidade === 'Trimestral');
  negocio.push({ tipo: 'Receita', descricao: tri.plano, valor: 900, valorLiquido: 873, taxaGateway: 27, data: iso(day(-2, 12)), categoria: 'Receita Recorrente', entidade: tri.cliente, clienteId: tri.clienteId, nf: 'sim', formaPagamento: 'Cartão', origemAutomatica: 'recorrencia', recorrenciaId: tri.id, competencia: monthKey(day(-2, 12)), pago: true });
  // Projeto parcelado 3x (Alicerce): 1ª paga, 2ª no mês atual a receber, 3ª futura.
  const grupo = 'grp-alicerce';
  [-1, 0, 1].forEach((off, i) => negocio.push({ tipo: 'Receita', descricao: `Site institucional (${i + 1}/3)`, valor: 1000, valorLiquido: 1000, data: iso(day(off, 5)), categoria: 'Projetos', entidade: 'Construtora Alicerce', clienteId: cli('Construtora Alicerce').id, projetoId: projetos[0].id, nf: i === 0 ? 'sim' : 'pendente', formaPagamento: 'PIX', pago: i === 0, parcelamento: { grupoId: grupo, parcela: i + 1, total: 3, valorTotal: 3000 } }));
  // Receitas avulsas antigas (sem campo pago) ao longo do ano.
  for (let off = -11; off <= -1; off += 2) negocio.push({ tipo: 'Receita', descricao: 'Freela avulso', valor: 800 + off * -20, data: iso(day(off, 18)), categoria: 'Freelancer', entidade: 'Diversos', nf: 'nao' });
  negocio.push({ tipo: 'Receita', descricao: 'Landing page aulas', valor: 1800, data: iso(day(-3, 2)), categoria: 'Projetos', entidade: 'Studio Yoga Prana', projetoId: projetos[2].id, nf: 'sim', pago: true });
  // Despesas do negócio: DAS mensal (fixa), Adobe no cartão.
  const despesasFixas = [
    { descricao: 'DAS MEI', valor: 81.05, dia: '20', categoria: 'Impostos', contexto: 'negocio', valorReajustaEm: String(Y) },
    { descricao: 'Adobe Creative Cloud', valor: 124, dia: '8', categoria: 'Ferramentas', contexto: 'negocio', cartao: true },
    { descricao: 'Aluguel', valor: 1800, dia: '10', categoria: 'Moradia', contexto: 'pessoal' },
    { descricao: 'Internet fibra', valor: 119.9, dia: '15', categoria: 'Moradia', contexto: 'pessoal' },
    { descricao: 'Academia', valor: 99.9, dia: '5', categoria: 'Saúde', contexto: 'pessoal', cartao: true },
  ].map(d => ({ id: id('fixa'), criadoEm: ts(day(-12, 1)), ...d }));
  const das = despesasFixas[0], adobe = despesasFixas[1];
  for (let off = -11; off <= -1; off++) {
    negocio.push({ tipo: 'Despesa', descricao: das.descricao, valor: das.valor, data: iso(day(off, 20)), categoria: 'Impostos', despesaFixaId: das.id, referenciaMes: monthKey(day(off, 20)), origemAutomatica: 'despesaFixa', pago: true });
    negocio.push({ tipo: 'Despesa', descricao: adobe.descricao, valor: adobe.valor, data: iso(day(off, 8)), categoria: 'Ferramentas', cartao: true, despesaFixaId: adobe.id, referenciaMes: monthKey(day(off, 8)), origemAutomatica: 'despesaFixa' });
  }

  const pessoal = [];
  for (let off = -11; off <= 0; off++) {
    pessoal.push({ tipo: 'Despesa', descricao: 'Aluguel', valor: 1800, data: iso(day(off, 10)), categoria: 'Moradia', despesaFixaId: despesasFixas[2].id, referenciaMes: monthKey(day(off, 10)), origemAutomatica: 'despesaFixa', pago: off < 0 });
    if (off < 0) pessoal.push({ tipo: 'Despesa', descricao: 'Internet fibra', valor: 119.9, data: iso(day(off, 15)), categoria: 'Moradia', despesaFixaId: despesasFixas[3].id, referenciaMes: monthKey(day(off, 15)), origemAutomatica: 'despesaFixa', pago: true });
    pessoal.push({ tipo: 'Despesa', descricao: 'Mercado', valor: 650 + (off % 3) * 40, data: iso(day(off, 6)), categoria: 'Alimentação', cartao: true });
    pessoal.push({ tipo: 'Despesa', descricao: 'Aporte Tesouro Selic', valor: 1000, data: iso(day(off, 25 > today.getDate() && off === 0 ? 2 : 25)), categoria: 'Investimentos', investimento: true });
  }
  [-1, 0, 1, 2].forEach((off, i) => pessoal.push({ tipo: 'Despesa', descricao: `Notebook (${i + 1}/4)`, valor: 1250, data: iso(day(off, 3)), categoria: 'Outros', cartao: true, parcelamento: { grupoId: 'grp-notebook', parcela: i + 1, total: 4, valorTotal: 5000 } }));
  pessoal.push({ tipo: 'Receita', descricao: 'Restituição IR', valor: 820, data: iso(day(-5, 30)), categoria: 'Outros' });

  const lembretes = [
    { titulo: 'Emitir NFs do mês', prazo: iso(addDays(1)), horario: '09:00', prioridade: 'Alta', categoria: 'Financeiro' },
    { titulo: 'Reunião Alicerce', prazo: iso(today), horario: '15:00', prioridade: 'Média', categoria: 'Reunião' },
    { titulo: 'Renovar domínio Pet Feliz', prazo: iso(addDays(-2)), horario: '', prioridade: 'Alta', categoria: 'Projetos' },
  ].map(l => ({ id: id('lem'), done: false, criadoEm: ts(addDays(-7)), ...l }));

  const withIds = (list, p) => list.map(x => ({ id: x.id || id(p), criadoEm: x.criadoEm || ts(x.data ? x.data + 'T12:00:00' : today), ...x }));
  const settings = {
    nichos: ['Varejo', 'Alimentação', 'Saúde', 'Educação', 'Imobiliário', 'Clínicas médicas', 'Estética', 'Turismo', 'Automotivo'],
    categoriasPessoal: ['Alimentação', 'Moradia', 'Transporte', 'Saúde', 'Lazer', 'Educação', 'Vestuário', 'Assinaturas', 'Investimentos', 'Outros'],
    categoriasNegocioDespesa: ['Marketing', 'Ferramentas', 'Impostos', 'Operacional', 'Fornecedores', 'Serviços', 'Transporte', 'Outros'],
    categoriasReceita: ['Receita Recorrente', 'Projetos', 'Freelancer', 'Comissão', 'Outros'],
    modules: { leads: true, projetos: true, recorrencia: true, negocio: true, pessoal: true, clientes: true, uptime: false },
    cartaoNome: 'Nubank', cartaoVenc: 5, metaFaturamento: 7000, limiteAnual: 81000, aliquotaImposto: 0, metaInvestimento: 1500,
    tipoEmpresa: 'MEI', codigoServicoNfPadrao: '01.07', lancarDespesasAuto: false, notifEnabled: true, theme: 'dark', zoom: '100',
    metaAbordagensDia: 10,
  };
  return {
    uid: 'audit-user',
    collections: {
      clientes, leads, projetos, recorrencia, despesasFixas, lembretes,
      negocio: withIds(negocio, 'neg'), pessoal: withIds(pessoal, 'pes'),
      // Dois alertas no formato antigo (devem sumir na migração) e um aviso enviado (fica).
      notificacoes: [
        { id: 'legacy1', title: 'Projeto Atrasado: Loja virtual', message: 'Prazo venceu há 3 dia(s).', priority: 'Alta', reminderId: 'proj-atrasado-x', lida: false, criadoEm: ts(addDays(-3)) },
        { id: 'legacy2', title: 'Emitir NF Hoje', message: 'Recorrência pendente', priority: 'Alta', reminderId: 'nf-hoje-y', lida: false, criadoEm: ts(addDays(-1)) },
        { id: 'aviso1', title: 'Nova versão do painel', message: 'As notificações agora somem sozinhas quando você resolve a pendência.', priority: 'Baixa', reminderId: 'broadcast-1', lida: false, criadoEm: ts(addDays(-1)) },
      ],
    },
    docs: {
      'settings/main': settings,
      'profile/info': { name: 'Usuário Auditoria', email: 'auditoria@example.invalid', photoURL: '', setupCompleted: true, role: 'user' },
    },
  };
}
