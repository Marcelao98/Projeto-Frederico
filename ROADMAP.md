# Roadmap do Projeto Frederico

O Freddy é o som da mesa de RPG: você pede a música em português, ele toca
pro seu Discord (ou pro seu microfone), e o mestre controla tudo por um
painel com a cara do Frederico, a calopsita de verdade.

Atualizado em 19/12/2026 (v0.9.0, em teste com o Marcelo).

## Onde estamos

| Peça | Situação |
|---|---|
| **Cérebro musical** (entender pedidos, buscar no acervo, fila, aprender faixa nova) | ✅ pronto (`frontend/src/navegador/`, usado também pelo backend) |
| **Acervo e catálogo** (10.065 músicas: as 560 marcadas por clima + o catálogo do Fredify) | ✅ pronto, curadoria contínua |
| **Painel** (Chat, Playlist, Acervo, Coleções, 7 temas de aves, modo Mesa e modo Livre) | ✅ pronto; sempre pelo Freddy (sem modo navegador desde a v0.8.1) |
| **App desktop** (Tauri) com instaladores no GitHub (Windows, Linux, Mac) | ✅ pronto (v0.5.x): liga o backend sozinho, sem terminal |
| **Backend próprio** (TypeScript no Node desde a v0.8.0) | ✅ pronto, vai dentro do app |
| **Bot do Discord do Freddy** | ✅ toca na call desde a v0.5.2 (DAVE resolvido) |
| **Mixer, microfone virtual, soundboard** | ⬜ só planejado (telas "em breve" no painel) |

## Onde paramos (09/12/2026)

- ✅ **v0.8.1: um backend só, sempre o que vem no app** (decisão do Marcelo
  em 09/12/2026). Branch `claude/um-backend-so`. O que mudou:
  - **Acabou o modo navegador.** O painel mostrava "560 faixas" e achava só
    2 de Zelda: estava tocando sozinho pelo navegador (preferência
    `freddy.motor = "navegador"` guardada no app, trocada pelo botão "Este
    computador") com o acervo embutido. Agora o painel espera o Freddy,
    confere a versão dele e só abre com o `/acervo` dele (10.065 músicas).
    Sem o Freddy ou com versão diferente, uma tela diz o que fazer.
  - **O .rpm da v0.8.0 vinha sem o backend no lugar** (`_up_/_up_/backend/dist/`
    em vez de `backend/`): defeito do empacotador do Tauri 2.1.0. Subiu pro
    `@tauri-apps/cli` 2.13.0, e o workflow agora confere o .rpm e o .deb.
  - Testado no PC do Marcelo com o app compilado: abre, liga o backend
    0.8.1, mostra 10.065 músicas e "toca zelda" acha 60 e sorteia 15.
  - **Abre mais rápido (12/12/2026):** o `catalogo.db` vai montado no pacote
    em vez de ser montado ao ligar, e o painel pergunta pelo Freddy a cada
    50 ms. Backend pronto com o acervo: de ~2,8 s pra ~0,9 s na 1ª vez.
    Falta gerar o instalador com isso.
  - **Falta:** o AppImage ainda dá tela branca no Fedora (o WebKit que vai
    dentro dele não se entende com o vídeo do sistema). No Fedora, o .rpm.


- ✅ **O backend virou TypeScript e o Python foi apagado** (decisão do Marcelo
  em 07/12/2026: o projeto inteiro numa linguagem só). Versão **0.8.0**,
  branch `claude/backend-ts`. O que mudou:
  - **Uma lógica só:** o motor, a fila, o pedido e a busca são o MESMO
    código do painel (acabou a "porta fiel" Python × TypeScript). Antes de
    apagar o Python, os dois foram comparados lado a lado: banco compilado,
    128 buscas, as faixas, a planilha e a importação dos blocos e das
    trilhas saem idênticos.
  - **Som:** Mesa, FFmpeg, assobio, caixa de som e o yt-dlp oficial chamado
    por fora, que se baixa e se atualiza sozinho. Achado no caminho: **vídeo
    com anúncio falhava** ("o YouTube recusou o áudio") porque o YouTube só
    libera o áudio depois de uns segundos; agora o Freddy espera.
  - **Discord:** discord.js, com DAVE.
  - **App:** o sidecar é o Node, com o backend numa pasta do lado
    (`npm run empacotar`). O instalador não leva mais o Python inteiro; o
    Linux não pede mais `opus` nem `portaudio`, só o `ffmpeg`.
  - **Ferramentas:** `npm run acervo`, `catalogo`, `catalogo-bloco` e
    `catalogo-ost` no lugar dos scripts Python (`backend/ferramentas/`).
  - 286 testes no backend, rodando no GitHub junto com os do painel.
- 🟡 **Falta o Marcelo testar (só dá no PC dele)**, de preferência antes de
  passar a 0.8.0 pros outros mestres:
  1. ouvir música na caixa de som (`./freddy.sh` ou o app instalado). O som
     foi testado inteiro sem caixa, e a caixa só em silêncio;
  2. o bot numa call de verdade: conectar, entrar, tocar, o assobio 🐦 e o
     "Diagnóstico" (ver se a DAVE fica "pronta");
  3. o app 0.8.0 instalado (Fedora `.rpm` e Windows) ligando o backend
     sozinho.
  Se algo falhar, o Python que funcionava está na v0.7.0 (a Release antiga
  continua no GitHub).
- A correção do yt-dlp do Python que o Marcelo fez em 06/12 (não trocar o
  arquivo em uso) não foi pro git: o backend novo já nasce com ela. A
  mudança ficou guardada no PC dele (`git stash list`), caso queira ver.
- Ideia pra depois: mover o que o painel e o backend dividem
  (`frontend/src/navegador/`, `comum/`, `motor/`) pra uma pasta só na raiz.

### Antes (20/11/2026)

- **v0.7.0** (17/11/2026): o catálogo novo (5.681 músicas) ligado no app. Tudo no `main`.
- ✅ **O branch principal do GitHub é o `main`** (o Marcelo trocou em 08/11).
- **Visão nova (07/11/2026): o Freddy vira o Fredify**, um tocador de música
  universal (música + efeitos sonoros; Windows, Linux, Android; toca no
  aparelho, no Discord e em outras plataformas; banco de dados pra busca).
  RPG vira um dos usos. Antes de seguir: **auditoria + roadmap de produto**,
  pedido completo em `docs/etapas/auditoria-fredify.md`.
- **Etapa B2** (base do som) aprovada, pedido em `docs/etapas/B2.md`, mas
  **em espera**: a auditoria diz se ela continua sendo o próximo passo.
- **Auditoria feita (08/11/2026):** `docs/etapas/auditoria-fredify-relatorio.md`
  (decisões D1–D12 ainda esperando o Marcelo). **Prioridade combinada: o banco
  de músicas** (SQLite, 5 mil músicas, público geral BR, gírias e ocasiões),
  plano em `docs/etapas/banco-fredify.md`. A B2 fica pra depois do banco.
- **Banco do Fredify, etapas 1 e 2 feitas (08/11/2026)**, tudo em
  `acervo/catalogo/` (o README de lá explica):
  - *Vocabulário* (etapa 1, aprovada): 213 gêneros em 23 famílias, 28 climas,
    47 ocasiões com perfil (17 de RPG), 24 temas de letra, 18 instrumentos, 14
    cenários, ~750 gírias/expressões e o de-para das tags do acervo.
  - *Banco de pé* (etapa 2): esquema SQLite + FTS5 (`backend/freddy/catalogo/`),
    compilador com as regras (`npm run catalogo`), as 607 (hoje 560) de
    RPG migradas (40 "não classificado" ficam marcadas pra revisar), consulta
    protótipo que entende gíria, ocasião por perfil, época, "sem", "ou" e
    "e depois", e 108 pedidos de ouro rodando nos testes (75 conferem
    resultado; 33 de música geral ficam pendentes até ter música).
  - O app ainda usa o `musicas.json`: nada do app mudou.
- ✅ **Etapa 3 feita (16/11/2026): o catálogo tem 5.681 músicas com link** (5.121 dos
  11 blocos + as 560 de RPG). Música e link são coisas separadas: a música fica em
  `acervo/catalogo/musicas.csv` e o link em `fontes.csv` (3.420 oficiais; 1.701 "não
  oficiais", o vídeo mais visto daquela gravação, pra trocar quando aparecer o oficial;
  153 marcadas `revisar=1` porque o artista não bateu por escrito). Compilação OK e os
  108 pedidos de ouro passam com música de verdade.
  - **O que falta dela:** (1) 338 sem vídeo nenhum em `blocos/pendentes.csv` (quase
    tudo título em português de clássica, forró e marchinha antiga: arrumar o título ou
    tirar); (2) o MusicBrainz conferiu ~2.400 das 5.460 (o resto: rodar de novo
    `npm run catalogo-bloco -- --so-conferir`, continua de onde parou, e depois
    `--so-importar`); (3) o Marcelo ouvir 50 sorteadas; (4) energia/animação ainda são
    palpite de IA fora do bloco 01 (ideia: medir no áudio ou usar dataset real).
  - Na nuvem do Claude isso roda no ambiente **"Projeto-Frederico"** (libera
    `musicbrainz.org` e `www.youtube.com`). Ano do MusicBrainz só corrige pra trás.
- ✅ **Etapa 4 feita (17/11/2026, v0.7.0): o catálogo está ligado no app.** O backend
  compila o `catalogo.db` ao ligar e serve `POST /catalogo/buscar`
  (`backend/freddy/catalogo/servico.py`, `api/rotas/catalogo.py`). O chat do painel e
  o do Discord perguntam primeiro ao catálogo; o acervo antigo e o YouTube ficam de
  reserva. A fila recebe `{titulo, link, faixaId}` (o link sai da melhor fonte viva).
  - **O que ainda NÃO foi feito do modelo de dados** (desenho em
    https://claude.ai/artifact/YTdQF3GSBpRW52KBi84226): a fila e as playlists ainda
    guardam o link junto (falta o "resolvedor" que troca o link pelo `faixaId` na hora
    de tocar); os modos Playlist e Acervo do painel ainda mostram só o acervo antigo;
    os ajustes do mestre (`ajustes.json`) não valem pro catálogo; composição × gravação,
    efeitos/ambientes e histórico não existem ainda.
  - **Próximo:** resolvedor por `faixaId` + playlists pelo catálogo, depois a B2 (base do som).
- ✅ **Etapa OST feita (20/11/2026): 5.014 instrumentais** (4.454 de trilhas de jogo,
  anime, filme, Ghibli e compositores de ambiente + as 560 do RPG antigo). Pedido e
  regras: **`docs/etapas/catalogo-ost.md`**. As 196 obras estão extraídas e classificadas
  (`acervo/catalogo/ost/faixas/`), importadas no catálogo; compilação OK, pedidos de ouro
  OK. Todos os links conferidos com `links`: as 50 faixas de OST com vídeo caído
  ou sem incorporação ficaram de fora (`fora=1`, motivo na nota).
  - **Playlists trocadas** (a achada era de outra coisa): FF VII, Xenoblade 1, Octopath 1
    e 2, Fallout NV, DKC, Undertale (era o Yellow), Hades, God of War, AoE II, Totoro,
    Mononoke, Terramar, Arrietty, Marnie, Piratas, Interestelar, Sussurros do Coração
    (link do Marcelo, o image album); e as que não tinham (Vidas ao Vento, Reino dos
    Gatos, Witcher série, Audiomachine).
  - **Pra o Marcelo conferir:** (1) Mass Effect, Metroid Prime e Slay the Spire usam a trilha de
    outro jogo da série (anotado na nota de cada faixa); RE4 é o Remake; (2) as 9 obras
    de compositor (álbum) ganharam ano aproximado no `obras.csv` (nota "conferir");
    (3) pedidos de ouro `r05` e `r32`: "fire emblem" e "nier" agora valem pra série;
    (4) tirado o apelido `taverna` do Fiechter (puxava a obra inteira); (5) os
    compositores de ambiente (Fiechter, Adrian, OSRS, GW2, Genshin, WoW, Civ VI…)
    passaram de 1,2× a meta pra fechar 5.000 (a soma das metas dava ~4.830).
  - Corrigido no `importar`: refazer o lote não apaga mais o resultado do `links`.
- **v0.7.2 / v0.7.3 (20/11/2026):** (1) o app instalado no Linux voltou a tocar: o FFmpeg
  herdava as bibliotecas do pacote (PyInstaller) e morria; agora roda com o ambiente do
  sistema (`audio/fontes/ffmpeg.py`, `ambiente_do_sistema`). (2) Os modos **Acervo e
  Playlist** mostram as ~10 mil músicas: o `GET /acervo` junta o acervo antigo com o
  catálogo no mesmo formato de faixa (`catalogo/servico.py`, `faixas_para_acervo`: temas =
  tags, gêneros, década, apelidos da obra e "instrumental"; categorias pelo
  `CATEGORIA_DA_TAG`). As telas não mudaram. Falta: editar faixa do catálogo pelo painel
  (o PATCH só vale pro acervo antigo) e filtros por artista/ano/gênero na tela.
- **Próxima depois das trilhas: modo Explorar** (navegar sem digitar: prateleiras
  por uso, como estudar, ler, dormir e as cenas de RPG; filtros de voz, estável,
  energia, clima, cenário; coleções por obra, gênero e época; cenas fixas da
  campanha). Pedido em **`docs/etapas/explorar.md`**. Depois dele, a B2.
- **Etapa 3 (encher o catálogo), histórico: EM PAUSA em 08/11/2026 (gastava muito token).** Quando voltar: Guia completo e detalhado pra
  continuar: **`docs/etapas/banco-fredify-etapa3.md`** (leia esse primeiro).
  Decisão do Marcelo: tudo de uma vez (as ~5 mil já com tags, em 11 listas) e
  ele roda um comando só no PC (`backend/scripts/catalogo_bloco.py`: confere no
  MusicBrainz e no YouTube, importa, compila, testa, envia). O código está
  pronto e testado. **Falta: as 11 listas finais** (`acervo/catalogo/blocos/
  bloco-NN.csv`). Os subagentes que geravam bateram no limite de uso; os
  rascunhos deles (~2.500 músicas, formatos variados) estão em
  `acervo/catalogo/blocos/rascunhos/`. O `bloco-01.csv` ainda está no formato
  antigo (sem tags): o script do PC não roda até ele ser convertido.
- **Próximos passos:** (1) fazer as 11 listas a partir dos rascunhos,
  divididas entre agentes (qualquer um: Claude, Codex…) pelo protocolo de
  `acervo/catalogo/blocos/ORQUESTRACAO.md`; texto pra colar no agente em
  `acervo/catalogo/blocos/PROMPT_AGENTE.md`; o que falta:
  `npm run -s catalogo-bloco -- status`; (2) conferir tudo junto
  e enviar pro `main`; (3) passar pro Marcelo os 2 comandos do guia; (4) ler o
  `relatorio.md` que o script gera e arrumar. Depois: etapa 4.

## Próximos passos (ordem proposta em 19/12/2026)

Plano completo, com arquivos, commits e testes: **`docs/etapas/plano-0.9.0.md`**
(aprovado; as entregas 1 a 4 estão prontas, sem publicar). Ele passa na frente da ordem de 09/12, abaixo.

1. **v0.8.1**: commitada em 19/12; falta o teste com som e na call, e publicar.
2. **v0.9.0**: sem emojis, temas de aves brasileiras, modo Mesa e modo Livre,
   filtros por cena, várias de uma vez, álbuns e coleções com anotações.
   - **Entrega 1: Cara nova**
     - [x] 1.1 Tirar os emojis do painel, do chat e do Discord
     - [x] 1.2 Pôr os seis temas de aves e aposentar as plumagens antigas
     - [x] 1.3 Arrumar o seletor de temas e os ícones que entraram no lugar dos emojis
     - [x] 1.4 Menu do botão direito, como o menu rápido do KOFstation
   - **Entrega 2: Modo Mesa e filtros**
     - [x] 2.1 Levar cena, lugar, energia e voz até a tela, com a regra do modo Mesa e do filtro
     - [x] 2.2 Ligar Mesa e Livre no chat e no Discord
     - [x] 2.3 Fazer a tela de filtros por cena
   - **Entrega 3: Várias de uma vez**
     - [x] 3.1 Aumentar a fila de 50 pra 500 músicas
     - [x] 3.2 Marcar várias na lista e mandar pra fila ou playlist
     - [x] 3.3 Colar vários links ou uma playlist do YouTube
   - **Entrega 4: Álbuns, coleções e anotações**
     - [x] 4.1 Guardar álbuns e coleções, com cópia de segurança das playlists
     - [x] 4.2 Fazer a tela de álbuns e coleções, com envio das músicas marcadas
     - [x] 4.3 Pôr anotações por trecho da música
   - **Entrega 5: Fechar a 0.9.0**
     - [ ] 5.1 Acertar o que o Marcelo achou nos testes
     - [x] 5.2 Atualizar a versão e a documentação
   - **Entrega 6: Filtro livre** (pedido no teste de 19/12: nada fixo, fácil de mexer)
     - [x] 6.1 Campo único com e/ou/sem, filtros salvos, temas próprios e regra da Mesa editável
3. **v0.10.0**: cenas (uma cena pode usar um filtro salvo).
4. **v0.11.0**: soundboard.
5. **v0.12.0**: camadas.
6. **Bem mais pra frente: agente de IA.** Ele só precisa escrever o texto de um
   filtro (`navegador/expressao.ts`): a tela mostra as etiquetas e o mestre corrige.

### A ordem anterior (09/12/2026)

O Freddy é feito pra **substituir o Kenku FM** e, além disso, ser um
**tocador geral** de música e de qualquer som (não só RPG: áudio de vídeo,
de qualquer site). Música ele já resolve melhor que o Kenku; o que falta é
o que faz o mestre usar o Kenku: **os sons**. Por isso, nesta ordem:

0. **Arrumar a casa antes:** publicar a v0.8.1; fechar a Fase 1 (teste com
   som no Fedora); **atualização automática do app** (da Fase 6, puxada pra
   cá: acaba de vez com janela de uma versão e backend de outra).
1. **Soundboard e arquivos do PC** (era a Fase 5, vem pra frente): grade de
   botões, cada um com um som (arquivo, link ou Freesound); atalhos de
   teclado globais (funcionam com o Discord ou o jogo na frente); pastas do
   PC como fonte. **Com isso, dá pra largar o Kenku.**
2. **Camadas: música + ambiente + efeitos** (Fase 4): chuva em loop por
   baixo da taverna, trovão por cima num clique; crossfade entre faixas;
   ducking (a música abaixa quando toca um efeito). **Cenas**: "Taverna"
   liga música, ambiente e os botões dela num clique. A Mesa do backend já
   foi feita pra isso (quadros de 20 ms, um relógio só). Aqui o Freddy passa
   o Kenku.
3. **Tocador geral:** "cola qualquer link" (o yt-dlp aceita SoundCloud,
   Bandcamp, Twitch, Vimeo e centenas de sites); **modo álbum** (o disco
   inteiro, na ordem) e **modo rádio** (a fila acabou, continua no mesmo
   clima). Acabamento, não o que muda o jogo.
4. **Catálogo: qualidade antes de quantidade.** 10 mil já é bastante:
   conferir links mortos, melhorar as marcações de clima e criar a
   categoria de **sons ambientes** (chuva, fogueira, caverna, multidão), que
   alimenta as camadas do passo 2.
5. **Depois:** microfone virtual (Zoom, Meet, OBS sem bot; resto da Fase 4)
   e vários mestres no mesmo Freddy (Fase 3).

## Como desenvolver sem sofrer

- **Testar o painel:** `cd frontend && npm run dev` e abrir http://localhost:5173.
  Recarrega sozinho a cada mudança. Não precisa de Rust nem de compilar.
- **App instalado:** só quando sai versão nova. O GitHub compila
  (`.github/workflows/app.yml`) e publica em Releases. Ninguém compila no PC.
- **Backend + app na ordem certa:** `./freddy.sh` (`--sem-som` finge que toca).
- **Testes:** `cd frontend && npm test`, `cd backend && npm run typecheck &&
  npm test` e `python3 scripts/versao.py --conferir` (o GitHub roda tudo antes de cada build, mais o ponta a ponta).
- **Versão nova:** `python3 scripts/versao.py 0.8.1`, commit e push.

## Fases

### Fase 0: Fundação ✅
- O módulo de música da Natty vira o Freddy, com o histórico.
- Repositório dividido em `frontend/` e `backend/`.
- Painel React + TypeScript: Chat (pedidos em português, sem LLM),
  Playlist (acervo com filtros, fila arrastável, playlists salvas).
- Plumagens: Frederico (padrão), Lutino, Cinza silvestre, Canela, Cara-branca.
  Arte do Frederico gerada a partir das fotos dele.
- App Tauri e instaladores automáticos no GitHub.

### Fase 1: Backend próprio 🟡 (falta o teste com som no Fedora)
O Freddy vira um programa Python que roda sozinho, sem a Natty: `python -m freddy`.
- ✅ Servidor local (FastAPI + WebSocket, porta 47824) com o mesmo contrato do
  `Motor`. O painel acha o Freddy sozinho e usa o `MotorRemoto`; desligado,
  volta pro `MotorLocal` (navegador). Os casos do contrato rodam nos dois
  motores e, no GitHub, pela rede.
- ✅ O som sai do backend: yt-dlp → FFmpeg → Mesa → caixa de som
  (sounddevice). Formato de 20 ms/48 kHz/estéreo, o mesmo do Discord: a
  Fase 2 é só mais uma saída. Erros do YouTube em português.
- ✅ Acervo e playlists moram no backend (pasta do mestre). Na primeira vez,
  o painel oferece levar as playlists do navegador.
- ✅ Busca livre no YouTube e o "era essa?" no chat do painel (com botões);
  a faixa vai pro `aprendidas.json` e um script leva pro acervo oficial.
- ✅ Estudo do Kenku FM pro Discord: `docs/discord.md`.
- ✅ Arrumar o acervo (v0.3.0): modo **Acervo** (tabela editável), planilha
  CSV (baixa, edita no LibreOffice/Excel, manda de volta com resumo) e pelo
  chat (`temas`, `revisar`: o Freddy mostra os temas e você diz se tá certo).
  Correções vão pro `ajustes.json` do mestre; `acervo_promover.py` leva pro oficial.
- ✅ O chat conta o que muda fora dele (Playlist, barra, outra aba).
- ✅ Playlists salvas de verdade (v0.4.0): pelo chat (`playlists`, `toca a
  playlist X`, `põe a playlist X na fila`, `salva a fila como X`), editor
  sem mexer na fila, 📁 no acervo pra montar a playlist sem tocar, busca nas
  salvas e aviso quando não cabe tudo na fila.
- 🟡 Marcelo instalou no Fedora (31/10); falta confirmar o som saindo (e um mestre no Windows).
- **Pronto quando:** o painel controla uma fila que mora no backend, com o app aberto ou no navegador.

### Fase 2: Bot do Discord do Freddy ✅
O som chega na call pelo Freddy. Guia e detalhes em `docs/discord.md`.
- ✅ Bot próprio dentro do `python -m freddy` (`backend/freddy/integracoes/discord/`), com o
  jeito de conectar do Kenku FM: token colado no painel, lista de servidores
  e canais, um player que nunca para, "ouvir aqui também". O `cog.py` da
  Natty saiu (com o `@Natty`, o 🎙 do Echo e o "não sair da call").
- ✅ Janela Discord no painel: token, convite, servidor → canal → entrar/sair.
- ✅ `@Freddy toca…`, `pula`, `fila`, `volume`, playlists e `sai` no chat do
  Discord, na mesma fila do painel; avisa quando a fila anda; sai sozinho
  da call vazia depois de 5 minutos.
- ✅ Tocando na call (v0.5.2): a criptografia DAVE travava a call muda
  (`davey<0.2`); player do jeito do Kenku; 🐦 assobio de teste e Diagnóstico.
- **Pronto quando:** um mestre toca música na call pelo painel.

### Fase 3: Vários mestres no mesmo Freddy
Um Freddy ligado num PC de casa, atendendo todos os mestres.
- Login no painel pela conta do Discord (OAuth2). Cada um vê só os
  servidores onde tem permissão.
- Permissão por cargo do Discord (ex.: "Mestre") ou lista de pessoas.
- Fila e volume separados por servidor (uma sala por servidor: `backend/freddy/salas/`).
- **Limite do Discord:** um bot fica em um canal de voz por servidor. Duas
  mesas ao mesmo tempo no mesmo servidor = um "pool" de contas de bot
  (Freddy 1, Freddy 2) e o backend distribui.
- Rodar num PC de casa (não em nuvem): o YouTube bloqueia IP de datacenter.
- Acesso ao painel de fora de casa (túnel seguro, ex.: Tailscale ou Cloudflare Tunnel).
- **Pronto quando:** dois mestres, cada um no seu servidor, controlam o som ao mesmo tempo.

### Fase 4: Mixer e microfone virtual
- Motor de áudio com camadas: música, ambiente (loops de chuva, taverna,
  masmorra) e efeitos, cada uma com seu volume.
- Crossfade entre faixas e ducking (a música abaixa quando um efeito toca ou
  quando o mestre fala).
- Saída "mic virtual": seu microfone + o som, num cabo virtual (VB-Cable no
  Windows, BlackHole no Mac, PipeWire no Linux). Serve pra Zoom, Meet e OBS,
  sem bot.
- Modo Mixer no painel (hoje "em breve").

### Fase 5: Soundboard e cenas
- Grade de pads com atalhos de teclado globais (funcionam com o jogo em
  primeiro plano, via Tauri); depois Stream Deck e MIDI.
- Cenas: "Taverna" = música calma + ambiente + os pads da cena, num clique.
- Fontes: arquivos do PC e Freesound (CC0 por padrão, créditos guardados).

### Fase 6: App redondo pra outros mestres
- ✅ O app sobe o backend sozinho (sidecar do Tauri): um programa só pra abrir, sem terminal (v0.5.3, 03/11/2026). Falta: Mac Intel, abrir mais rápido, yt-dlp que se atualiza.
- Ícone na bandeja, iniciar com o sistema, atualização automática.
- Instaladores assinados (some o aviso "o Windows protegeu o computador").
- ✅ Repositório público e licença GPL-3.0 (01/11/2026).
- Guia de instalação simples: baixar, abrir, conectar o Discord.

## Sempre em andamento
- **Acervo:** classificar as 37 faixas "não classificado", trilhas de taverna
  de verdade, completar Dark Souls, franquias novas (skill `chips`).
- **Plumagens:** por enquanto todas usam a arte do Frederico (pedido do
  Marcelo). Arte própria das outras quatro é opcional: mesmo prompt do
  Frederico no Gemini, recorte com `frontend/scripts/recortar_ave.py`.
- **Pendências antigas:** loop da fila inteira, remover item pelo
  chat, colar playlist do YouTube, títulos com "volta"/"próxima" virando comando.

## Arrumação da casa (07/11/2026)
Revisão geral do código e da arquitetura. A **etapa A** (v0.5.5):
- ✅ Segurança: o Porteiro (`api/porteiro.py`). Antes, qualquer site aberto
  no navegador conseguia reescrever o acervo ou tirar o bot da call.
- ✅ Convite do bot e Developer Portal abrem no app (`POST /abrir`).
- ✅ Versão num comando só (`scripts/versao.py`) e conferida no GitHub.
- ✅ Documentação em dia; `main` como branch principal; workflow em
  qualquer branch `claude/**`.

A arquitetura nova (aprovada em 07/11/2026) está em `docs/ARQUITETURA.md`:
- ✅ **Etapa B1** (v0.6.0): a estrutura nova de pastas (as regras viraram
  `backend/freddy/nucleo/`, o acervo foi pra `acervo/` na raiz, rotas
  divididas, CSS por tela); o yt-dlp do app se atualiza sozinho; o painel
  espera o backend que o app ligou; o GitHub liga o backend empacotado antes
  de virar app.
- ⬜ **B2:** Sala, relógio único, saídas plugáveis, Mesa com camadas, próxima
  música procurada antes, fila salva.
- ⬜ **C:** mic virtual. ⬜ **D:** um cérebro só pro chat.

## Decisões tomadas
- **Ordem dos próximos passos:** soundboard e arquivos do PC primeiro, depois
  camadas e cenas, depois tocador geral (qualquer link, álbum, rádio); o
  catálogo cresce em qualidade, não em quantidade. Ver "Próximos passos".
  (09/12/2026)
- **Um backend só:** o painel não existe sem o Freddy e exige a mesma
  versão; acabou o modo navegador. (09/12/2026)
- **Backend em TypeScript:** o backend inteiro sai do Python e vira TypeScript
  (Node), usando o mesmo código de fila, pedido e busca do painel. Até a
  troca terminar, os dois convivem. (07/12/2026)
- **O Freddy é o áudio do Nattyverso.** A Natty não toca mais nada e não
  precisa mudar: o módulo de música que veio de lá é do Freddy agora e não
  fica em sincronia com a natty-bot. (31/10/2026)
- **Bot:** um Freddy compartilhado pelos mestres, rodando num PC de casa (Fase 3). (31/10/2026)
- **Sistemas:** Linux e Windows são prioridade; Mac depois. (31/10/2026)
- **Quem toca:** o backend toca o som ele mesmo (não o navegador), num formato
  único que serve à caixa de som, ao Discord e ao mixer. (31/10/2026)
- **Faixa aprendida:** vai pra um arquivo na pasta do mestre, não direto pro
  `musicas.json`; um script promove pro acervo oficial. (31/10/2026)
- ~~**Sem o Freddy ligado:** o painel continua tocando sozinho pelo navegador. (31/10/2026)~~ Trocada em 09/12/2026: o painel só existe com o Freddy, da mesma versão.

## Licença
- **GPL-3.0** (01/11/2026): o Freddy é open source por natureza. Permite usar
  código do Kenku FM (também GPL-3.0) com crédito, e quem fizer algo em cima
  do Freddy também tem que abrir o código. Não impede ganhar dinheiro no
  futuro (vender o app pronto, doações, suporte); só impede fechar o código.

## Decisões em aberto
- **Nome:** o Marcelo quer **Fredify** (07/11/2026); a auditoria confere marca e
  nomes parecidos antes de trocar nos arquivos.
