import { eventosDoMes } from './gerador.js';
// Dados fictícios para testar o app no modo demonstração.
export function dadosExemplo(config, hoje) {
  const nomes = [
    ['Ana Souza', ['igreja'], { 'Ministro(a)': 3, Soprano: 3 }],
    ['Bruno Lima', ['igreja'], { Teclado: 3 }],
    ['Carla Mendes', ['igreja', 'juventude'], { Contralto: 2, Soprano: 1 }],
    ['Daniel Rocha', ['igreja'], { Bateria: 2 }],
    ['Eduardo Alves', ['igreja'], { Contrabaixo: 3 }],
    ['Fernanda Dias', ['igreja'], { Soprano: 2 }],
    ['Gabriel Costa', ['igreja', 'juventude'], { 'Violão': 2, Tenor: 2 }],
    ['Helena Martins', ['igreja'], { Contralto: 3 }],
    ['Igor Pereira', ['igreja'], { Teclado: 1, 'Violão': 3 }],
    ['João Ribeiro', ['igreja'], { Tenor: 1, 'Ministro(a)': 2 }],
    ['Karina Lopes', ['igreja'], { Bateria: 3 }],
    ['Lucas Ferreira', ['igreja'], { Contrabaixo: 1 }],
    ['Marina Gomes', ['juventude'], { 'Ministro(a)': 2, Soprano: 2 }],
    ['Nicolas Araújo', ['juventude'], { Guitarra: 3 }],
    ['Olívia Barbosa', ['juventude'], { Contralto: 1 }],
    ['Paulo Cardoso', ['juventude'], { Bateria: 1, 'Violão': 1 }],
    ['Rafaela Nunes', ['juventude'], { Teclado: 2 }],
    ['Samuel Teixeira', ['juventude'], { Contrabaixo: 2, Guitarra: 1 }],
    ['Tiago Moreira', ['juventude'], { Bateria: 3 }],
    ['Vitória Castro', ['juventude'], { 'Ministro(a)': 1, Soprano: 3 }],
  ];
  const membros = nomes.map(([nome, deps, funcoes], i) => ({
    id: 'ex' + i, nome, deps, funcoes, pinHash: '', maxMes: '', ativo: true,
  }));
  const [y, m] = hoje.split('-').map(Number);
  const prox = new Date(y, m, 1);
  const id = prox.toLocaleDateString('sv-SE').slice(0, 7);
  const n = new Date(prox.getFullYear(), prox.getMonth() + 1, 0).getDate();
  const dias = Array.from({ length: n }, (_, i) => `${id}-${String(i + 1).padStart(2, '0')}`);
  const dow = (d) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)).getDay();
  const datas = {};
  for (const d of config.departamentos) datas[d.id] = eventosDoMes(id, d.cultos);
  const prazo = new Date(); prazo.setDate(prazo.getDate() + 10);
  const mes = { id, aberto: true, prazo: prazo.toLocaleDateString('sv-SE'), datas };
  const todas = [...new Set(Object.values(datas).flat().map((k) => k.slice(0, 10)))].sort();
  const indisp = membros.slice(0, 14).map((mb, i) => ({
    id: `${id}_${mb.id}`, mes: id, membroId: mb.id,
    datas: todas.filter((_, k) => (k + i) % 4 === 0), obs: '', atualizado: Date.now(),
  }));
  return { membros, mes, indisp };
}
