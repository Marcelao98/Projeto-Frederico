# Arquitetura do Freddy

O som da mesa de RPG: o mestre pede música em português, o Freddy toca na
caixa de som ou na call do Discord, e tudo é controlado por um painel.

## As quatro ideias

1. **O backend é o Freddy; o resto é tela.** Toda decisão (a fila, o que
   tocar, entender um pedido) mora no backend. O painel, o Discord e, no
   futuro, um Stream Deck só mandam pedidos e mostram o resultado.
2. **Plugável nas pontas.** De onde vem o som (`audio/fontes/`), pra onde
   vai (`audio/saidas/`) e quem controla (`integracoes/`) são peças
   separadas: coisa nova entra como peça nova, sem mexer no meio.
3. **Uma sala é uma mesa de RPG tocando** (`salas/`): a fila e o som dela.
   Hoje existe uma; na Fase 3, uma por servidor do Discord.
4. **Contratos conferidos por máquina.** O contrato do motor roda nos dois
   lados (`casos_contrato.json`); o Porteiro tem os ataques como teste; a
   versão é conferida no GitHub; o backend empacotado é ligado de verdade
   antes de virar app.

## O desenho

```
┌──────────────── App Freddy (um instalador) ─────────────────┐
│ Casca Tauri (Rust, frontend/src-tauri/): a janela; liga e   │
│   desliga o backend sozinho (sidecar)                       │
│                                                             │
│ Painel (React, frontend/src/): só tela                      │
│        │  WebSocket /ws (o motor) + REST (acervo, playlists,│
│        │  Discord, planilha)                                │
│        ▼                                                    │
│ Backend (TypeScript no Node, backend/src/, vai no app)      │
│   api/           o Porteiro + rotas por assunto + /ws       │
│   conversa/      o cérebro do chat                          │
│   salas/         a fila e os comandos (o motor)             │
│   audio/         fontes → Mesa → saídas                     │
│   integracoes/   o bot do Discord                           │
│   catalogo/      o banco do Fredify                         │
│   dados/         acervo, playlists, planilha, token         │
└─────────────────────────────────────────────────────────────┘
        acervo/  (raiz): musicas.json + vocabulario.json, lidos pelos dois lados
```

## Pastas

```
acervo/                     o acervo oficial (fonte única; painel: alias @acervo)
├── musicas.json, vocabulario.json
└── tracklists/

backend/
├── src/
│   ├── principal.ts        a entrada (npm run freddy)
│   ├── config.ts           porta, pastas, PASTA_ACERVO, origens permitidas
│   ├── conversa/           o cérebro do chat (hoje: o Discord)
│   ├── salas/              o motor do backend e o contrato (casos_contrato.json)
│   ├── audio/
│   │   ├── pcm.ts          o formato: 20 ms, 48 kHz, estéreo, 16 bits
│   │   ├── mesa.ts         onde o som é montado (o relógio e a cópia)
│   │   ├── reprodutor*.ts  quem manda a Mesa tocar (o de verdade e o falso)
│   │   ├── fontes/         youtube.ts, ytdlp.ts (se atualiza), ffmpeg.ts, assobio.ts
│   │   └── saidas/         caixa.ts, discord.ts, muda.ts
│   ├── integracoes/discord/  o bot (bot.ts) e a call (voz.ts)
│   ├── catalogo/           o banco do Fredify: compilar, consulta, servico (+ bloco, importar, ost)
│   ├── dados/              acervo (+ ajustes e aprendidas do mestre), acervoOficial,
│   │                       manutencao, playlists, guardados (coleções), mesa, planilha,
│   │                       segredos, arquivos
│   └── api/                servidor.ts (monta), porteiro.ts, canal.ts (/ws), rotas/
└── ferramentas/            pelo terminal: acervo.ts, catalogo-bloco.ts, catalogo-ost.ts
                            e empacotar.mjs (monta o backend que vai no app)

frontend/
├── src/
│   ├── api/                falar com o Freddy: freddy.ts (REST), motorRemoto.ts (/ws)
│   ├── motor/              o contrato do motor (tipos, contexto do React, casos)
│   ├── estado/             o que a tela guarda: acervo, playlists, temas, preferências
│   ├── modos/              uma pasta por tela (chat, playlist, acervo, colecoes, mixer), cada uma com seu .css
│   ├── componentes/        barra do player, calopsita, janela do Discord...
│   ├── comum/              tipos, texto, links do YouTube
│   ├── navegador/          o MotorLocal, o pedido, a busca, o modo Mesa, os filtros e as notas
│   │                       e também a lógica que o backend usa (alias @painel)
│   └── estilo/             base.css, temas.css (um por ave), telas-menores.css
└── src-tauri/              a casca em Rust

docs/                       ARQUITETURA.md (este), discord.md
scripts/versao.py           a versão nos 7 arquivos de uma vez
freddy.sh                   pra desenvolver: backend + app na ordem certa
```

## Regras que seguram isso de pé

- **Comando novo do motor** = `Comandos` (frontend/src/motor/tipos.ts) + o
  `MotorLocal` (frontend/src/navegador/, que o backend também usa) + a
  validação (api/protocolo.ts) + um caso em `salas/casos_contrato.json`.
- **A lógica é uma só, e é a do painel:** pedido, busca, fila e motor moram
  em `frontend/src/navegador/`, `comum/` e `motor/`, sem rede, som ou
  Discord; o backend lê pelo alias `@painel`. `conversa/` usa isso e o
  motor, sem discord.js; `integracoes/discord/` só traduz.
- **Nada pesado no fio do som:** o backend é um processo de um fio só, e o
  som sai dele (a caixa aguenta 200 ms). Trabalho pesado (compilar o
  catálogo) vai pra outro processo.
- **Rota nova** mora em `api/rotas/<assunto>.ts` e recebe as peças do `servidor.ts`.
  O Porteiro já protege.
- **Dados do mestre** só na pasta dele (`~/.local/share/Freddy`,
  `%APPDATA%\Freddy`), nunca no git. As categorias sempre saem dos temas.
- **Um relógio só:** uma saída manda no ritmo da Mesa (o Discord, se ele
  estiver tocando; senão a caixa) e as outras tocam a cópia.
- **Um backend só:** o painel não abre sem o Freddy e exige que ele seja da
  mesma versão (v0.8.1). Não existe mais modo navegador.

## Etapas

| Etapa | O que entra | Situação |
|---|---|---|
| A | segurança (Porteiro), docs, versão num comando, `main` | ✅ v0.5.5 |
| B1 | esta estrutura; o yt-dlp que se atualiza; o painel espera o backend; teste do backend empacotado | ✅ v0.6.0 |
| B2 | Sala (fila + Mesa + saídas), relógio único e saídas plugáveis, Mesa com camadas, procurar a próxima música antes, fila salva ao fechar, avisos internos (eventos). Pedido completo: `docs/etapas/B2.md` | próxima |
| C | mic virtual (mais uma saída) | |
| D | um cérebro só: o chat do painel no backend | |
| depois | mixer e soundboard (camadas) ou vários mestres (salas) | |

### Decisões

- **Backend em TypeScript (dez/2026, v0.8.0):** era Python; virou TypeScript
  no Node pra ser uma linguagem só com o painel. A lógica de pedido, busca e
  fila deixou de existir em dobro (o backend usa a do painel) e os testes do
  contrato rodam o mesmo código dos dois lados.
- **No app vai o Node inteiro + o backend numa pasta** (`npm run empacotar`
  → `backend/dist/`: um `freddy.mjs`, as bibliotecas, o acervo). O Node é o
  sidecar do Tauri; o GitHub liga esse backend de verdade antes de montar o
  instalador.
- **yt-dlp: o programa oficial, chamado por fora**, baixado do GitHub
  oficial com SHA-256 conferido e atualizado uma vez por dia (o novo só
  entra no próximo ligar).
- **Mac fica de lado** (Linux e Windows primeiro). Mac Intel não tem backend.

## O catálogo (o banco do Fredify), desde a 0.7.0

```
acervo/catalogo/*.csv  ──npm run empacotar──▶  catalogo.db dentro do app (o Freddy só abre)
                       ──do código, ao ligar──▶  <pasta do mestre>/catalogo.db
                              src/catalogo/servico.ts (em outro processo)
                                        │
pedido ("pagode anos 90 pro churrasco") ▼
painel (chat) ──POST /catalogo/buscar──▶ consulta.ts entende ──▶ músicas {titulo, link, faixaId}
Discord (conversa/cerebro.ts) ─────────▶   (o link é a melhor fonte viva: fontes.csv)
```

Ordem de quem responde um pedido de música: **catálogo → acervo antigo
(`musicas.json` + o que a mesa ensinou) → busca livre no YouTube**. O catálogo
só responde quando entende o pedido inteiro; palavra que ele não conhece
devolve o pedido pros outros dois. Se os CSV estiverem com erro, o Freddy
liga do mesmo jeito, sem catálogo (`GET /catalogo` diz o motivo).

Música e link são coisas separadas no catálogo (`musicas.csv` × `fontes.csv`,
com `oficial` 1/0). O que ainda falta desse desenho está no ROADMAP ("Etapa 4").
