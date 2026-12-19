// Camada de dados: Firebase Firestore quando configurado, senão localStorage (demo).
//
// Login do administrador: USUÁRIO + SENHA (sem e-mail).
// Por baixo, o Firebase exige um e-mail; o app cria um e-mail interno a partir do
// usuário (ex.: "pedro" -> pedro@escala-musica.app). Ninguém precisa saber disso.
// O primeiro usuário criado vira o dono; depois só um administrador cria outros.
import { FIREBASE_CONFIG } from './config.js';

export const modoDemo = !FIREBASE_CONFIG || !FIREBASE_CONFIG.apiKey;
let impl = null;

export async function iniciar() {
  impl = modoDemo ? demo() : await firebase();
}

export const listar = (col) => impl.listar(col);
export const obter = (col, id) => impl.obter(col, id);
export const salvar = (col, id, dados) => impl.salvar(col, id, limpar(dados));
export const apagar = (col, id) => impl.apagar(col, id);
export const existeAdmin = () => impl.existeAdmin();
export const criarPrimeiroAdmin = (u, s) => impl.criarPrimeiroAdmin(normalizar(u), s);
export const criarOutroAdmin = (u, s) => impl.criarOutroAdmin(normalizar(u), s);
export const listarAdmins = () => impl.listarAdmins();
export const removerAdmin = (usuario) => impl.removerAdmin(usuario);
export const entrarAdmin = (u, s) => impl.entrarAdmin(normalizar(u), s);
export const sairAdmin = () => impl.sairAdmin();
export const adminLogado = () => impl.adminLogado();
export const usuarioLogado = () => impl.usuarioLogado();

export function normalizar(u) {
  return String(u || '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '');
}
const emailInterno = (u) => `${u}@escala-musica.app`;
// O Firebase exige senha de 6+ caracteres; o app aceita 4 e completa por dentro.
const senhaInterna = (s) => `vv#${s}`;

function limpar(dados) {
  const { id, ...resto } = dados;
  return JSON.parse(JSON.stringify(resto));
}

async function sha(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function validar(u, s) {
  if (!u || u.length < 3) throw new Error('O usuário precisa ter pelo menos 3 letras.');
  if (!s || s.length < 4) throw new Error('A senha precisa ter pelo menos 4 caracteres.');
}

// ------------------------------------------------------------------ modo demonstração
function demo() {
  const KEY = 'escala-musica-demo';
  const ler = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const gravar = (d) => localStorage.setItem(KEY, JSON.stringify(d));
  const admins = () => ler().__admins || {};
  const setAdmins = (a) => { const d = ler(); d.__admins = a; gravar(d); };
  return {
    async listar(col) {
      const d = ler()[col] || {};
      return Object.entries(d).map(([id, v]) => ({ ...v, id }));
    },
    async obter(col, id) {
      const v = (ler()[col] || {})[id];
      return v ? { ...v, id } : null;
    },
    async salvar(col, id, dados) {
      const d = ler();
      d[col] = d[col] || {};
      d[col][id] = dados;
      gravar(d);
    },
    async apagar(col, id) {
      const d = ler();
      if (d[col]) delete d[col][id];
      gravar(d);
    },
    async existeAdmin() { return Object.keys(admins()).length > 0; },
    async criarPrimeiroAdmin(u, s) {
      validar(u, s);
      if (Object.keys(admins()).length) throw new Error('Já existe administrador.');
      setAdmins({ [u]: await sha(u + ':' + s) });
      sessionStorage.setItem('escala-adm', u);
    },
    async criarOutroAdmin(u, s) {
      validar(u, s);
      const a = admins();
      if (a[u]) throw new Error('Esse usuário já existe.');
      a[u] = await sha(u + ':' + s);
      setAdmins(a);
    },
    async listarAdmins() { return Object.keys(admins()); },
    async removerAdmin(u) { const a = admins(); delete a[u]; setAdmins(a); },
    async entrarAdmin(u, s) {
      if (admins()[u] !== (await sha(u + ':' + s))) throw new Error('Usuário ou senha incorretos.');
      sessionStorage.setItem('escala-adm', u);
    },
    async sairAdmin() { sessionStorage.removeItem('escala-adm'); },
    adminLogado() { const u = sessionStorage.getItem('escala-adm'); return !!u && !!admins()[u]; },
    usuarioLogado() { return sessionStorage.getItem('escala-adm') || ''; },
  };
}

// ------------------------------------------------------------------ Firebase
async function firebase() {
  const V = '10.12.2';
  const base = `https://www.gstatic.com/firebasejs/${V}`;
  const [fa, fs, au] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-firestore.js`),
    import(`${base}/firebase-auth.js`),
  ]);
  const app = fa.initializeApp(FIREBASE_CONFIG);
  const db = fs.getFirestore(app);
  const auth = au.getAuth(app);
  const refAdmins = fs.doc(db, 'sistema', 'admins');
  let admins = null; // { uids: [], usuarios: { uid: usuario } }

  const lerAdmins = async () => {
    const s = await fs.getDoc(refAdmins);
    admins = s.exists() ? s.data() : null;
    return admins;
  };
  await new Promise((ok) => { const u = au.onAuthStateChanged(auth, () => { u(); ok(); }); });
  await lerAdmins();

  const traduzir = (e) => {
    const c = e?.code || '';
    if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return new Error('Usuário ou senha incorretos.');
    if (c.includes('email-already-in-use')) return new Error('Esse usuário já existe.');
    if (c.includes('weak-password')) return new Error('A senha precisa ter pelo menos 4 caracteres.');
    if (c.includes('too-many-requests')) return new Error('Muitas tentativas. Espere alguns minutos.');
    if (c.includes('permission-denied')) return new Error('Sem permissão para isso.');
    return e;
  };

  return {
    async listar(col) {
      const snap = await fs.getDocs(fs.collection(db, col));
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    },
    async obter(col, id) {
      const s = await fs.getDoc(fs.doc(db, col, id));
      return s.exists() ? { ...s.data(), id: s.id } : null;
    },
    salvar: (col, id, dados) => fs.setDoc(fs.doc(db, col, id), dados),
    apagar: (col, id) => fs.deleteDoc(fs.doc(db, col, id)),

    async existeAdmin() { return !!(await lerAdmins()); },
    async criarPrimeiroAdmin(u, s) {
      validar(u, s);
      if (await lerAdmins()) throw new Error('Já existe administrador. Use Entrar.');
      try {
        const cred = await au.createUserWithEmailAndPassword(auth, emailInterno(u), senhaInterna(s));
        await fs.setDoc(refAdmins, { uids: [cred.user.uid], usuarios: { [cred.user.uid]: u } });
        await lerAdmins();
      } catch (e) { throw traduzir(e); }
    },
    async criarOutroAdmin(u, s) {
      validar(u, s);
      // Usa uma segunda instância para não deslogar quem está criando.
      const app2 = fa.initializeApp(FIREBASE_CONFIG, 'secundario-' + Date.now());
      const auth2 = au.getAuth(app2);
      try {
        const cred = await au.createUserWithEmailAndPassword(auth2, emailInterno(u), senhaInterna(s));
        await au.signOut(auth2);
        await lerAdmins();
        const novo = { uids: [...admins.uids, cred.user.uid], usuarios: { ...admins.usuarios, [cred.user.uid]: u } };
        await fs.setDoc(refAdmins, novo);
        await lerAdmins();
      } catch (e) { throw traduzir(e); }
      finally { fa.deleteApp(app2).catch(() => {}); }
    },
    async listarAdmins() { await lerAdmins(); return Object.values(admins?.usuarios || {}); },
    async removerAdmin(usuario) {
      await lerAdmins();
      const uid = Object.keys(admins.usuarios).find((k) => admins.usuarios[k] === usuario);
      if (!uid) return;
      if (uid === auth.currentUser?.uid) throw new Error('Você não pode remover a si mesmo.');
      const usuarios = { ...admins.usuarios }; delete usuarios[uid];
      await fs.setDoc(refAdmins, { uids: admins.uids.filter((x) => x !== uid), usuarios });
      await lerAdmins();
    },
    async entrarAdmin(u, s) {
      try { await au.signInWithEmailAndPassword(auth, emailInterno(u), senhaInterna(s)); }
      catch (e) { throw traduzir(e); }
      await lerAdmins();
      if (!admins?.uids?.includes(auth.currentUser.uid)) {
        await au.signOut(auth);
        throw new Error('Este usuário não é administrador.');
      }
    },
    sairAdmin: () => au.signOut(auth),
    adminLogado() { const u = auth.currentUser; return !!u && !!admins?.uids?.includes(u.uid); },
    usuarioLogado() { const u = auth.currentUser; return (u && admins?.usuarios?.[u.uid]) || ''; },
  };
}
