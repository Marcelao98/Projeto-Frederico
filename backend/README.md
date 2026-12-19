# Backend do Freddy

TypeScript, rodando no Node (22 ou mais novo):

- **`src/`**: o Freddy (`npm run freddy`, ou dentro do app instalado).
  Servidor local (HTTP + WebSocket, sem framework) que o painel usa pelo
  `MotorRemoto`: a fila mora aqui, o som sai daqui (yt-dlp + FFmpeg + caixa
  de som), e o acervo, o catálogo e as playlists também. Inclui o bot do
  Discord (`src/integracoes/discord/`, guia em [`docs/discord.md`](../docs/discord.md)).
- **`ferramentas/`**: o que roda pelo terminal: manutenção do acervo e do
  catálogo, e a montagem do backend que vai dentro do app.

O acervo mora fora daqui, em `acervo/` na raiz: o painel lê os mesmos arquivos.
As regras de pedido, busca e fila são **o código do painel**
(`frontend/src/navegador/`, `comum/`, `motor/`), lido daqui pelo alias
`@painel`: não existe cópia pra manter igual.

## Usar (sem programar)

Baixe o app nas Releases e abra: ele traz este backend e liga sozinho, sem
terminal e sem instalar nada. O log fica em `freddy.log`, na pasta do Freddy
(abaixo).

## Ligar pelo código (pra desenvolver)

### Fedora

```bash
sudo dnf install nodejs ffmpeg-free   # uma vez (quem já tem o ffmpeg do RPM Fusion, pula o ffmpeg-free)
~/Projeto-Frederico/freddy.sh
```

O `freddy.sh` (na raiz do repositório) faz tudo na ordem certa: instala as
dependências na primeira vez (e quando o `package-lock.json` muda), liga o
backend, espera ele responder e só então abre o app. Ctrl+C desliga tudo.
`freddy.sh --sem-som` finge que toca.

O `ffmpeg-free` do Fedora basta: o Freddy pede áudio Opus ao YouTube, que
ele toca sem o RPM Fusion. O yt-dlp o Freddy baixa sozinho (do GitHub
oficial, com SHA-256 conferido).

### Windows (só pra desenvolver; pra usar, é o app)

Instale o Node 22+ (nodejs.org) e o FFmpeg (`winget install ffmpeg`).
Depois, no PowerShell:

```powershell
cd backend
npm ci
npm run freddy
```

### Usando

Com o Freddy ligado, abra o painel (o app instalado ou `npm run dev`). Ele
acha o Freddy sozinho (espera uns 3 s, caso ele esteja acabando de ligar) e
mostra **"Este computador · pelo Freddy"** na barra lateral. Desligado, o
painel toca pelo navegador como antes; se o Freddy ligar depois, aparece
"O Freddy ligou. Usar ele?". Clicar na linha "Este computador" alterna
entre os dois.

```
npm run freddy                     toca na caixa de som
npm run freddy -- --sem-som        finge que toca (testar o painel sem som nem internet)
npm run freddy -- --porta 47900    outra porta (o painel procura na 47824)
npm run freddy -- -v               mostra mais coisa no terminal
```

Playlists e faixas aprendidas ficam em `~/.local/share/Freddy/` (Linux) ou
`%APPDATA%\Freddy\` (Windows). `FREDDY_PASTA` ou `--pasta` trocam o lugar.

## Como o Freddy está organizado

```
src/
├── principal.ts       a entrada: npm run freddy
├── config.ts          porta (47824), pastas, PASTA_ACERVO, quem pode conectar
├── conversa/
│   └── cerebro.ts     "@Freddy toca…" → o mesmo motor do painel → resposta
├── salas/
│   ├── motor.ts       o motor do backend: o MotorLocal do painel, com o reprodutor daqui
│   └── casos_contrato.json   casos rodados pelos testes dos DOIS lados
├── audio/
│   ├── pcm.ts         o formato: 48 kHz, estéreo, 16 bits, quadros de 20 ms (o do Discord)
│   ├── mesa.ts        onde o som é montado (um relógio só: o Discord ou a caixa)
│   ├── reprodutorMesa.ts   o Reprodutor de verdade; reprodutorFalso.ts pros testes
│   ├── fontes/        youtube.ts, ytdlp.ts (o yt-dlp oficial, que se atualiza), ffmpeg.ts, assobio.ts
│   └── saidas/        caixa.ts (a caixa de som), discord.ts (a call), muda.ts
├── integracoes/discord/
│   ├── bot.ts         conecta, lista canais, entra na call, ouve "@Freddy"
│   └── voz.ts         a call (com a criptografia DAVE), atrás da interface Voz
├── catalogo/          o banco do Fredify: compilar.ts, consulta.ts, servico.ts;
│                      bloco.ts, importar.ts e ost.ts enchem os CSV
├── dados/
│   ├── acervo.ts      o acervo + ajustes.json + aprendidas.json (do mestre)
│   ├── acervoOficial.ts, manutencao.ts   ler/formatar/mexer no acervo/musicas.json
│   ├── planilha.ts    o acervo em CSV, ida e volta
│   ├── playlists.ts   playlists.json
│   ├── segredos.ts    o token do bot (discord.json, só o dono lê)
│   └── arquivos.ts    gravar sem corromper
└── api/
    ├── servidor.ts    monta as peças e liga as rotas
    ├── porteiro.ts    só o painel entra
    ├── canal.ts       o canal de tempo real (/ws)
    ├── protocolo.ts   as mensagens do /ws (validadas)
    ├── paineis.ts     os painéis conectados (todos veem a mesma fila)
    └── rotas/         sistema, acervo, catalogo, mesa, playlists, colecoes, youtube, discord

ferramentas/
├── acervo.ts          npm run acervo -- extrair | mesclar | categorizar | promover
├── catalogo-bloco.ts  npm run catalogo-bloco: confere os blocos e põe no catálogo
├── catalogo-ost.ts    npm run catalogo-ost -- status | extrair | mostrar | marcar | importar | links
└── empacotar.mjs      npm run empacotar: monta o backend que vai dentro do app (dist/)
```

**Regras:** a lógica (pedido, busca, fila, motor) não sabe de rede nem de
som, e é testada com o reprodutor falso. `api/` e `integracoes/` só traduzem
(HTTP/WebSocket, Discord) pro motor e pra `conversa/`. Comando novo no motor
= `Comandos` em `frontend/src/motor/tipos.ts`, o `MotorLocal`, a validação
em `api/protocolo.ts` e um caso em `casos_contrato.json`. O som sai do mesmo
fio que atende o painel: nada pesado pode rodar nele (o catálogo é compilado
em outro processo). O desenho inteiro: [`docs/ARQUITETURA.md`](../docs/ARQUITETURA.md).

## A API (porta 47824, só neste computador)

| Rota | Para quê |
|---|---|
| `GET /saude` | o painel descobre se o Freddy está ligado (e a versão do yt-dlp) |
| `POST /abrir` | `{url}`: abre no navegador do sistema (só Discord e o GitHub do Freddy) |
| `GET /diagnostico` | o que está indo pra call (Discord) |
| `WS /ws` | o motor: comandos, estado, progresso e eventos (ver `api/protocolo.ts`) |
| `GET /acervo` | `{musicas, vocabulario}`: o acervo + os ajustes e as faixas aprendidas |
| `POST /acervo/faixas` | `{titulo, link, temas}`: ensina faixa nova ("era essa?") |
| `PATCH /acervo/faixas/{id}` | `{nome?, temas?, comentario?}`: corrige uma faixa (categorias recalculadas) |
| `GET /acervo/planilha` | o acervo em CSV (`;`, com acentos certos pro Excel) |
| `POST /acervo/planilha/salvar` | salva o CSV na pasta Downloads (o jeito que funciona no app) |
| `POST /acervo/planilha?aplicar=` | manda o CSV editado: sem `aplicar`, só o resumo do que muda |
| `GET /playlists`, `PUT /playlists/{id}`, `DELETE /playlists/{id}` | playlists e álbuns salvos, com anotações |
| `GET /colecoes`, `PUT /colecoes/{id}`, `DELETE /colecoes/{id}` | coleções (pastas de playlists, álbuns e músicas) |
| `GET /mesa`, `PUT /mesa`, `PUT /mesa/musicas/{id}` | modo Mesa ou Livre, a regra da Mesa e a correção de uma música |
| `GET /filtros`, `PUT /filtros/{id}`, `DELETE /filtros/{id}` | filtros salvos |
| `POST /acervo/temas` | põe e tira temas de várias músicas |
| `POST /youtube/lote` | lê vários links ou uma playlist do YouTube |
| `GET /discord`, `PUT/DELETE /discord/token`, `POST /discord/religar` | o bot: situação, servidores e canais; guardar/esquecer o token |
| `POST /discord/entrar`, `POST /discord/sair`, `PUT /discord/ouvir-aqui` | entrar na call, sair, ouvir a call na caixa |
| `GET /youtube/info?link=` | título e duração de um link |
| `POST /youtube/buscar` | `{texto}`: busca livre no YouTube |

O servidor só escuta `127.0.0.1`, e o **Porteiro** (`api/porteiro.ts`)
confere todo pedido, HTTP e WebSocket: o endereço tem que ser
`127.0.0.1:<porta>` ou `localhost:<porta>` (contra "DNS rebinding") e, se
veio de navegador, a origem tem que ser o painel (`config.ts`). Um site
qualquer aberto no navegador não consegue mexer no Freddy. Programas locais
(sem origem, como o `curl`) passam.

## O acervo

`acervo/` na raiz do repositório (`musicas.json` + `vocabulario.json`) é a
fonte única: o backend acha por `PASTA_ACERVO` (`config.ts`) e o painel
importa os mesmos JSON (alias `@acervo` em `frontend/vite.config.ts`). No
app instalado, o acervo vai junto do backend. Pra acrescentar uma franquia:
a skill `chips`.

O que o mestre muda fica na pasta dele (quem baixou o app não tem o
repositório):
- `ajustes.json`: correções nas faixas do acervo (nome, temas, comentário),
  feitas pelo chat (`temas`, `revisar`), pelo modo Acervo ou pela planilha.
  Só guarda o que difere do acervo oficial; voltar ao original apaga o ajuste.
- `aprendidas.json`: faixas novas ("era essa?" ou linha nova na planilha).

As categorias sempre saem dos temas (`acervo/vocabulario.json`). Pra levar tudo pro
acervo oficial (e os outros mestres ganharem junto na próxima versão):

```bash
npm run acervo -- promover --so-mostrar   # ver o que tem
npm run acervo -- promover                # levar, e revisar o git diff
```

## Testes

Todos os comandos rodam **de dentro de `backend/`**:

```bash
npm run typecheck && npm test   # tudo (sem internet nem caixa de som)
```

Os testes de áudio geram um tom com o FFmpeg (pulam se ele não estiver
instalado). O GitHub roda tudo isso e mais dois: o `MotorRemoto` do painel
falando com `npm run freddy -- --teste` pela rede, e o backend montado pro
app (`npm run empacotar`) ligado de verdade.

## Discord

Criar o bot, usar e como funciona (inclusive o que veio do Kenku FM):
[`docs/discord.md`](../docs/discord.md).
