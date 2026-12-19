# Escala da Música 🎵

Site simples para montar a escala dos departamentos de música (Música Verbo da Vida - Arvoredo e Move Music).
Funciona no celular, pelo navegador, sem instalar nada e sem precisar de conta para os músicos.

## O que ele faz

- **Músicos**: você cadastra cada pessoa, os departamentos dela, as vozes (Ministro, Soprano, Contralto, Tenor, Barítono/Baixo) e os instrumentos (Teclado, Violão, Guitarra, Contrabaixo, Bateria), com **nível técnico de 1 a 3 em cada função**. Dá para criar novas funções em *Ajustes*.
- **Cultos fixos (recorrência)**: em *Ajustes*, cada departamento tem seus cultos fixos com nome, dia da semana, horário e frequência (toda semana, 1ª/2ª/3ª/4ª ou última semana do mês). Já vem com Arvoredo aos domingos 9h e 18h.
- **Meses**: você cria o mês (os cultos fixos entram sozinhos; dá para tirar um dia ou incluir um culto extra), ajusta as datas, define um prazo e **abre o preenchimento**. Copia o convite pronto e cola no grupo do WhatsApp.
- **Indisponibilidade**: o músico abre o link, escolhe o nome (e o PIN, se você definir), toca nos dias em que **não** pode e salva. Com o mês fechado ou o prazo vencido, não dá mais para alterar.
- **Montar escala**: um toque gera a sugestão automática, que:
  1. nunca escala quem marcou indisponível;
  2. não coloca a mesma pessoa em duas funções no mesmo dia;
  3. reveza (quem serviu menos tem preferência) e evita datas seguidas;
  4. **equilibra o nível técnico** entre as datas (mostra “equipe equilibrada / forte / fraca”);
  5. respeita o “máximo de escalas no mês” de cada músico, se você preencher.
  Depois você troca quem quiser nas listas (o sistema avisa ⚠ se a pessoa está indisponível) e **publica**.
- **Escala publicada**: todos veem no link, podem destacar o próprio nome e compartilhar no WhatsApp.

## Testar agora (modo demonstração)

Enquanto o Firebase não estiver configurado, o site funciona em **modo demonstração**: os dados ficam só no aparelho de quem está usando. Entre em *Admin → Ajustes → Carregar dados de exemplo* para ver tudo funcionando.

## Colocar no ar de verdade (uns 15 minutos, tudo grátis)

### 1. Banco de dados (Firebase, plano gratuito “Spark”)
1. Acesse <https://console.firebase.google.com> com sua conta Google e clique em **Criar projeto** (pode desativar o Google Analytics).
2. Menu **Build → Firestore Database → Criar banco de dados** → região `southamerica-east1 (São Paulo)` → modo **produção**.
3. Ainda no Firestore, aba **Regras**: apague tudo, cole o conteúdo do arquivo `firestore.rules` (como está, sem editar) e clique em **Publicar**.
4. Menu **Build → Authentication → Começar → E-mail/senha → Ativar**. (É só o mecanismo interno: ninguém vai usar e-mail. O login é por usuário e senha.)
5. Em **Authentication → Configurações → Domínios autorizados**, adicione `pedroliveira569-sudo.github.io`.
6. Na engrenagem ⚙️ **Configurações do projeto → Seus apps → Web (`</>`)**, registre o app e copie o bloco `firebaseConfig`.

### 2. Configurar o site
Cole os valores do `firebaseConfig` dentro de `FIREBASE_CONFIG` no arquivo `js/config.js`.

Depois abra o site, toque em **Admin** e faça o **primeiro acesso**: escolha seu usuário (ex.: `pedro`) e uma senha. Quem cria primeiro vira o administrador principal; os próximos administradores você adiciona em *Admin → Ajustes → Administradores*.

> A `apiKey` do Firebase não é segredo: ela só identifica o projeto. Quem protege os dados são as regras do passo 1.3.

### 3. Publicar no GitHub Pages
1. No repositório: **Settings → General → Danger Zone → Change visibility → Public** (o GitHub Pages grátis exige repositório público; não há senhas no código).
2. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch `main` / `(root)` → Save**.
3. Em 1 a 2 minutos o site fica em `https://pedroliveira569-sudo.github.io/escala-musica/`.

Mande esse link no grupo. Os músicos abrem no celular normalmente; quem quiser pode usar “Adicionar à tela inicial”.

## Sobre segurança
- Só quem é administrador (usuário e senha) consegue cadastrar músicos, abrir/fechar meses e publicar escalas (garantido pelas regras do Firestore, não só pela tela).
- Músicos só conseguem gravar indisponibilidade enquanto o mês está aberto.
- O PIN é uma proteção leve, para evitar que alguém marque no nome de outro por engano. Use, por exemplo, os 4 últimos dígitos do celular de cada um.

## Arquivos
| Arquivo | Para quê |
|---|---|
| `index.html`, `css/style.css` | página e visual |
| `js/app.js` | telas e regras de uso |
| `js/gerador.js` | algoritmo da escala automática |
| `js/db.js` | conexão com o Firebase (ou modo demonstração) |
| `js/config.js` | **onde você cola a configuração do Firebase** |
| `firestore.rules` | regras de segurança do banco |
