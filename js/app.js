import * as db from './db.js';
import { gerarEscala, expandirVagas, mediasPorFuncao, eventosDoMes, chaveEvento, dataDoEvento, cultoDoEvento, FREQS } from './gerador.js';
import { dadosExemplo } from './exemplo.js';

// ---------------------------------------------------------------- utilidades
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SEMANA_LONGA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const nomeMes = (ym) => { const [y, m] = ym.split('-'); return `${MESES[m - 1]} de ${y}`; };
const diasDoMes = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`);
};
const dow = (d) => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).getDay(); };
const fmtData = (d) => `${SEMANA[dow(d)]} ${d.slice(8, 10)}/${d.slice(5, 7)}`;
// Evento = "AAAA-MM-DD HH:MM~idCulto" (ou só a data, em meses antigos).
function infoEvento(k, depId) {
  const c = dep(depId)?.cultos?.find((x) => x.id === cultoDoEvento(k));
  const hora = k.length > 10 && k.slice(11, 16) !== '--:--' ? k.slice(11, 16).replace(':', 'h') : '';
  return { data: dataDoEvento(k), nome: c?.nome || (cultoDoEvento(k) === 'extra' ? 'Culto extra' : ''), hora };
}
const fmtEvento = (k, depId) => {
  const i = infoEvento(k, depId);
  return `${fmtData(i.data)}${i.hora ? ' · ' + i.hora : ''}${i.nome ? ' · ' + i.nome : ''}`;
};
const fmtPrazo = (d) => (d ? `${d.slice(8)}/${d.slice(5, 7)}` : '');
const hoje = () => new Date().toLocaleDateString('sv-SE');
const estrelas = (n) => '★'.repeat(+n || 0) + '☆'.repeat(3 - (+n || 0));
const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
function toast(msg, erro) {
  const t = document.createElement('div');
  t.className = 'toast' + (erro ? ' erro' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}
const linkBase = () => location.href.split('#')[0];

// ---------------------------------------------------------------- estado
const CONFIG_PADRAO = {
  funcoes: [
    { nome: 'Ministro(a)', tipo: 'voz' },
    { nome: 'Soprano', tipo: 'voz' },
    { nome: 'Contralto', tipo: 'voz' },
    { nome: 'Tenor', tipo: 'voz' },
    { nome: 'Barítono/Baixo', tipo: 'voz' },
    { nome: 'Teclado', tipo: 'instrumento' },
    { nome: 'Violão', tipo: 'instrumento' },
    { nome: 'Guitarra', tipo: 'instrumento' },
    { nome: 'Contrabaixo', tipo: 'instrumento' },
    { nome: 'Bateria', tipo: 'instrumento' },
  ],
  departamentos: [
    { id: 'igreja', nome: 'Música Verbo da Vida - Arvoredo', curto: 'Arvoredo',
      cultos: [
        { id: 'c1', nome: 'Culto da manhã', dia: 0, hora: '09:00', freq: 'semanal' },
        { id: 'c2', nome: 'Culto da noite', dia: 0, hora: '18:00', freq: 'semanal' },
      ],
      vagas: { 'Ministro(a)': 1, Soprano: 1, Contralto: 1, Tenor: 1, Teclado: 1, 'Violão': 1, Contrabaixo: 1, Bateria: 1 } },
    { id: 'juventude', nome: 'Move Music', curto: 'Move',
      cultos: [],
      vagas: { 'Ministro(a)': 1, Soprano: 1, Contralto: 1, Teclado: 1, 'Violão': 1, Guitarra: 1, Contrabaixo: 1, Bateria: 1 } },
  ],
};

const S = { config: null, membros: [], meses: [], indisp: [], escalas: [], admins: [] };
const UI = {
  eu: null, pinOk: false, rascunho: {}, obs: {},
  escMes: null, escDep: null, destaque: localStorage.getItem('escala-eu') || '',
  aba: 'musicos', editando: null, filtroDep: '', datasAbertas: null,
  gMes: null, gDep: null, gEscala: null, gAlterado: false,
};

async function carregar() {
  const [config, membros, meses, indisp, escalas, admins] = await Promise.all([
    db.obter('config', 'main'), db.listar('membros'), db.listar('meses'),
    db.listar('indisp'), db.listar('escalas'), db.listarAdmins(),
  ]);
  S.admins = admins.sort();
  S.config = config || structuredClone(CONFIG_PADRAO);
  for (const d of S.config.departamentos) {
    const padrao = CONFIG_PADRAO.departamentos.find((x) => x.id === d.id);
    if (padrao && /^Música da (Igreja|Juventude)$/.test(d.nome)) { d.nome = padrao.nome; d.curto = padrao.curto; }
    if (!d.cultos) {
      d.cultos = (d.dias || []).map((dia, i) => ({ id: 'c' + (i + 1), nome: 'Culto de ' + SEMANA_LONGA[dia], dia, hora: '', freq: 'semanal' }));
      delete d.dias;
    }
  }
  S.membros = membros.sort(porNome);
  S.meses = meses.sort((a, b) => b.id.localeCompare(a.id));
  S.indisp = indisp;
  S.escalas = escalas;
}

const dep = (id) => S.config.departamentos.find((d) => d.id === id);
const curto = (id) => { const d = dep(id); return d?.curto || (d?.nome || id).replace(/^Música (da |de )?/, ''); };
const membro = (id) => S.membros.find((m) => m.id === id);
const mes = (id) => S.meses.find((m) => m.id === id);
const mesAberto = (m) => m.aberto && (!m.prazo || m.prazo >= hoje());
const vagasLista = (d) => S.config.funcoes
  .filter((f) => +(d.vagas?.[f.nome] || 0) > 0)
  .map((f) => ({ funcao: f.nome, qtd: +d.vagas[f.nome] }));
const tipoFuncao = (nome) => S.config.funcoes.find((f) => f.nome === nome)?.tipo || 'instrumento';
const funcaoDaChave = (chave) => (S.config.funcoes.some((f) => f.nome === chave) ? chave : chave.replace(/ \d+$/, ''));
const indispDe = (mesId, membroId) => S.indisp.find((i) => i.mes === mesId && i.membroId === membroId);
const datasDoMembro = (m, mm) => [...new Set((m.deps || []).flatMap((d) => (mm.datas?.[d] || []).map(dataDoEvento)))].sort();

// ---------------------------------------------------------------- render
const app = document.getElementById('app');
const rota = () => {
  const [p, ...r] = location.hash.replace(/^#\/?/, '').split('/');
  return { p: p || '', r };
};

function render() {
  const { p } = rota();
  let corpo;
  if (p === 'disp') corpo = telaDisp();
  else if (p === 'escala') corpo = telaEscala();
  else if (p === 'admin') corpo = telaAdmin();
  else corpo = telaInicio();
  const aviso = db.modoDemo
    ? `<div class="demo">Modo demonstração: os dados ficam só neste aparelho. Veja o LEIAME para colocar no ar.</div>` : '';
  app.innerHTML = `
    ${aviso}
    <header class="topo">
      <a href="#/" class="marca"><img class="logo" src="img/icone-192.png" alt=""> Escala</a>
      <nav>
        <a href="#/disp" class="${p === 'disp' ? 'ativo' : ''}">Indisponibilidade</a>
        <a href="#/escala" class="${p === 'escala' ? 'ativo' : ''}">Escala</a>
        <a href="#/admin" class="${p === 'admin' ? 'ativo' : ''}">Admin</a>
      </nav>
    </header>
    <main>${corpo}</main>`;
}

// ---------------------------------------------------------------- início
function telaInicio() {
  const abertos = S.meses.filter(mesAberto);
  const publicadas = S.escalas.filter((e) => e.publicada);
  return `
    <section class="hero">
      <img src="img/logo.png" alt="Igreja Verbo da Vida">
      <h1>Escala</h1>
      <p>${S.config.departamentos.map((d) => esc(d.nome)).join(' · ')}</p>
    </section>
    <a class="card grande" href="#/disp">
      <span class="ico">📅</span>
      <span><b>Marcar minhas indisponibilidades</b>
      <small>${abertos.length ? 'Aberto: ' + abertos.map((m) => nomeMes(m.id) + (m.prazo ? ` (até ${fmtPrazo(m.prazo)})` : '')).join(', ') : 'Nenhum mês aberto no momento'}</small></span>
    </a>
    <a class="card grande" href="#/escala">
      <span class="ico">🎵</span>
      <span><b>Ver a escala</b>
      <small>${publicadas.length ? 'Escalas publicadas disponíveis' : 'Ainda não há escala publicada'}</small></span>
    </a>`;
}

// ---------------------------------------------------------------- membro: indisponibilidade
function telaDisp() {
  if (!UI.eu) {
    const ativos = S.membros.filter((m) => m.ativo !== false);
    return `
      <h2>Quem é você?</h2>
      <input class="busca" type="search" placeholder="Buscar seu nome…" data-filtro=".lista-nomes button">
      <div class="lista-nomes">
        ${ativos.map((m) => `<button data-a="souEu" data-id="${m.id}">${esc(m.nome)}
          <small>${(m.deps || []).map((d) => esc(dep(d)?.nome || d)).join(' · ')}</small></button>`).join('')
          || '<p class="vazio">Nenhum músico cadastrado ainda.</p>'}
      </div>`;
  }
  const eu = membro(UI.eu);
  if (!eu) { UI.eu = null; return telaDisp(); }
  if (eu.pinHash && !UI.pinOk) {
    return `
      <h2>Olá, ${esc(eu.nome)}!</h2>
      <form class="card form" data-f="pin">
        <label>Digite seu PIN<input name="pin" inputmode="numeric" autocomplete="off" maxlength="8" autofocus required></label>
        <div class="botoes"><button class="btn">Entrar</button>
        <button type="button" class="btn sec" data-a="trocarPessoa">Não sou eu</button></div>
      </form>`;
  }
  const abertos = S.meses.filter(mesAberto).filter((mm) => datasDoMembro(eu, mm).length);
  const cab = `<div class="linha"><h2>Olá, ${esc(eu.nome.split(' ')[0])}!</h2>
    <button class="btn sec peq" data-a="trocarPessoa">Trocar pessoa</button></div>`;
  if (!abertos.length) {
    return cab + `<div class="card vazio">Nenhum mês está aberto para marcar indisponibilidade agora.
      Quando o administrador abrir, é só voltar aqui.</div>`;
  }
  return cab + `<p class="dica">Toque nos dias em que você <b>NÃO</b> pode servir. Depois toque em <b>Salvar</b>.</p>` +
    abertos.map((mm) => {
      const datas = datasDoMembro(eu, mm);
      const salvo = indispDe(mm.id, eu.id);
      if (!UI.rascunho[mm.id]) {
        UI.rascunho[mm.id] = new Set(salvo?.datas || []);
        UI.obs[mm.id] = salvo?.obs || '';
      }
      const sel = UI.rascunho[mm.id];
      const tags = (d) => (eu.deps || []).length < 2 ? '' : (eu.deps || []).filter((k) => (mm.datas?.[k] || []).some((e) => dataDoEvento(e) === d))
        .map((k) => `<i>${esc(curto(k))}</i>`).join('');
      return `
      <section class="card">
        <div class="linha"><h3>${nomeMes(mm.id)}</h3>${mm.prazo ? `<span class="badge">até ${fmtPrazo(mm.prazo)}</span>` : ''}</div>
        ${calendario(mm.id, (d) => {
          if (!datas.includes(d)) return { cls: 'fora' };
          return { cls: 'evento' + (sel.has(d) ? ' off' : ''), a: `data-a="toggleDia" data-mes="${mm.id}" data-d="${d}"`, extra: tags(d) };
        })}
        <div class="legenda"><span class="sw evento"></span> posso <span class="sw evento off"></span> não posso</div>
        <label>Observação (opcional)<textarea data-obs="${mm.id}" rows="2" placeholder="Ex.: só posso à noite">${esc(UI.obs[mm.id])}</textarea></label>
        <button class="btn largo" data-a="salvarIndisp" data-mes="${mm.id}">
          ${sel.size ? `Salvar (${sel.size} dia${sel.size > 1 ? 's' : ''} indisponível${sel.size > 1 ? 'is' : ''})` : 'Salvar (posso em todos)'}
        </button>
        ${salvo ? `<p class="ok">✓ Enviado em ${new Date(salvo.atualizado).toLocaleString('pt-BR')}</p>` : '<p class="pend">Ainda não enviado</p>'}
      </section>`;
    }).join('');
}

function calendario(ym, info) {
  const dias = diasDoMes(ym);
  const vazios = Array.from({ length: dow(dias[0]) }, () => '<span></span>');
  return `<div class="cal">
    ${SEMANA.map((s) => `<b>${s[0]}</b>`).join('')}
    ${vazios.join('')}
    ${dias.map((d) => {
      const i = info(d) || {};
      return i.a
        ? `<button class="dia ${i.cls}" ${i.a}>${+d.slice(8)}${i.extra ? `<span>${i.extra}</span>` : ''}</button>`
        : `<span class="dia ${i.cls || ''}">${+d.slice(8)}</span>`;
    }).join('')}
  </div>`;
}

// ---------------------------------------------------------------- escala publicada
function telaEscala() {
  const pub = S.escalas.filter((e) => e.publicada);
  const mesesPub = [...new Set(pub.map((e) => e.mes))].sort();
  if (!mesesPub.length) return `<h2>Escala</h2><div class="card vazio">Nenhuma escala publicada ainda.</div>`;
  const atual = hoje().slice(0, 7);
  if (!UI.escMes || !mesesPub.includes(UI.escMes)) UI.escMes = mesesPub.find((m) => m >= atual) || mesesPub.at(-1);
  const deps = pub.filter((e) => e.mes === UI.escMes).map((e) => e.dep);
  if (!UI.escDep || !deps.includes(UI.escDep)) UI.escDep = deps[0];
  const e = pub.find((x) => x.mes === UI.escMes && x.dep === UI.escDep);
  const nomes = S.membros.filter((m) => m.ativo !== false);
  return `
    <h2>Escala</h2>
    <div class="filtros">
      <select data-c="escMes">${mesesPub.map((m) => `<option value="${m}" ${m === UI.escMes ? 'selected' : ''}>${nomeMes(m)}</option>`).join('')}</select>
      <select data-c="destaque"><option value="">Destacar meu nome…</option>
        ${nomes.map((m) => `<option value="${m.id}" ${m.id === UI.destaque ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select>
    </div>
    <div class="abas">${deps.map((d) => `<button data-a="escDep" data-dep="${d}" class="${d === UI.escDep ? 'ativo' : ''}">${esc(dep(d)?.nome || d)}</button>`).join('')}</div>
    ${(() => {
      const passados = Object.keys(e.dias).filter((k) => dataDoEvento(k) < hoje()).length;
      const total = Object.keys(e.dias).length;
      if (!passados) return blocosEscala(e, UI.destaque);
      if (passados === total) return `<p class="dica">Todos os cultos deste mês já passaram (histórico).</p>` + blocosEscala(e, UI.destaque);
      return `<button class="btn sec peq" data-a="verPassados">${UI.verPassados ? 'Esconder' : 'Mostrar'} ${passados} culto${passados > 1 ? 's' : ''} que já passou${passados > 1 ? 'ram' : ''}</button>`
        + blocosEscala(e, UI.destaque, !UI.verPassados);
    })()}
    <a class="btn largo whats" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(textoWhats(e))}">Compartilhar no WhatsApp</a>`;
}

function blocosEscala(e, destaque, esconderPassados) {
  const chaves = Object.keys(e.dias).sort().filter((k) => !esconderPassados || dataDoEvento(k) >= hoje());
  return `<div class="grade-escala">${chaves.map((d) => {
    const linhas = Object.entries(e.dias[d]);
    const grupo = (tipo, titulo) => {
      const ls = linhas.filter(([k]) => tipoFuncao(funcaoDaChave(k)) === tipo);
      if (!ls.length) return '';
      return `<h4>${titulo}</h4>` + ls.map(([k, id]) => {
        const m = membro(id);
        return `<div class="slot ${id && id === destaque ? 'eu' : ''}"><span>${esc(k)}</span><b>${m ? esc(m.nome) : '<em>a definir</em>'}</b></div>`;
      }).join('');
    };
    const tem = destaque && linhas.some(([, id]) => id === destaque);
    return `<article class="card dia-escala ${tem ? 'tem-eu' : ''} ${dataDoEvento(d) < hoje() ? 'passado' : ''}"><h3>${esc(fmtEvento(d, e.dep))}</h3>
      ${grupo('voz', '🎤 Vozes')}${grupo('instrumento', '🎸 Instrumentos')}</article>`;
  }).join('')}</div>`;
}

function textoWhats(e) {
  let t = `*Escala ${dep(e.dep)?.nome || e.dep} - ${nomeMes(e.mes)}*\n`;
  for (const d of Object.keys(e.dias).sort()) {
    t += `\n*${fmtEvento(d, e.dep)}*\n`;
    for (const [k, id] of Object.entries(e.dias[d])) t += `${k}: ${membro(id)?.nome || 'a definir'}\n`;
  }
  return t + `\nVer online: ${linkBase()}#/escala`;
}

// ---------------------------------------------------------------- admin
function telaAdmin() {
  if (!db.adminLogado()) {
    if (!S.admins.length) {
      return `<h2>Primeiro acesso</h2>
      <p class="dica">Ainda não existe administrador. Crie agora o seu usuário e senha.
        Quem criar primeiro vira o administrador principal; depois você pode adicionar outros em Ajustes.</p>
      <form class="card form" data-f="primeiroAdmin">
        <label>Usuário<input name="usuario" required autocomplete="username" autocapitalize="none" placeholder="ex.: pedro"></label>
        <label>Senha<input name="senha" type="password" required minlength="4" autocomplete="new-password" placeholder="mínimo 4 caracteres"></label>
        <label>Repita a senha<input name="senha2" type="password" required minlength="4" autocomplete="new-password"></label>
        <button class="btn">Criar administrador</button>
      </form>`;
    }
    return `<h2>Área do administrador</h2>
      <form class="card form" data-f="login">
        <label>Usuário<input name="usuario" required autocomplete="username" autocapitalize="none"></label>
        <label>Senha<input name="senha" type="password" required autocomplete="current-password"></label>
        <button class="btn">Entrar</button>
      </form>`;
  }
  const abas = [['musicos', 'Músicos'], ['meses', 'Meses'], ['gerar', 'Montar escala'], ['ajustes', 'Ajustes']];
  const conteudo = { musicos: admMusicos, meses: admMeses, gerar: admGerar, ajustes: admAjustes }[UI.aba]();
  return `
    <div class="abas adm">${abas.map(([k, n]) => `<button data-a="aba" data-aba="${k}" class="${UI.aba === k ? 'ativo' : ''}">${n}</button>`).join('')}
      <button data-a="sair" class="sair">Sair (${esc(db.usuarioLogado())})</button></div>
    ${conteudo}`;
}

// ---- músicos
function admMusicos() {
  if (UI.editando) return formMusico(UI.editando === 'novo' ? null : membro(UI.editando));
  const lista = S.membros.filter((m) => !UI.filtroDep || (m.deps || []).includes(UI.filtroDep));
  return `
    <div class="linha"><h2>Músicos (${lista.length})</h2><button class="btn" data-a="novoMusico">+ Novo</button></div>
    <div class="filtros">
      <select data-c="filtroDep"><option value="">Todos os departamentos</option>
        ${S.config.departamentos.map((d) => `<option value="${d.id}" ${UI.filtroDep === d.id ? 'selected' : ''}>${esc(d.nome)}</option>`).join('')}</select>
      <input class="busca" type="search" placeholder="Buscar…" data-filtro=".lista-musicos .card">
    </div>
    <div class="lista-musicos">
    ${lista.map((m) => `
      <button class="card musico ${m.ativo === false ? 'inativo' : ''}" data-a="editarMusico" data-id="${m.id}">
        <div class="linha"><b>${esc(m.nome)}</b><span>${(m.deps || []).map((d) => `<i class="chip">${esc(curto(d))}</i>`).join('')}</span></div>
        <div class="funcs">${Object.entries(m.funcoes || {}).map(([f, n]) =>
          `<span class="func ${tipoFuncao(f)}">${esc(f)} <em>${estrelas(n)}</em></span>`).join('')}</div>
        ${m.ativo === false ? '<small>inativo</small>' : ''}
      </button>`).join('') || '<p class="vazio">Nenhum músico cadastrado. Toque em “+ Novo”, ou carregue os dados de exemplo em Ajustes.</p>'}
    </div>`;
}

function formMusico(m) {
  const f = m?.funcoes || {};
  const linhaFuncao = (fn) => `
    <div class="nivel-linha"><span>${esc(fn.nome)}</span>
      <div class="niveis">${[0, 1, 2, 3].map((n) => `
        <label><input type="radio" name="f::${esc(fn.nome)}" value="${n}" ${(+f[fn.nome] || 0) === n ? 'checked' : ''}>
        <span>${n === 0 ? '—' : n}</span></label>`).join('')}</div></div>`;
  return `
    <h2>${m ? 'Editar músico' : 'Novo músico'}</h2>
    <form class="card form" data-f="musico" data-id="${m?.id || ''}">
      <label>Nome<input name="nome" value="${esc(m?.nome)}" required></label>
      <fieldset><legend>Departamentos</legend>
        ${S.config.departamentos.map((d) => `<label class="check"><input type="checkbox" name="dep" value="${d.id}" ${(m?.deps || []).includes(d.id) || (!m && S.config.departamentos.length === 1) ? 'checked' : ''}> ${esc(d.nome)}</label>`).join('')}
      </fieldset>
      <fieldset><legend>Vozes <small>nível técnico: 1 básico · 2 intermediário · 3 avançado</small></legend>
        ${S.config.funcoes.filter((x) => x.tipo === 'voz').map(linhaFuncao).join('')}</fieldset>
      <fieldset><legend>Instrumentos</legend>
        ${S.config.funcoes.filter((x) => x.tipo === 'instrumento').map(linhaFuncao).join('')}</fieldset>
      <div class="duas">
        <label>PIN (opcional)<input name="pin" inputmode="numeric" maxlength="8" placeholder="${m?.pinHash ? 'mantém o atual' : 'ex.: 4 dígitos'}"></label>
        <label>Máx. escalas no mês<input name="maxMes" type="number" min="0" value="${esc(m?.maxMes ?? '')}" placeholder="sem limite"></label>
      </div>
      ${m?.pinHash ? '<label class="check"><input type="checkbox" name="tirarPin"> Remover PIN</label>' : ''}
      <label class="check"><input type="checkbox" name="ativo" ${m?.ativo === false ? '' : 'checked'}> Ativo (entra nas escalas)</label>
      <div class="botoes">
        <button class="btn">Salvar</button>
        <button type="button" class="btn sec" data-a="cancelarMusico">Cancelar</button>
        ${m ? `<button type="button" class="btn perigo" data-a="excluirMusico" data-id="${m.id}">Excluir</button>` : ''}
      </div>
    </form>`;
}

// ---- meses
function admMeses() {
  const prox = (() => { const d = new Date(); d.setMonth(d.getMonth() + 1); return d.toLocaleDateString('sv-SE').slice(0, 7); })();
  return `
    <h2>Meses</h2>
    <form class="card form linha" data-f="novoMes">
      <label>Novo mês<input type="month" name="mes" value="${prox}" required></label>
      <button class="btn">Criar mês</button>
    </form>
    <p class="dica">Ao criar, as datas vêm dos cultos fixos (recorrentes) definidos em Ajustes. Você pode tirar ou incluir datas antes de abrir.</p>
    ${S.meses.map((mm) => {
      const resp = S.config.departamentos.map((d) => {
        const ms = S.membros.filter((m) => m.ativo !== false && (m.deps || []).includes(d.id));
        const pend = ms.filter((m) => !indispDe(mm.id, m.id));
        return { d, total: ms.length, pend };
      });
      const editar = UI.datasAbertas === mm.id;
      return `
      <section class="card">
        <div class="linha"><h3>${nomeMes(mm.id)}</h3>
          <span class="badge ${mesAberto(mm) ? 'verde' : ''}">${mesAberto(mm) ? 'Aberto' : mm.aberto ? 'Prazo encerrado' : 'Fechado'}</span></div>
        <div class="duas">
          <label>Prazo para marcar<input type="date" value="${mm.prazo || ''}" data-c="prazo" data-mes="${mm.id}"></label>
          <button class="btn ${mm.aberto ? 'sec' : ''}" data-a="abrirFechar" data-mes="${mm.id}">${mm.aberto ? 'Fechar preenchimento' : 'Abrir preenchimento'}</button>
        </div>
        ${S.config.departamentos.map((d) => `<p class="datas-linha"><b>${esc(d.nome)}:</b> ${(mm.datas?.[d.id] || []).map((k) => esc(fmtEvento(k, d.id))).join(' · ') || 'sem datas'}</p>`).join('')}
        <button class="btn sec peq" data-a="editarDatas" data-mes="${mm.id}">${editar ? 'Concluir datas' : 'Editar datas'}</button>
        ${editar ? S.config.departamentos.map((d) => `<h4>${esc(d.nome)}</h4>` + calendario(mm.id, (dt) => ({
          cls: (mm.datas?.[d.id] || []).some((k) => dataDoEvento(k) === dt) ? 'evento' : 'vazio-sel',
          a: `data-a="toggleDataMes" data-mes="${mm.id}" data-dep="${d.id}" data-d="${dt}"`,
        }))).join('') + '<p class="dica">Tocar num dia vazio inclui os cultos fixos daquele dia da semana (ou um culto extra). Tocar num dia verde tira os cultos dele.</p>' : ''}
        <h4>Respostas</h4>
        ${resp.map((r) => `<p><b>${esc(r.d.nome)}:</b> ${r.total - r.pend.length} de ${r.total} responderam
          ${r.pend.length ? `<br><small class="pend">Faltam: ${r.pend.map((m) => esc(m.nome)).join(', ')}</small>` : ''}</p>`).join('')}
        <div class="botoes">
          <button class="btn sec" data-a="copiarConvite" data-mes="${mm.id}">Copiar convite p/ WhatsApp</button>
          <button class="btn perigo peq" data-a="excluirMes" data-mes="${mm.id}">Excluir mês</button>
        </div>
      </section>`;
    }).join('') || '<p class="vazio">Nenhum mês criado.</p>'}`;
}

// ---- montar escala
function admGerar() {
  if (!S.meses.length) return '<h2>Montar escala</h2><p class="vazio">Crie um mês primeiro (aba Meses).</p>';
  if (!UI.gMes || !mes(UI.gMes)) UI.gMes = S.meses[0].id;
  if (!UI.gDep || !dep(UI.gDep)) UI.gDep = S.config.departamentos[0].id;
  const mm = mes(UI.gMes), d = dep(UI.gDep);
  const id = `${mm.id}_${d.id}`;
  const salva = S.escalas.find((e) => e.id === id);
  if (!UI.gEscala || UI.gEscala.id !== id) {
    UI.gEscala = salva ? structuredClone(salva) : null;
    UI.gAlterado = false;
  }
  const datas = mm.datas?.[d.id] || [];
  const membrosDep = S.membros.filter((m) => m.ativo !== false && (m.deps || []).includes(d.id));
  const resp = membrosDep.filter((m) => indispDe(mm.id, m.id)).length;
  const topo = `
    <h2>Montar escala</h2>
    <div class="filtros">
      <select data-c="gMes">${S.meses.map((x) => `<option value="${x.id}" ${x.id === mm.id ? 'selected' : ''}>${nomeMes(x.id)}</option>`).join('')}</select>
      <select data-c="gDep">${S.config.departamentos.map((x) => `<option value="${x.id}" ${x.id === d.id ? 'selected' : ''}>${esc(x.nome)}</option>`).join('')}</select>
    </div>
    <p class="dica">${datas.length} cultos · ${membrosDep.length} músicos · ${resp} responderam a indisponibilidade
      ${mesAberto(mm) ? ' · <b>o mês ainda está aberto para respostas</b>' : ''}</p>
    <button class="btn largo" data-a="gerar">${UI.gEscala ? '🔄 Gerar nova sugestão' : '✨ Gerar sugestão automática'}</button>`;
  if (!datas.length) return topo + '<p class="vazio">Este mês não tem datas para este departamento.</p>';
  if (!UI.gEscala) return topo;

  const e = UI.gEscala;
  const fora = (m, dt) => (indispDe(mm.id, m.id)?.datas || []).includes(dataDoEvento(dt));
  const cont = {};
  for (const dt of Object.keys(e.dias)) for (const v of Object.values(e.dias[dt])) if (v) cont[v] = (cont[v] || 0) + 1;
  const slots = expandirVagas(vagasLista(d));
  const media = mediasPorFuncao(slots, membrosDep);
  const status = e.publicada ? (UI.gAlterado ? 'Publicada · alterações não salvas' : 'Publicada') : (UI.gAlterado ? 'Rascunho · não salvo' : 'Rascunho salvo');

  const cartoes = Object.keys(e.dias).sort().map((dt) => {
    const linhas = Object.entries(e.dias[dt]);
    let desvio = 0, n = 0;
    const html = linhas.map(([k, idM]) => {
      const fn = funcaoDaChave(k);
      const cands = membrosDep.filter((m) => m.funcoes?.[fn]);
      const escolhido = membro(idM);
      if (escolhido?.funcoes?.[fn]) { desvio += +escolhido.funcoes[fn] - (media[fn] ?? 2); n++; }
      const dup = idM && linhas.filter(([, x]) => x === idM).length > 1;
      const alerta = escolhido && fora(escolhido, dt) ? 'indisponível' : dup ? 'duas funções' : '';
      return `<div class="slot-edit ${alerta ? 'alerta' : ''}">
        <span>${esc(k)}</span>
        <select data-c="slot" data-d="${dt}" data-k="${esc(k)}">
          <option value="">— vago —</option>
          ${cands.map((m) => `<option value="${m.id}" ${m.id === idM ? 'selected' : ''}>${fora(m, dt) ? '⚠ ' : ''}${esc(m.nome)} · ${estrelas(m.funcoes[fn])} · ${cont[m.id] || 0}x${fora(m, dt) ? ' (indisp.)' : ''}</option>`).join('')}
        </select>
        ${alerta ? `<small>⚠ ${alerta}</small>` : ''}
      </div>`;
    }).join('');
    const forca = n ? (desvio > 0.75 ? 'forte' : desvio < -0.75 ? 'fraca' : 'equilibrada') : '';
    return `<article class="card dia-escala ${dataDoEvento(dt) < hoje() ? 'passado' : ''}"><div class="linha"><h3>${esc(fmtEvento(dt, d.id))}${dataDoEvento(dt) < hoje() ? ' <small>(já passou)</small>' : ''}</h3>${forca ? `<span class="badge ${forca}">equipe ${forca}</span>` : ''}</div>${html}</article>`;
  }).join('');

  const resumo = membrosDep.map((m) => ({ m, c: cont[m.id] || 0, f: (indispDe(mm.id, m.id)?.datas || []).filter((x) => datas.some((k) => dataDoEvento(k) === x)).length }))
    .sort((a, b) => b.c - a.c || porNome(a.m, b.m));
  return topo + `
    <div class="linha status"><span class="badge ${e.publicada ? 'verde' : ''}">${status}</span></div>
    <div class="grade-escala">${cartoes}</div>
    <section class="card"><h3>Resumo do mês</h3>
      <table class="resumo"><tr><th>Músico</th><th>Escalas</th><th>Indisp.</th></tr>
      ${resumo.map((r) => `<tr><td>${esc(r.m.nome)}${indispDe(mm.id, r.m.id) ? '' : ' <small class="pend">(não respondeu)</small>'}</td><td>${r.c}</td><td>${r.f}</td></tr>`).join('')}</table>
    </section>
    <div class="botoes fixo">
      <button class="btn sec" data-a="salvarEscala">Salvar rascunho</button>
      ${e.publicada
        ? `<button class="btn" data-a="publicar">Salvar e manter publicada</button><button class="btn perigo peq" data-a="despublicar">Despublicar</button>`
        : `<button class="btn" data-a="publicar">Publicar para todos</button>`}
    </div>`;
}

// ---- ajustes
function admAjustes() {
  const c = S.config;
  return `
    <h2>Ajustes</h2>
    <form class="card form" data-f="ajustes">
      <h3>Departamentos</h3>
      ${c.departamentos.map((d, i) => `
        <fieldset><legend>${esc(d.nome)}</legend>
          <label>Nome<input name="nome_${i}" value="${esc(d.nome)}"></label>
          <p><b>Cultos fixos</b> <small>(entram automaticamente em todo mês criado)</small></p>
          ${(d.cultos || []).map((c, j) => `
            <div class="culto-linha">
              <input name="c_${i}_${j}_nome" value="${esc(c.nome)}" placeholder="Nome do culto">
              <select name="c_${i}_${j}_dia">${SEMANA_LONGA.map((s, k) => `<option value="${k}" ${+c.dia === k ? 'selected' : ''}>${s}</option>`).join('')}</select>
              <input name="c_${i}_${j}_hora" type="time" value="${esc(c.hora)}">
              <select name="c_${i}_${j}_freq">${FREQS.map(([v, n]) => `<option value="${v}" ${(c.freq || 'semanal') === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
              <input type="hidden" name="c_${i}_${j}_id" value="${esc(c.id)}">
              <button class="btn perigo peq" name="acao" value="delCulto_${i}_${j}" title="Remover culto">✕</button>
            </div>`).join('') || '<p class="vazio">Nenhum culto fixo.</p>'}
          <button class="btn sec peq" name="acao" value="addCulto_${i}">+ Adicionar culto fixo</button>
          <p>Vagas por data (0 = não usa)</p>
          <div class="vagas">${c.funcoes.map((f) => `<label>${esc(f.nome)}<input type="number" min="0" max="9" name="vaga_${i}::${esc(f.nome)}" value="${+(d.vagas?.[f.nome] || 0)}"></label>`).join('')}</div>
        </fieldset>`).join('')}
      <h3>Funções</h3>
      <div class="funcs-edit">${c.funcoes.map((f, k) => `<div class="linha"><span class="func ${f.tipo}">${esc(f.nome)} <small>${f.tipo}</small></span>
        <button type="button" class="btn perigo peq" data-a="tirarFuncao" data-k="${k}">remover</button></div>`).join('')}</div>
      <div class="duas">
        <label>Nova função<input name="novaFuncao" placeholder="ex.: Sax, Back vocal"></label>
        <label>Tipo<select name="novoTipo"><option value="voz">voz</option><option value="instrumento">instrumento</option></select></label>
      </div>
      <button class="btn largo">Salvar ajustes</button>
    </form>
    <section class="card">
      <h3>Administradores</h3>
      <p class="dica">Quem pode cadastrar músicos, abrir meses e publicar escalas.</p>
      ${S.admins.map((u) => `<div class="linha"><span>👤 ${esc(u)}${u === db.usuarioLogado() ? ' <small>(você)</small>' : ''}</span>
        ${u === db.usuarioLogado() ? '' : `<button class="btn perigo peq" data-a="removerAdmin" data-u="${esc(u)}">remover</button>`}</div>`).join('')}
      <form class="form" data-f="novoAdmin">
        <div class="duas">
          <label>Novo usuário<input name="usuario" required autocapitalize="none" autocomplete="off"></label>
          <label>Senha<input name="senha" type="password" required minlength="4" autocomplete="new-password"></label>
        </div>
        <button class="btn sec">Adicionar administrador</button>
      </form>
    </section>
    <section class="card">
      <h3>Backup</h3>
      <div class="botoes">
        <button class="btn sec" data-a="exportar">Baixar backup (JSON)</button>
        ${db.modoDemo ? `<button class="btn sec" data-a="exemplo">Carregar dados de exemplo</button>
        <button class="btn perigo" data-a="zerar">Apagar tudo</button>` : ''}
      </div>
    </section>`;
}

// ---------------------------------------------------------------- ações
const acoes = {
  async souEu(el) { UI.eu = el.dataset.id; UI.pinOk = false; UI.rascunho = {}; render(); },
  trocarPessoa() { UI.eu = null; UI.pinOk = false; UI.rascunho = {}; render(); },
  toggleDia(el) {
    const s = UI.rascunho[el.dataset.mes];
    s.has(el.dataset.d) ? s.delete(el.dataset.d) : s.add(el.dataset.d);
    render();
  },
  async salvarIndisp(el) {
    const mesId = el.dataset.mes;
    const mm = mes(mesId);
    await carregar();
    if (!mesAberto(mes(mesId) || {})) { toast('Este mês já foi fechado pelo administrador.', true); return render(); }
    const doc = { mes: mesId, membroId: UI.eu, datas: [...UI.rascunho[mesId]].sort(), obs: UI.obs[mesId] || '', atualizado: Date.now() };
    await db.salvar('indisp', `${mesId}_${UI.eu}`, doc);
    await carregar();
    toast(`Indisponibilidade de ${nomeMes(mm.id)} enviada. Obrigado!`);
    render();
  },
  escDep(el) { UI.escDep = el.dataset.dep; render(); },
  verPassados() { UI.verPassados = !UI.verPassados; render(); },
  aba(el) { UI.aba = el.dataset.aba; UI.editando = null; render(); },
  async sair() { await db.sairAdmin(); render(); },
  async removerAdmin(el) {
    if (!confirm(`Remover ${el.dataset.u} dos administradores?`)) return;
    await db.removerAdmin(el.dataset.u); await carregar(); render();
  },
  novoMusico() { UI.editando = 'novo'; render(); },
  editarMusico(el) { UI.editando = el.dataset.id; render(); window.scrollTo(0, 0); },
  cancelarMusico() { UI.editando = null; render(); },
  async excluirMusico(el) {
    if (!confirm('Excluir este músico? Ele sai das escalas futuras geradas.')) return;
    await db.apagar('membros', el.dataset.id);
    UI.editando = null; await carregar(); render();
  },
  async abrirFechar(el) {
    const mm = mes(el.dataset.mes);
    mm.aberto = !mm.aberto;
    await db.salvar('meses', mm.id, mm);
    toast(mm.aberto ? 'Mês aberto para os músicos marcarem.' : 'Preenchimento fechado.');
    render();
  },
  editarDatas(el) { UI.datasAbertas = UI.datasAbertas === el.dataset.mes ? null : el.dataset.mes; render(); },
  async toggleDataMes(el) {
    const mm = mes(el.dataset.mes);
    mm.datas = mm.datas || {};
    const dt = el.dataset.d;
    const lista = mm.datas[el.dataset.dep] || [];
    if (lista.some((k) => dataDoEvento(k) === dt)) {
      mm.datas[el.dataset.dep] = lista.filter((k) => dataDoEvento(k) !== dt);
    } else {
      const cultos = (dep(el.dataset.dep).cultos || []).filter((c) => +c.dia === dow(dt));
      const novos = cultos.length ? cultos.map((c) => chaveEvento(dt, c)) : [chaveEvento(dt, null)];
      mm.datas[el.dataset.dep] = [...lista, ...novos].sort();
    }
    await db.salvar('meses', mm.id, mm);
    render();
  },
  async copiarConvite(el) {
    const mm = mes(el.dataset.mes);
    const t = `Olá, pessoal da música! 🎶\nJá está aberta a marcação de indisponibilidade de *${nomeMes(mm.id)}*.` +
      `${mm.prazo ? `\nPrazo: até *${fmtPrazo(mm.prazo)}*.` : ''}\nEntre no link, escolha seu nome e toque nos dias em que NÃO pode:\n${linkBase()}#/disp`;
    try { await navigator.clipboard.writeText(t); toast('Convite copiado. É só colar no grupo.'); }
    catch { prompt('Copie o texto:', t); }
  },
  async excluirMes(el) {
    if (!confirm('Excluir o mês, as indisponibilidades e as escalas dele?')) return;
    const id = el.dataset.mes;
    await Promise.all([
      db.apagar('meses', id),
      ...S.indisp.filter((i) => i.mes === id).map((i) => db.apagar('indisp', i.id)),
      ...S.escalas.filter((e) => e.mes === id).map((e) => db.apagar('escalas', e.id)),
    ]);
    await carregar(); render();
  },
  gerar() {
    if (UI.gEscala && UI.gAlterado && !confirm('Substituir a escala atual por uma nova sugestão?')) return;
    const mm = mes(UI.gMes), d = dep(UI.gDep);
    const membrosDep = S.membros.filter((m) => m.ativo !== false && (m.deps || []).includes(d.id));
    const indisp = {};
    for (const m of membrosDep) indisp[m.id] = indispDe(mm.id, m.id)?.datas || [];
    const r = gerarEscala({ datas: mm.datas[d.id] || [], vagas: vagasLista(d), membros: membrosDep, indisp });
    const ordem = expandirVagas(vagasLista(d)).map((s) => s.chave);
    const dias = {};
    for (const dt of Object.keys(r.dias)) { dias[dt] = {}; for (const k of ordem) dias[dt][k] = r.dias[dt][k] ?? null; }
    UI.gEscala = { id: `${mm.id}_${d.id}`, mes: mm.id, dep: d.id, dias, publicada: UI.gEscala?.publicada || false };
    UI.gAlterado = true;
    toast(r.vagos ? `Sugestão gerada. ${r.vagos} vaga(s) sem ninguém disponível.` : 'Sugestão gerada. Revise e ajuste se quiser.');
    render();
  },
  async salvarEscala() { await gravarEscala(UI.gEscala.publicada); toast('Escala salva.'); },
  async publicar() { await gravarEscala(true); toast('Escala publicada! Todos já podem ver.'); },
  async despublicar() { await gravarEscala(false); toast('Escala retirada do ar.'); },
  tirarFuncao(el) {
    const f = S.config.funcoes[+el.dataset.k];
    if (!confirm(`Remover a função ${f.nome}? (Os níveis dos músicos nela serão ignorados.)`)) return;
    S.config.funcoes.splice(+el.dataset.k, 1);
    db.salvar('config', 'main', S.config).then(render);
  },
  exportar() {
    const blob = new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `escala-backup-${hoje()}.json`;
    a.click();
  },
  async exemplo() {
    if (!confirm('Carregar músicos e um mês de exemplo? (só no modo demonstração)')) return;
    const ex = dadosExemplo(S.config, hoje());
    await db.salvar('config', 'main', S.config);
    for (const m of ex.membros) await db.salvar('membros', m.id, m);
    await db.salvar('meses', ex.mes.id, ex.mes);
    for (const i of ex.indisp) await db.salvar('indisp', i.id, i);
    await carregar(); toast('Dados de exemplo carregados.'); render();
  },
  zerar() {
    if (!confirm('Apagar todos os dados deste aparelho?')) return;
    localStorage.removeItem('escala-musica-demo');
    location.reload();
  },
};

async function gravarEscala(publicada) {
  UI.gEscala.publicada = publicada;
  UI.gEscala.atualizado = Date.now();
  await db.salvar('escalas', UI.gEscala.id, UI.gEscala);
  UI.gAlterado = false;
  await carregar();
  render();
}

// ---------------------------------------------------------------- formulários
const forms = {
  async pin(f) {
    const eu = membro(UI.eu);
    if ((await sha(`${eu.id}:${f.pin.value.trim()}`)) === eu.pinHash) { UI.pinOk = true; render(); }
    else toast('PIN incorreto.', true);
  },
  async login(f) {
    try { await db.entrarAdmin(f.usuario.value, f.senha.value); await carregar(); render(); }
    catch (e) { toast(e.message, true); }
  },
  async primeiroAdmin(f) {
    if (f.senha.value !== f.senha2.value) return toast('As senhas não conferem.', true);
    try { await db.criarPrimeiroAdmin(f.usuario.value, f.senha.value); await carregar(); toast('Administrador criado. Guarde seu usuário e senha!'); render(); }
    catch (e) { toast(e.message, true); }
  },
  async novoAdmin(f) {
    try { await db.criarOutroAdmin(f.usuario.value, f.senha.value); await carregar(); toast('Administrador adicionado.'); render(); }
    catch (e) { toast(e.message, true); }
  },
  async musico(f) {
    const id = f.dataset.id || uid();
    const antigo = membro(id);
    const funcoes = {};
    for (const [k, v] of new FormData(f)) if (k.startsWith('f::') && +v > 0) funcoes[k.slice(3)] = +v;
    const deps = [...f.querySelectorAll('input[name=dep]:checked')].map((x) => x.value);
    if (!deps.length) return toast('Marque pelo menos um departamento.', true);
    if (!Object.keys(funcoes).length) return toast('Marque pelo menos uma voz ou instrumento.', true);
    const pin = f.pin.value.trim();
    let pinHash = antigo?.pinHash || '';
    if (pin) pinHash = await sha(`${id}:${pin}`);
    if (f.tirarPin?.checked) pinHash = '';
    const m = { nome: f.nome.value.trim(), deps, funcoes, pinHash, maxMes: f.maxMes.value === '' ? '' : +f.maxMes.value, ativo: f.ativo.checked };
    await db.salvar('membros', id, m);
    UI.editando = null;
    await carregar();
    toast('Músico salvo.');
    render();
  },
  async novoMes(f) {
    const id = f.mes.value;
    if (mes(id)) return toast('Esse mês já existe.', true);
    const datas = {};
    for (const d of S.config.departamentos) datas[d.id] = eventosDoMes(id, d.cultos);
    await db.salvar('meses', id, { aberto: false, prazo: '', datas });
    await carregar();
    toast(`${nomeMes(id)} criado. Confira as datas e toque em “Abrir preenchimento”.`);
    render();
  },
  async ajustes(f, ev) {
    const fd = new FormData(f);
    const acao = ev?.submitter?.value || '';
    S.config.departamentos.forEach((d, i) => {
      const novo = fd.get(`nome_${i}`) || d.nome;
      if (novo !== d.nome) { d.nome = novo; delete d.curto; }
      d.cultos = (d.cultos || []).map((c, j) => ({
        id: fd.get(`c_${i}_${j}_id`) || c.id,
        nome: (fd.get(`c_${i}_${j}_nome`) || '').trim() || 'Culto',
        dia: +fd.get(`c_${i}_${j}_dia`),
        hora: fd.get(`c_${i}_${j}_hora`) || '',
        freq: fd.get(`c_${i}_${j}_freq`) || 'semanal',
      }));
      if (acao === `addCulto_${i}`) d.cultos.push({ id: 'c' + uid(), nome: 'Novo culto', dia: 0, hora: '', freq: 'semanal' });
      const del = acao.match(/^delCulto_(\d+)_(\d+)$/);
      if (del && +del[1] === i) d.cultos.splice(+del[2], 1);
      d.vagas = {};
      for (const fn of S.config.funcoes) {
        const v = +fd.get(`vaga_${i}::${fn.nome}`) || 0;
        if (v > 0) d.vagas[fn.nome] = v;
      }
    });
    const nova = (fd.get('novaFuncao') || '').trim();
    if (nova && !S.config.funcoes.some((x) => x.nome.toLowerCase() === nova.toLowerCase())) {
      S.config.funcoes.push({ nome: nova, tipo: fd.get('novoTipo') });
    }
    await db.salvar('config', 'main', S.config);
    toast(acao.startsWith('addCulto') ? 'Culto adicionado. Ajuste nome, dia e horário e salve.' : 'Ajustes salvos. Os próximos meses criados já usam estes cultos.');
    render();
  },
};

// ---------------------------------------------------------------- mudanças (selects/inputs)
const mudancas = {
  escMes(el) { UI.escMes = el.value; render(); },
  destaque(el) { UI.destaque = el.value; localStorage.setItem('escala-eu', el.value); render(); },
  filtroDep(el) { UI.filtroDep = el.value; render(); },
  async prazo(el) { const mm = mes(el.dataset.mes); mm.prazo = el.value; await db.salvar('meses', mm.id, mm); render(); },
  gMes(el) { if (UI.gAlterado && !confirm('Há alterações não salvas. Trocar mesmo assim?')) return render(); UI.gMes = el.value; UI.gEscala = null; render(); },
  gDep(el) { if (UI.gAlterado && !confirm('Há alterações não salvas. Trocar mesmo assim?')) return render(); UI.gDep = el.value; UI.gEscala = null; render(); },
  slot(el) { UI.gEscala.dias[el.dataset.d][el.dataset.k] = el.value || null; UI.gAlterado = true; render(); },
};

document.addEventListener('click', async (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || !acoes[el.dataset.a]) return;
  ev.preventDefault();
  try { await acoes[el.dataset.a](el, ev); }
  catch (e) { console.error(e); toast('Erro: ' + e.message, true); }
});
document.addEventListener('submit', async (ev) => {
  const f = ev.target.closest('form[data-f]');
  if (!f) return;
  ev.preventDefault();
  try { await forms[f.dataset.f](f, ev); }
  catch (e) { console.error(e); toast('Erro: ' + e.message, true); }
});
document.addEventListener('change', async (ev) => {
  const el = ev.target.closest('[data-c]');
  if (!el || !mudancas[el.dataset.c]) return;
  try { await mudancas[el.dataset.c](el); }
  catch (e) { console.error(e); toast('Erro: ' + e.message, true); }
});
document.addEventListener('input', (ev) => {
  if (ev.target.dataset.obs) UI.obs[ev.target.dataset.obs] = ev.target.value;
  const sel = ev.target.dataset.filtro;
  if (sel) {
    const q = ev.target.value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    document.querySelectorAll(sel).forEach((n) => {
      n.style.display = n.textContent.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').includes(q) ? '' : 'none';
    });
  }
});
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ---------------------------------------------------------------- início
(async () => {
  try {
    await db.iniciar();
    await carregar();
    render();
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="card erro">Não foi possível carregar os dados.<br><small>${esc(e.message)}</small></div>`;
  }
})();
