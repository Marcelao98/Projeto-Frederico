# Projeto Frederico (Freddy, que vai virar Fredify)

Instruções pra **qualquer agente de IA** que mexer neste repositório (Claude,
Codex, Cursor, Gemini, Copilot...). Este é o arquivo único de regras: o
`CLAUDE.md` só aponta pra cá. Mudou uma regra, muda aqui.

O som da mesa de RPG, a caminho de ser um tocador de música universal. O
mestre pede música em português ("toca triste e bloodborne"), o Freddy toca
na caixa de som ou na call do Discord, e tudo é controlado por um painel com
a cara do Frederico, a calopsita de verdade do Marcelo (cara-branca, asa
prateada, olho preto, bico rosado).

**O Freddy é o áudio do Nattyverso:** a Natty (outro projeto do Marcelo) não
toca nada; não se mexe nela por causa de áudio.

**Licença GPL-3.0.** Código adaptado do Kenku FM (também GPL-3.0) diz no
topo do arquivo de onde veio.

## O fluxo de trabalho (vale pra todo agente)

1. **Ler antes de mexer:** este arquivo, o `ROADMAP.md` (parte "Onde
   paramos": o que está pronto, a fase atual, as decisões), o
   `docs/ARQUITETURA.md` (o desenho e as pastas) e, se a tarefa for de uma
   etapa, o pedido dela em `docs/etapas/`.
2. **Pergunta é pergunta.** Se o Marcelo perguntou, responda e pare. Só
   mude arquivo, faça commit ou push quando ele pedir. Mudança grande
   (arquitetura, apagar coisa, algo novo no app): mostre o plano curto e
   espere o "pode ir".
3. **Comece do `main` atualizado**, num branch seu: `<agente>/<assunto>`
   (ex.: `claude/arruma-fila`, `codex/bloco-03`). Se a sua ferramenta já
   cria o branch sozinha, use o que ela criou.
4. **Teste antes de commitar** (ver "Comandos"). Os três têm que passar.
5. **Commit pequeno e em português**, dizendo o que mudou e por quê. Rode
   `git status` antes: nada de token, `.env` ou dado da pasta do mestre.
6. **Push no seu branch.** Branch `claude/**` ou `codex/**` que mexa em
   `frontend/`, `backend/`, `scripts/` ou no workflow faz o GitHub testar,
   compilar e atualizar a Release (ver "Lançar versão nova do app").
7. **Pronto e testado: leve pro `main`** (`git push origin HEAD:main`). O
   Marcelo é o único mestre e autorizou: não precisa de PR.
8. **Terminou algo? Atualize o "Onde paramos" do `ROADMAP.md`.** É por ele
   que o próximo agente (ou você numa sessão nova) sabe onde continuar.
9. **Um assunto por agente.** Trabalho dividido entre vários agentes (encher
   o catálogo) segue `acervo/catalogo/blocos/ORQUESTRACAO.md`: cada um no
   seu arquivo, pra ninguém pisar no outro.
10. **O que só dá no PC do Marcelo:** testar o Discord de verdade e abrir o
    app. Agente na nuvem geralmente não alcança o Discord (e não consegue
    subir tag): teste com dublês e peça pro Marcelo. Pro catálogo
    (MusicBrainz e busca no YouTube), a nuvem do Claude funciona no ambiente
    **"Projeto-Frederico"**, que libera `musicbrainz.org` e `www.youtube.com`.

## Como o repositório está dividido

```
AGENTS.md   estas regras (CLAUDE.md só aponta pra cá)
ROADMAP.md  onde paramos e o que vem
acervo/     o acervo oficial: musicas.json + vocabulario.json (fonte única)
            e acervo/catalogo/ (o banco novo do Fredify, em CSV)
backend/    o Freddy, em TypeScript (Node 22+): src/ (o que vai no app) e
            ferramentas/ (manutenção do acervo e do catálogo, e o empacotador)
frontend/   o painel (React + TypeScript, src/) e a casca do app (Tauri/Rust, src-tauri/)
docs/       ARQUITETURA.md, discord.md, etapas/ (os pedidos de cada etapa)
scripts/versao.py   a versão do app nos 7 arquivos
freddy.sh   pra desenvolver: liga o backend e abre o app na ordem certa
.github/workflows/app.yml   testa, empacota o backend, compila e publica a Release
.claude/skills/chips/SKILL.md   passo a passo pra pôr uma trilha nova no acervo (serve pra qualquer agente)
```

**O projeto é TypeScript de ponta a ponta** (decisão do Marcelo, dez/2026,
v0.8.0): o backend era Python e foi reescrito. O Python antigo está no
histórico do git (o que rodava até a v0.7.0). Os pedidos de etapa mais velhos
em `docs/etapas/` ainda citam arquivos `.py`: as pastas e os nomes são os
mesmos em `backend/src/`, com `.ts`. O único Python que sobrou é o
`scripts/versao.py`.

## Regras de arquitetura (não quebrar)

- **O backend é o Freddy; o painel e o Discord são telas.** Quem decide (a
  fila, o que tocar, entender o pedido) é o backend.
- **A lógica é uma só, e o arquivo dela mora no painel:** o motor, a fila, o
  pedido e a busca são `frontend/src/navegador/`, `comum/` e `motor/`. O
  backend lê esses arquivos pelo alias `@painel` (`backend/tsconfig.json`,
  `vitest.config.ts` e o `empacotar.mjs`). Não existe mais "porta fiel" pra
  manter igual: regra de pedido, busca ou fila muda só lá, e os testes dos
  dois lados cobram. Esses arquivos não podem importar React, rede, som nem
  nada do navegador.
- **Acervo é um só:** `acervo/` na raiz. O backend acha por `PASTA_ACERVO`
  (`backend/src/config.ts`; no app instalado, do lado do `freddy.mjs`); o
  painel importa os JSON pelo alias `@acervo` (`frontend/vite.config.ts` e
  `tsconfig.json`). Não copiar.
- **O contrato do motor** (`frontend/src/motor/tipos.ts`) é a costura entre o
  painel e o backend: as telas só chamam `motor.executar({ tipo: ... })` e
  leem o estado. O painel usa só o `MotorRemoto`
  (`src/api/motorRemoto.ts`, WebSocket pro backend). O `MotorLocal`
  (`src/navegador/`) é o motor que o backend roda, com o reprodutor de lá.
  O motor do backend (`backend/src/salas/motor.ts`) é o `MotorLocal` com o
  reprodutor de lá. **Comando novo** = entrada em `Comandos` + o `MotorLocal`
  + validação em `backend/src/api/protocolo.ts` + um caso em
  `backend/src/salas/casos_contrato.json` (rodado pelos testes dos dois
  lados; alias `@contrato`).
- **Um backend só, e o painel não existe sem ele** (decisão do Marcelo,
  09/12/2026, v0.8.1). Não há mais "modo navegador" nem acervo embutido no
  painel: o `main.tsx` espera o Freddy responder (`esperarFreddy`, até
  ~30 s), confere que o backend é **da mesma versão do painel**
  (`versoesBatem`) e só abre depois de receber o `/acervo`. Sem o Freddy, ou
  com outro Freddy de versão diferente na porta, a tela diz o que fazer
  (`componentes/TelaDeAbertura.tsx`), em vez de mostrar uma lista pela
  metade. Não trazer o modo reserva de volta.
- **Nada pesado no fio do som:** o backend é um processo de um fio só e o som
  sai dele (a caixa de som aguenta 200 ms). Trabalho pesado vai pra outro
  processo, como a compilação do catálogo (`principal.ts
  --compilar-catalogo`).
- **Som** (`backend/src/audio/`): fontes (`fontes/`: YouTube via yt-dlp,
  FFmpeg, assobio) → `Mesa` → saídas (`saidas/`: caixa, Discord, muda). A
  Mesa entrega quadros de 20 ms, 48 kHz, estéreo, 16 bits (o formato do
  Discord e a base do mixer). **Um relógio só:** com o bot tocando numa call,
  quem puxa a Mesa é o Discord (`saidas/discord.ts`) e a caixa toca a cópia
  (`Mesa.lerParaLocal`); nunca dois puxando. A caixa é o
  `@echogarden/audio-io` (já compilado pra Linux, Windows e Mac).
- **yt-dlp é o programa oficial**, chamado por fora (`audio/fontes/ytdlp.ts`):
  usa o baixado na pasta do mestre, o do app (`FREDDY_YTDLP`) ou o do sistema;
  sem nenhum, baixa do GitHub oficial com SHA-256 conferido, e procura outro
  uma vez por dia. Nunca troca o arquivo em uso (o novo fica em `.novo` até o
  próximo ligar). O JavaScript que o YouTube exige roda no próprio Node do
  Freddy (`--js-runtimes`).
- **Vídeo com anúncio:** o YouTube só libera o áudio depois de uns segundos
  (antes responde 403). O `ReprodutorMesa` espera a hora que o yt-dlp informa
  (`liberaEm`); não tirar essa espera.
- **Bot do Discord** (`backend/src/integracoes/discord/bot.ts`): só traduz
  Discord ↔ `conversa/` (o cérebro do chat, sem discord.js) e o motor.
  `discord.js` + `@discordjs/voice` (DAVE pelo `@snazzah/davey`, Opus pelo
  `opusscript`) são carregados só ao conectar; a call fica atrás da interface
  `Voz` (`voz.ts`), e os testes usam uma de mentira. O player segue o Kenku
  (`PlaybackManager.ts`): toca uma `SaidaDiscord` nova quando o som começa,
  para quando acaba. **Antes de subir a versão do `@snazzah/davey` ou do
  `@discordjs/voice`, testar numa call de verdade:** quando a criptografia
  (DAVE) não fica pronta, a call fica muda sem erro nenhum. Token só na pasta
  do mestre (`discord.json`) ou em `FREDDY_DISCORD_TOKEN`. Ids do Discord vão
  pro painel como texto. Pra testar a call: janela do Discord → 🐦 assobio e
  "Diagnóstico" (`GET /diagnostico`).
- **API** (`backend/src/api/`): `node:http` + `ws`, sem framework. O
  `servidor.ts` só monta as peças; rotas em `api/rotas/<assunto>.ts`
  (sistema, acervo, catalogo, mesa, filtros, playlists, colecoes, youtube, discord); o canal de tempo
  real em `api/canal.ts`. A entrada do programa é `src/principal.ts`.
- **Porta do Freddy: 47824**, só em `127.0.0.1`. O **Porteiro**
  (`api/porteiro.ts`) confere TODO pedido, HTTP e WebSocket: Host só
  `127.0.0.1:<porta>`/`localhost:<porta>` (DNS rebinding) e, com Origin, só
  as origens de `config.ts` (o painel). Sem isso, qualquer site aberto no
  navegador mexia no Freddy (POST "simples" não tem preflight de CORS). Rota
  nova já nasce protegida; os testes ligam um servidor de verdade numa porta
  livre (`api/clienteDeTeste.ts`). Link externo quem abre é o backend
  (`POST /abrir`, lista fechada de sites). Não abrir pra rede sem login
  (Fase 3).
- **O filtro é um texto** (v0.9.0): `(combate ou chefe) e floresta sem coral`.
  Quem lê, escreve e edita é `navegador/expressao.ts`; o que cada palavra
  quer dizer sai do dicionário (`navegador/temas.ts`), montado das próprias
  músicas. **Não criar lista fixa de temas, cenas ou climas na tela.** Tudo
  que filtra usa isso: o campo (`componentes/filtro/`), os filtros salvos
  (`filtros.json`), a regra da Mesa (`mesa.json`, `navegador/imersao.ts`) e o
  chat. Coisa nova (cenas, coleção que se atualiza, um agente de IA bem mais
  pra frente) entra escrevendo esse texto, sem outro formato.
- **`catalogo/biblioteca.ts` junta tudo** no backend: acervo antigo, catálogo,
  correções do mestre (também em música do catálogo), modo Mesa e a busca do
  chat. Na Mesa, o que está fora ou vem do YouTube só toca depois de um "toca
  assim mesmo".
- **Nunca rodar o yt-dlp vídeo por vídeo em sequência:** em 19/12/2026, 19
  seguidos fizeram o YouTube pedir login, e aí nenhuma música toca. Pra ler
  muitos links, `audio/fontes/lote.ts` (consulta pública de título + uma
  chamada por grupo de 50).
- **Anotações** (`comum/guardados.ts`): a marca de tempo tem `id` que nunca
  muda; é por ele que o soundboard vai chamar a marca.
- **Dados do mestre** (playlists e álbuns, `colecoes.json`, `mesa.json`, `filtros.json`, `ajustes.json` com as correções de
  nome/temas, `aprendidas.json` com as faixas novas, `discord.json`,
  `freddy.log`, o yt-dlp baixado, o `catalogo.db`) ficam na pasta do usuário
  (`~/.local/share/Freddy`, `%APPDATA%\Freddy`), nunca no repositório. O
  Freddy aplica os ajustes por cima do acervo ao servir `/acervo`; o
  `npm run acervo -- promover` leva pro `acervo/musicas.json`. Categorias
  sempre saem dos temas (`acervo/vocabulario.json`), nunca à mão.
- **Catálogo (o banco do Fredify):** fonte em CSV em `acervo/catalogo/`
  (README lá), compilado no `catalogo.db` (fora do git) por
  `backend/src/catalogo/compilar.ts`, que barra o que quebra as regras;
  `consulta.ts` entende o pedido. O app empacotado já traz o `catalogo.db` montado
  (`ferramentas/empacotar.mjs`) e só abre ele. Rodando do código, o backend
  compila ao ligar (na pasta do mestre, em outro processo; refaz quando os
  CSV ou a versão mudam). Ele serve `POST /catalogo/buscar` (`servico.ts`). O chat do
  painel e o do Discord perguntam **primeiro ao catálogo**; se ele não
  entender o pedido inteiro, vale o acervo antigo (`musicas.json` + o que a
  mesa ensinou) e, por fim, o YouTube. Música e link são separados
  (`musicas.csv` × `fontes.csv`): o link é escolhido na hora de pôr na fila
  (a melhor fonte viva, oficial primeiro) e a fila guarda o `faixaId` da
  música junto. Sem catálogo (erro nos CSV) o Freddy segue só com o acervo
  antigo. SQLite é o do Node (`node:sqlite`, por `catalogo/sqlite.ts`).
  Mexeu nos CSV: rodar `npx vitest run src/catalogo/catalogo.test.ts`
  (pedidos de ouro). Encher o catálogo: `npm run catalogo-bloco` (músicas em
  blocos) e `npm run catalogo-ost` (trilhas instrumentais).
- **Comandos só do painel no chat** (`temas`/`revisar` em
  `frontend/src/modos/chat/revisao.ts`; `playlists`/`toca a playlist X`/
  `salva a fila como X` em `playlistsChat.ts`) rodam antes do
  `navegador/pedido.ts`. Atenção: no `pedido`, "playlist" é palavra de
  "mostra a fila"; por isso os de playlist vêm antes. (Na etapa D o chat do
  painel passa a usar o `conversa/` do backend.)
- **Painel:** modos em `frontend/src/modos/<nome>/` (cada um com seu `.css`),
  entram pela lista em `modos/registro.tsx`. Conversa com o Freddy em
  `src/api/`; o que a tela guarda em `src/estado/`. CSS: `src/estilo/base.css`
  (comum), um `.css` por tela/componente, `telas-menores.css` por último
  (importado no `main.tsx` depois de tudo).
- **Temas (o Frederico e seis aves brasileiras):** cores em `frontend/src/estilo/temas.css` (um bloco
  `[data-tema]` por tema, com `--acento` pra preencher e `--acento-texto`
  pra texto), lista em `frontend/src/estado/temas.ts`. O padrão é
  `frederico`. Arte em `frontend/public/aves/<tema>.png` e
  `<tema>-rosto.png`; tema sem arte usa a do Frederico.
- **App instalado serve o painel em `http://localhost:47823`**
  (`tauri-plugin-localhost`, ver `frontend/src-tauri/src/lib.rs`), porque o
  player do YouTube não toca em `tauri://`. Não trocar a porta: o
  localStorage (temas, playlists) é guardado por endereço.
- **O app liga o backend sozinho:** o sidecar do Tauri (`freddy-backend`) é o
  próprio Node, e o backend vai nos recursos do app, na pasta `backend/`
  (o `npm run empacotar` monta em `backend/dist/`: um `freddy.mjs`, as
  bibliotecas de uso, o acervo e o `esquema.sql`; no Linux tira as peças
  compiladas de outros sistemas, senão o AppImage não monta). O workflow
  **liga esse backend de verdade** (`/saude`, `/acervo`, catálogo, Discord)
  antes de montar o instalador e, no Windows, põe o `ffmpeg.exe` junto
  (`tauri.windows.conf.json`). O `lib.rs` só liga se a porta 47824 estiver
  livre (o `freddy.sh` continua valendo), abre o painel (que espera o backend
  acordar, até ~30 s) e passa `FREDDY_PAI`: o
  backend desliga sozinho se o app fechar ou cair. No app, o log vai pro
  `freddy.log` na pasta do mestre. Biblioteca nova do backend entra em
  `dependencies` (não `devDependencies`), senão não vai no app.

## Comandos

```bash
# painel no navegador, recarrega sozinho (o jeito normal de testar)
cd frontend && npm install && npm run dev        # http://localhost:5173

# o backend + o app, na ordem certa (Fedora: sudo dnf install nodejs ffmpeg-free)
./freddy.sh                 # --sem-som finge que toca
# ou só o backend: cd backend && npm ci && npm run freddy

# testes (o GitHub roda todos antes de compilar, mais o ponta a ponta)
cd frontend && npm test && npm run build
cd backend && npm ci && npm run typecheck && npm test
python3 scripts/versao.py --conferir

# manutenção (de dentro de backend/)
npm run acervo -- promover --so-mostrar     # acervo: ver .claude/skills/chips/SKILL.md
npm run catalogo -- --conferir              # confere os CSV do catálogo
npm run catalogo-bloco -- status            # blocos de músicas (acervo/catalogo/blocos/README.md)
npm run catalogo-ost -- status              # trilhas instrumentais (docs/etapas/catalogo-ost.md)

# app desktop local (precisa de Rust, do backend montado com `npm run empacotar`
# e do Node copiado em src-tauri/binaries/, ver o passo "Backend empacotado" do
# app.yml; raramente necessário)
cd frontend && npm run app
```

## Lançar versão nova do app

Ninguém compila no PC: o workflow `app.yml` compila e publica em Releases.
1. `python3 scripts/versao.py 0.8.1`: muda a versão nos 7 arquivos de uma
   vez (`--conferir` mostra; o GitHub falha se algum estiver diferente).
2. Commit e push no seu branch (`claude/...` ou `codex/...`). O workflow
   roda em push nesses branches quando mexe em `frontend/`, `backend/`,
   `scripts/` ou no workflow.
3. A Release `v<versão>` é criada pelo próprio GitHub (prerelease). Push na
   mesma versão só atualiza os arquivos dela.
4. Depois, leve o `main` junto: `git push origin HEAD:main`. O `main` é o
   branch principal (o que aparece pra quem abre o GitHub) e é só o espelho
   do que está pronto: push nele não compila de novo.

Por que gatilho por push no branch: agentes na nuvem geralmente não
conseguem subir tags, e o disparo manual só funciona no `main`.

## O usuário

Marcelo, mestre de D&D (comunidade The Crossroads). Fala português informal;
responda em português do Brasil, direto e sem jargão. Usa **Fedora KDE**
(sem `apt`; pacote `.rpm` ou AppImage) e quer que os outros mestres, na
maioria no Windows, só baixem e usem, sem compilar nada.

## Segurança

`.env`, tokens de bot e `credentials.json` nunca vão pro git. Rodar
`git status` antes de cada commit. O repositório é público: o que entra no
histórico fica lá.
