// =====================================================================
// CONFIGURAÇÃO DO BANCO DE DADOS (Firebase)
// ---------------------------------------------------------------------
// Enquanto FIREBASE_CONFIG estiver vazio, o app roda em MODO DEMONSTRAÇÃO:
// os dados ficam só no navegador de quem está usando (bom para testar).
//
// Para colocar no ar de verdade, siga o LEIAME.md e cole aqui o bloco
// "firebaseConfig" que o Firebase mostra ao criar o app Web.
// =====================================================================

export const FIREBASE_CONFIG = {
  // apiKey: "...",
  // authDomain: "...",
  // projectId: "...",
  // storageBucket: "...",
  // messagingSenderId: "...",
  // appId: "..."
};

// E-mail(s) de quem pode entrar na área do administrador.
// Precisa ser o mesmo e-mail cadastrado no Firebase Authentication
// e o mesmo que está no arquivo firestore.rules.
export const ADMIN_EMAILS = [
  // "seu-email@exemplo.com"
];
