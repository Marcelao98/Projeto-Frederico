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
backend/    Python: o Freddy (backend/freddy/) e os scripts do acervo (backend/scripts/)
            + backend/src/: o mesmo Freddy em TypeScript, entrando no lugar do Python
frontend/   o painel (React + TypeScript, src/) e a casca do app (Tauri/Rust, src-tauri/)
docs/       ARQUITETURA.md, discord.md, etapas/ (os pedidos de cada etapa)
scripts/versao.py   a versão do app nos 8 arquivos
freddy.sh   pra desenvolver: liga o backend e abre o app na ordem certa
.github/workflows/app.yml   testa, empacota o backend, compila e publica a Release
.claude/skills/chips/SKILL.md   passo a passo pra pôr uma trilha nova no acervo (serve pra qualquer agente)
```

## O backend está mudando de Python pra TypeScript (dez/2026)

Decisão do Marcelo: o backend inteiro vira TypeScript (Node 22+). Enquanto a
troca não termina, **os dois existem**: `backend/freddy/` (Python, o que vai
no app instalado) e `backend/src/` (TypeScript, com servidor, dados, catálogo,
chat, som e bot do Discord já portados). O estado da troca e o que falta estão
no "Onde paramos" do `ROADMAP.md`.

- **Mudou comportamento num, muda no outro**, até o Python ser apagado.
- **O backend TS não tem "porta fiel":** o motor, a fila, o pedido e a busca
  são o código do painel (`frontend/src/navegador/`, `comum/`, `motor/`), lido
  pelo alias `@painel` (`backend/tsconfig.json` e `vitest.config.ts`). Regra
  de pedido/busca/fila muda só lá.
- **Mesmas pastas e nomes do Python:** `api/` (o servidor é `node:http` + `ws`,
  sem framework; `servidor.ts` monta as peças, rotas em `api/rotas/`, o canal
  de tempo real em `api/canal.ts`, o Porteiro em `api/porteiro.ts`),
  `audio/`, `catalogo/`, `conversa/`, `dados/`, `integracoes/discord/`,
  `salas/`. A entrada é `src/principal.ts`.
- **SQLite é o do Node** (`node:sqlite`, por `catalogo/sqlite.ts`). A
  compilação do catálogo roda em outro processo (`principal.ts
  --compilar-catalogo`): o som sai do mesmo fio que atende o painel, então
  nada pesado pode rodar nele (a caixa de som aguenta 200 ms).
- **yt-dlp é o programa oficial**, chamado por fora (`audio/fontes/ytdlp.ts`):
  usa o baixado na pasta do mestre, o do app (`FREDDY_YTDLP`) ou o do sistema;
  sem nenhum, baixa do GitHub oficial com SHA-256 conferido. Nunca troca o
  arquivo em uso (o novo fica em `.novo` até o próximo ligar). O JavaScript
  que o YouTube exige roda no próprio Node do Freddy (`--js-runtimes`).
- **Vídeo com anúncio:** o YouTube só libera o áudio depois de uns segundos
  (antes responde 403). O `ReprodutorMesa` espera a hora que o yt-dlp informa
  (`liberaEm`); não tirar essa espera.
- **Caixa de som:** `@echogarden/audio-io` (já compilado pra Linux, Windows e
  Mac). **Discord:** `discord.js` + `@discordjs/voice` (DAVE pelo
  `@snazzah/davey`, Opus pelo `opusscript`), carregados só ao conectar; a call
  fica atrás da interface `Voz` (`integracoes/discord/voz.ts`).
- **Testes:** `cd backend && npm run typecheck && npm test` (o GitHub roda).

## Regras de arquitetura (não quebrar)

- **O backend é o Freddy; o painel e o Discord são telas.** Decisão (fila, o
  que tocar, entender pedido) mora em `backend/freddy/`.
- **Acervo é um só:** `acervo/` na raiz. O backend acha por
  `config.PASTA_ACERVO` (no app empacotado, junto do executável: o
  `app.yml` põe com `--add-data`); o painel importa os JSON pelo alias
  `@acervo` (`frontend/vite.config.ts` e `tsconfig.json`). Não copiar.
- **`backend/freddy/nucleo/`** (texto, pedido, vocabulário, busca) é lógica
  pura: nada de rede, som ou Discord. **Paridade com o painel:**
  `frontend/src/navegador/pedido.ts` e `busca.ts` são portas fiéis de
  `nucleo/pedido.py` e `nucleo/busca.py` (o modo navegador usa). Mudou uma
  regra num, muda no outro, e os testes dos dois lados.
- **O contrato do motor** (`frontend/src/motor/tipos.ts`) é a costura entre o
  painel e o backend: as telas só chamam `motor.executar({ tipo: ... })` e
  leem o estado. Dois motores no painel: `MotorRemoto`
  (`src/api/motorRemoto.ts`, WebSocket pro backend) e `MotorLocal`
  (`src/navegador/`, o modo reserva sem o Freddy); o `src/main.tsx` escolhe.
  No backend, `freddy/salas/motor.py` é a porta fiel do `MotorLocal`.
  **Comando novo** = entrada em `Comandos` + os dois motores + validação em
  `freddy/api/protocolo.py` + um caso em `freddy/salas/casos_contrato.json`
  (rodado pelos testes dos dois lados; alias `@contrato` no painel).
- **O modo navegador está congelado:** funciona sem o Freddy, mas função
  nova é só pelo Freddy.
- **Som** (`freddy/audio/`): fontes (`fontes/`: YouTube via yt-dlp, FFmpeg,
  assobio) → `Mesa` → saídas (`saidas/`: caixa, Discord, muda). A Mesa
  entrega quadros de 20 ms, 48 kHz, estéreo, 16 bits (o formato do Discord e
  a base do mixer). **Um relógio só:** com o bot tocando numa call, quem
  puxa a Mesa é o Discord (`saidas/discord.py`) e a caixa toca a cópia
  (`Mesa.ler_para_local`); nunca dois puxando. Avisos do áudio pro motor
  passam por `agendar` (o loop do servidor): o motor roda numa thread só.
- **yt-dlp** (`audio/fontes/ytdlp.py`): no app instalado, usa o mais novo já
  baixado (pasta do mestre, `yt-dlp/yt-dlp.zip`) e procura outro uma vez por
  dia, só do GitHub oficial do yt-dlp, com SHA-256 conferido; se o baixado
  não carregar, volta pro que veio no app. Em desenvolvimento, é o do `pip`.
- **Bot do Discord** (`freddy/integracoes/discord/bot.py`): roda no mesmo
  loop do servidor e só traduz Discord ↔ `freddy/conversa/` (o cérebro do
  chat, sem discord.py) e o motor. O player segue o Kenku
  (`PlaybackManager.ts`): play com uma `SaidaDiscord` nova quando o som
  começa, stop quando acaba. **`davey` fica em `<0.2`**: a 0.2 mudou a API e
  o discord.py 2.7 nunca fica pronto pra cifrar (DAVE), e a call fica muda
  sem erro nenhum. Token só na pasta do mestre (`discord.json`) ou em
  `FREDDY_DISCORD_TOKEN`. Ids do Discord vão pro painel como texto. Pra
  testar a call: janela do Discord → 🐦 assobio e "Diagnóstico"
  (`GET /diagnostico`).
- **API** (`freddy/api/`): `app.py` só monta as peças em `app.state`; rotas
  em `api/rotas/<assunto>.py` (sistema, acervo, playlists, youtube,
  discord); o canal de tempo real em `api/ws.py`.
- **Porta do Freddy: 47824**, só em `127.0.0.1`. O **Porteiro**
  (`api/porteiro.py`) confere TODO pedido, HTTP e WebSocket: Host só
  `127.0.0.1:<porta>`/`localhost:<porta>` (DNS rebinding) e, com Origin, só
  as origens de `config.py` (o painel). Sem isso, qualquer site aberto no
  navegador mexia no Freddy (POST "simples" não tem preflight de CORS). Rota
  nova já nasce protegida; nos testes, o `TestClient` usa
  `base_url="http://127.0.0.1:47824"` (e `WS` pro /ws). Link externo quem
  abre é o backend (`POST /abrir`, lista fechada de sites). Não abrir pra
  rede sem login (Fase 3).
- **Dados do mestre** (playlists, `ajustes.json` com as correções de
  nome/temas, `aprendidas.json` com as faixas novas, `discord.json`,
  `freddy.log`, o yt-dlp baixado) ficam na pasta do usuário
  (`~/.local/share/Freddy`, `%APPDATA%\Freddy`), nunca no repositório. O
  Freddy aplica os ajustes por cima do acervo ao servir `/acervo`; o
  `backend/scripts/acervo_promover.py` leva pro `acervo/musicas.json`.
  Categorias sempre saem dos temas (`nucleo/vocabulario.py`), nunca à mão.
- **Catálogo novo (o banco do Fredify):** fonte em CSV em `acervo/catalogo/`
  (README lá), compilado no `catalogo.db` (fora do git) por
  `freddy/catalogo/compilar.py`, que barra o que quebra as regras;
  `freddy/catalogo/consulta.py` entende o pedido. **Ligado no app desde a
  0.7.0** (`freddy/catalogo/servico.py`): o backend compila o `catalogo.db`
  sozinho ao ligar (na pasta do mestre; refaz quando os CSV ou a versão
  mudam) e serve `POST /catalogo/buscar`. O chat do painel e o do Discord
  perguntam **primeiro ao catálogo**; se ele não entender o pedido inteiro,
  vale o acervo antigo (`musicas.json` + o que a mesa ensinou) e, por fim, o
  YouTube. Música e link são separados (`musicas.csv` × `fontes.csv`): o
  link é escolhido na hora de pôr na fila (a melhor fonte viva, oficial
  primeiro) e a fila guarda o `faixaId` da música junto. Sem catálogo
  (erro nos CSV) o Freddy segue só com o acervo antigo. O `esquema.sql`
  vai no empacotado por `--add-data` (`app.yml`). Mexeu nos CSV: rodar
  `python -m unittest freddy.catalogo.test_catalogo` (pedidos de ouro).
- **Comandos só do painel no chat** (`temas`/`revisar` em
  `frontend/src/modos/chat/revisao.ts`; `playlists`/`toca a playlist X`/
  `salva a fila como X` em `playlistsChat.ts`) rodam antes do
  `navegador/pedido.ts`. Atenção: no `pedido`, "playlist" é palavra de
  "mostra a fila"; por isso os de playlist vêm antes. (Na etapa D o chat do
  painel passa a usar o `freddy/conversa/` e isso vai pro backend.)
- **Painel:** modos em `frontend/src/modos/<nome>/` (cada um com seu `.css`),
  entram pela lista em `modos/registro.tsx`. Conversa com o Freddy em
  `src/api/`; o que a tela guarda em `src/estado/`. CSS: `src/estilo/base.css`
  (comum), um `.css` por tela/componente, `telas-menores.css` por último
  (importado no `main.tsx` depois de tudo).
- **Temas (plumagens):** cores em `frontend/src/estilo/temas.css` (um bloco
  `[data-tema]` por tema, com `--acento` pra preencher e `--acento-texto`
  pra texto), lista em `frontend/src/estado/temas.ts`. O padrão é
  `frederico`. Arte em `frontend/public/aves/<tema>.png` e
  `<tema>-rosto.png`; tema sem arte usa a do Frederico.
- **App instalado serve o painel em `http://localhost:47823`**
  (`tauri-plugin-localhost`, ver `frontend/src-tauri/src/lib.rs`), porque o
  player do YouTube não toca em `tauri://`. Não trocar a porta: o
  localStorage (temas, playlists) é guardado por endereço.
- **O app liga o backend sozinho (sidecar):** o workflow empacota o backend
  com PyInstaller (`backend/freddy_backend.py` → `freddy-backend-<alvo>` em
  `frontend/src-tauri/binaries/`, fora do git), **liga o empacotado de
  verdade** (`/saude` e `/acervo`) e, no Windows, põe o `ffmpeg.exe` junto
  (`tauri.windows.conf.json`). O `lib.rs` só liga se a porta 47824 estiver
  livre (freddy.sh/`python -m freddy` continuam valendo), abre o painel com
  `?freddy=ligando` (aí o painel espera o backend acordar, até ~30 s) e
  passa `FREDDY_PAI`: o backend desliga sozinho se o app fechar ou cair.
  Empacotado, o log vai pro `freddy.log` na pasta do mestre. Dependência
  nova do backend que o PyInstaller não acha sozinho = flag no `app.yml`.

## Comandos

```bash
# painel no navegador, recarrega sozinho (o jeito normal de testar)
cd frontend && npm install && npm run dev        # http://localhost:5173

# o backend + o app, na ordem certa (Fedora: sudo dnf install ffmpeg-free portaudio opus)
./freddy.sh                 # --sem-som finge que toca
./freddy.sh --ts            # o mesmo, com o backend novo (TypeScript)
# ou só o backend: cd backend && pip install -r requirements.txt && python -m freddy

# testes (o GitHub roda todos antes de compilar, mais o ponta a ponta)
cd frontend && npm test && npm run build
cd backend && python -m unittest discover -s freddy -t .
cd backend && npm ci && npm run typecheck && npm test     # o backend TypeScript
python3 scripts/versao.py --conferir

# manutenção do acervo (de dentro de backend/): ver .claude/skills/chips/SKILL.md
python scripts/acervo_promover.py --so-mostrar

# app desktop local (precisa de Rust e do backend empacotado em
# src-tauri/binaries/, ver o passo "Backend empacotado" do app.yml; raramente necessário)
cd frontend && npm run app
```

## Lançar versão nova do app

Ninguém compila no PC: o workflow `app.yml` compila e publica em Releases.
1. `python3 scripts/versao.py 0.5.6`: muda a versão nos 8 arquivos de uma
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
