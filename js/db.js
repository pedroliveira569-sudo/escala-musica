// Camada de dados: Firebase Firestore quando configurado, senão localStorage (demo).
import { FIREBASE_CONFIG, ADMIN_EMAILS } from './config.js';

export const modoDemo = !FIREBASE_CONFIG || !FIREBASE_CONFIG.apiKey;
let impl = null;

export async function iniciar() {
  impl = modoDemo ? demo() : await firebase();
}

export const listar = (col) => impl.listar(col);
export const obter = (col, id) => impl.obter(col, id);
export const salvar = (col, id, dados) => impl.salvar(col, id, limpar(dados));
export const apagar = (col, id) => impl.apagar(col, id);
export const entrarAdmin = (email, senha) => impl.entrarAdmin(email, senha);
export const sairAdmin = () => impl.sairAdmin();
export const adminLogado = () => impl.adminLogado();

function limpar(dados) {
  const { id, ...resto } = dados;
  return JSON.parse(JSON.stringify(resto));
}

function demo() {
  const KEY = 'escala-musica-demo';
  const ler = () => JSON.parse(localStorage.getItem(KEY) || '{}');
  const gravar = (d) => localStorage.setItem(KEY, JSON.stringify(d));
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
    async entrarAdmin() { sessionStorage.setItem('escala-adm', '1'); },
    async sairAdmin() { sessionStorage.removeItem('escala-adm'); },
    adminLogado() { return sessionStorage.getItem('escala-adm') === '1'; },
  };
}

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
  await new Promise((ok) => { const u = au.onAuthStateChanged(auth, () => { u(); ok(); }); });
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
    async entrarAdmin(email, senha) {
      await au.signInWithEmailAndPassword(auth, email, senha);
      if (!ADMIN_EMAILS.map((e) => e.toLowerCase()).includes(email.toLowerCase())) {
        await au.signOut(auth);
        throw new Error('Este e-mail não está na lista de administradores (js/config.js).');
      }
    },
    sairAdmin: () => au.signOut(auth),
    adminLogado() {
      const u = auth.currentUser;
      return !!u && ADMIN_EMAILS.map((e) => e.toLowerCase()).includes((u.email || '').toLowerCase());
    },
  };
}
