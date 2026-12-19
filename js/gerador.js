// Gerador automático de escala equilibrada.
//
// Regras (em ordem de importância):
//  1. Ninguém é escalado num dia que marcou como indisponível.
//  2. Ninguém ocupa duas funções no mesmo dia.
//  3. Preenche primeiro as vagas mais difíceis (com menos gente disponível).
//  4. Reveza: quem tocou/cantou menos no mês tem preferência.
//  5. Evita a mesma pessoa em datas seguidas.
//  6. Equilibra o nível técnico: cada data fica com força parecida,
//     sem juntar todos os nível 3 num dia e todos os nível 1 em outro.
// Roda centenas de tentativas e fica com a de menor "custo".

export function expandirVagas(vagas) {
  // vagas: [{ funcao, qtd }]
  const r = [];
  for (const v of vagas) {
    for (let i = 0; i < v.qtd; i++) {
      r.push({ chave: v.qtd > 1 ? `${v.funcao} ${i + 1}` : v.funcao, funcao: v.funcao });
    }
  }
  return r;
}

export function mediasPorFuncao(slots, membros) {
  const media = {};
  for (const s of slots) {
    const nv = membros.filter((m) => m.funcoes?.[s.funcao]).map((m) => +m.funcoes[s.funcao]);
    media[s.funcao] = nv.length ? nv.reduce((a, b) => a + b, 0) / nv.length : 2;
  }
  return media;
}

export function gerarEscala({ datas, vagas, membros, indisp, tentativas = 400 }) {
  const slots = expandirVagas(vagas);
  const fora = {};
  for (const m of membros) fora[m.id] = new Set(indisp[m.id] || []);
  const media = mediasPorFuncao(slots, membros);
  const elegiveis = membros.filter((m) => slots.some((s) => m.funcoes?.[s.funcao]));
  const limite = (m) => (m.maxMes === '' || m.maxMes == null ? Infinity : +m.maxMes);

  let melhor = null;
  for (let t = 0; t < tentativas; t++) {
    const r = tentativa();
    if (!melhor || r.custo < melhor.custo) melhor = r;
  }
  return melhor;

  function tentativa() {
    const cont = {}, ultima = {};
    for (const m of membros) { cont[m.id] = 0; ultima[m.id] = -99; }
    const dias = {};
    const desvios = [];
    let vagos = 0, seguidas = 0;

    datas.forEach((d, di) => {
      dias[d] = {};
      const usados = new Set();
      let desvio = 0;
      const candidatos = (s) => membros.filter((m) =>
        m.funcoes?.[s.funcao] && !fora[m.id].has(d.slice(0, 10)) && !usados.has(m.id) && cont[m.id] < limite(m));

      const ordem = slots
        .map((s) => ({ s, n: candidatos(s).length, r: Math.random() }))
        .sort((a, b) => a.n - b.n || a.r - b.r)
        .map((x) => x.s);

      for (const s of ordem) {
        const c = candidatos(s);
        if (!c.length) { dias[d][s.chave] = null; vagos++; continue; }
        let escolhido = null, menor = Infinity;
        for (const m of c) {
          const nv = +m.funcoes[s.funcao];
          const pontos =
            cont[m.id] * 10 +
            (ultima[m.id] === di - 1 ? 6 : 0) +
            Math.pow(desvio + nv - media[s.funcao], 2) * 3 +
            Math.random() * 3;
          if (pontos < menor) { menor = pontos; escolhido = m; }
        }
        dias[d][s.chave] = escolhido.id;
        usados.add(escolhido.id);
        if (ultima[escolhido.id] === di - 1) seguidas++;
        cont[escolhido.id]++;
        ultima[escolhido.id] = di;
        desvio += +escolhido.funcoes[s.funcao] - media[s.funcao];
      }
      desvios.push(desvio);
    });

    const cs = elegiveis.map((m) => cont[m.id]);
    const mc = cs.reduce((a, b) => a + b, 0) / (cs.length || 1);
    const varCont = cs.reduce((a, b) => a + (b - mc) ** 2, 0) / (cs.length || 1);
    const varNivel = desvios.reduce((a, b) => a + b * b, 0) / (desvios.length || 1);
    const custo = vagos * 100 + varCont * 8 + varNivel * 6 + seguidas * 3;
    return { dias, custo, vagos };
  }
}

// ------------------------------------------------------------------ cultos recorrentes
// culto: { id, nome, dia (0=dom..6=sáb), hora 'HH:MM', freq }
// freq: 'semanal' | '1' | '2' | '3' | '4' (Nª semana do mês) | 'ultima'
// Cada evento do mês vira uma chave "AAAA-MM-DD HH:MM~idDoCulto" (ordena por data e hora).
export const FREQS = [
  ['semanal', 'Toda semana'], ['1', '1ª do mês'], ['2', '2ª do mês'],
  ['3', '3ª do mês'], ['4', '4ª do mês'], ['ultima', 'Última do mês'],
];

export function chaveEvento(data, culto) {
  return `${data} ${culto?.hora || '--:--'}~${culto?.id || 'extra'}`;
}
export const dataDoEvento = (k) => k.slice(0, 10);
export const cultoDoEvento = (k) => (k.includes('~') ? k.split('~')[1] : null);

export function eventosDoMes(ym, cultos) {
  const [y, m] = ym.split('-').map(Number);
  const n = new Date(y, m, 0).getDate();
  const r = [];
  for (let d = 1; d <= n; d++) {
    const data = `${ym}-${String(d).padStart(2, '0')}`;
    const dw = new Date(y, m - 1, d).getDay();
    const nSemana = Math.ceil(d / 7);
    const ultima = d + 7 > n;
    for (const c of cultos || []) {
      if (+c.dia !== dw) continue;
      const f = c.freq || 'semanal';
      if (f === 'semanal' || f === String(nSemana) || (f === 'ultima' && ultima)) r.push(chaveEvento(data, c));
    }
  }
  return r.sort();
}
