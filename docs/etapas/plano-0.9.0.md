# Plano da v0.9.0: a mesa do mestre

Escrito em 19/12/2026. Situação: **esperando o "pode ir" do Marcelo**.

## O que a 0.9.0 entrega

Tudo isto sai junto, numa versão só:

1. Nenhum emoji no painel, no chat e no Discord.
2. Sete temas: o Frederico e seis aves brasileiras.
3. Modo Mesa (só o que cabe na sessão) e modo Livre (tudo).
4. Filtros que começam pela cena.
5. Adicionar várias músicas de uma vez.
6. Álbuns e coleções, com anotações por trecho da música.

Cenas, soundboard e camadas vêm depois, mas os dados já nascem prontos pra eles.

## 1. Modo Mesa e modo Livre

Um botão de duas posições no topo, sempre visível. Vale pro chat, pra tela de músicas e pro bot do Discord. O Freddy começa em **Mesa** e lembra a última escolha.

| Você pede | Modo Mesa | Modo Livre |
|---|---|---|
| "toca música triste" | só trilha, clássica e ambiente | tudo, inclusive sertanejo e pagode |
| "toca sertanejo" | não toca; oferece trocar pro Livre | toca |
| "toca Iron Man" (pelo nome) | avisa que está fora do modo Mesa e oferece tocar só essa | toca |
| algo que não está no acervo | mostra o que achou no YouTube e espera você confirmar | toca direto, como hoje |

**A regra do modo Mesa.** A música entra se:

- é trilha sonora, clássica ou ambiente;
- não é trilha de novela;
- tem alguma cena de RPG marcada ou é instrumental;
- não tem letra cantada. Coral pode. Um botão "aceitar canto" libera as outras.

Músicas que você mesmo ensinou ao Freddy sempre entram.

**Medido no catálogo:** hoje 440 músicas têm a marca "triste". Sem contar o filtro de canto, 315 passam na regra e 125 ficam de fora. No total, o modo Mesa fica com cerca de 4.880 das 10.062 músicas.

## 2. Filtros

1. **O que está acontecendo?** Combate, Chefe, Perseguição, Taverna, Cidade, Viagem, Exploração, Masmorra, Mistério, Terror, Ritual, Corte, Vilão, Drama, Humor, Descanso, Abertura, Final.
2. **Refinar:** clima, lugar, energia (calma, média, intensa) e canto.
3. **De onde:** campo de busca por jogo, filme, anime ou artista.

- Cada opção mostra quantas músicas sobram. Opção que daria zero fica apagada.
- Os filtros ligados ficam no topo, cada um com um X, e há um "Limpar tudo".
- Dentro do mesmo grupo soma (Combate ou Chefe); entre grupos restringe (Combate e floresta).
- No modo Livre, a primeira pergunta troca pra gêneros e ocasiões (festa, estudar, treino).

## 3. Várias de uma vez

- **Marcar na lista:** caixa em cada música, Shift pega o intervalo, "marcar todas do filtro". Uma barra embaixo manda pra fila, playlist, álbum ou coleção.
- **Colar links:** um por linha, ou o link de uma playlist do YouTube. O Freddy mostra título, duração, repetidas e links com erro antes de salvar.
- **A fila passa de 50 pra 500 músicas**, o limite que o backend já aceita por pedido.

## 4. Álbuns, coleções e anotações

| Nome | O que é | Exemplo |
|---|---|---|
| **Playlist** | músicas em ordem, como já existe | "Sessão 12" |
| **Álbum** | músicas de uma obra, em ordem; nasce pronto do catálogo ou você monta | "Hollow Knight" |
| **Coleção** | uma pasta com álbuns, playlists e músicas soltas | "Campanha do Lich" |

**Anotações por trecho.** Cada música guardada pode ter uma nota geral e várias marcas de tempo:

> 0:00 entrada calma, descrever a sala
> 1:32 o lich aparece
> 2:40 começa o combate

- Com a música tocando, "Marcar aqui" pega o tempo atual e você só escreve.
- Clicar na marca pula pra aquele ponto.
- A nota pertence à playlist, ao álbum ou à coleção. A mesma música pode ter notas diferentes em duas campanhas.
- **Ligação com o soundboard:** cada marca tem identificador próprio. No futuro, um botão poderá tocar daquele ponto, e uma marca poderá disparar um efeito.

## 5. Temas

O Frederico continua padrão. Lutino, Cinza, Canela e Cara-branca saem; quem usava uma delas passa pro tema novo mais parecido.

| Tema | Fundo | Painel | Texto | Botão | Destaque |
|---|---|---|---|---|---|
| **Frederico** (claro) | `#f5f5f7` | `#ffffff` | `#1e1e23` | `#bf4a62` | `#a43b52` |
| **Ararajuba** (claro) | `#fbf8e6` | `#fffef7` | `#23260f` | `#f2c200` | `#2f6b2a` |
| **Guará** (claro) | `#fdf3f0` | `#ffffff` | `#2b1512` | `#d63a22` | `#b02a15` |
| **Arara-azul** (escuro) | `#0b1638` | `#13224f` | `#eaf0ff` | `#f5c518` | `#f7d04a` |
| **Tucano-toco** (escuro) | `#121212` | `#1d1d1d` | `#f5f3ee` | `#f58220` | `#ff9d47` |
| **Uirapuru** (escuro) | `#17100e` | `#241917` | `#f8ece6` | `#d8341f` | `#ff8066` |
| **Harpia** (escuro) | `#1b1e22` | `#262a30` | `#eef0f2` | `#c9ced6` | `#d9dde3` |

O contraste de texto, destaque e botão foi calculado: todos passam de 4,5, o mínimo recomendado pra leitura. A ilustração de cada ave entra depois; até lá, o Frederico aparece em todos.

## 6. Onde vamos mexer

A regra fica num lugar só e serve pro painel e pro Discord, como manda o `AGENTS.md`.

| Parte | Arquivos | Mudança |
|---|---|---|
| Regra do modo Mesa | `frontend/src/navegador/imersao.ts` (novo) | decide se a música cabe na mesa |
| Filtro | `frontend/src/navegador/filtro.ts` (novo) | aplica os filtros e conta as opções |
| Dados da música | `comum/tipos.ts`, `backend/src/catalogo/servico.ts` | a tela passa a receber cena, lugar, energia, voz, ano e gênero |
| Pedido em português | `catalogo/consulta.ts`, `conversa/cerebro.ts`, `modos/chat/conversa.ts` | respeita Mesa ou Livre, inclusive no YouTube |
| Modo escolhido | `preferencias.json`, rota em `api/rotas/` | o Discord e o painel usam o mesmo |
| Tela de músicas | `modos/playlist/PainelAcervo.tsx` | filtros novos, seleção múltipla |
| Colar links | `api/rotas/youtube.ts`, `audio/fontes/ytdlp.ts` | lê vários links e playlists |
| Fila | `motor/tipos.ts` | limite de 500 |
| Listas e notas | `dados/playlists.ts`, `dados/colecoes.ts` (novo), `estado/playlists.ts` | álbum, coleção e marcas de tempo |
| Temas | `estilo/temas.css`, `estado/temas.ts`, `index.html` | sete temas |
| Emojis | chat, narrador, janelas e bot | saem; a tela usa `Icone.tsx` |

**Suas playlists não se perdem.** Os campos novos são opcionais, então as atuais continuam abrindo. Antes da primeira gravação no formato novo, o Freddy guarda uma cópia do `playlists.json`.

## 7. Roadmap de commits

São 15 commits: quatro na primeira entrega, três em cada uma das outras três e dois pra fechar. Cada um deixa o Freddy funcionando e pode ser desfeito sem mexer nas entregas anteriores.

### Entrega 1: Cara nova

| Commit | O que muda | Como conferimos |
|---|---|---|
| **1.1** | Tirar os emojis do painel, do chat e do Discord | teste que falha se um emoji voltar |
| **1.2** | Pôr os seis temas de aves e aposentar as plumagens antigas | contraste mínimo de 4,5; tema antigo vira um novo |
| **1.3** | Arrumar o seletor de temas e os ícones que entraram no lugar dos emojis | conferência na tela, grande e em 400 px |
| **1.4** | Menu do botão direito, como o menu rápido do KOFstation | cada ação testada; caixas de texto mantêm o menu de colar |

**Pronto quando:** nenhum emoji sobra e os sete temas estão legíveis.

### Entrega 2: Modo Mesa e filtros

| Commit | O que muda | Como conferimos |
|---|---|---|
| **2.1** | Levar cena, lugar, energia e voz até a tela, com a regra do modo Mesa e do filtro | "triste" sem sertanejo, novela nem letra cantada; contagens certas |
| **2.2** | Ligar Mesa e Livre no chat e no Discord | os dois dão a mesma resposta; YouTube só com confirmação no Mesa |
| **2.3** | Fazer a tela de filtros por cena | masmorra + caverna sem digitar; resposta em até 100 ms |

**Pronto quando:** "toca música triste" não quebra a imersão.

### Entrega 3: Várias de uma vez

| Commit | O que muda | Como conferimos |
|---|---|---|
| **3.1** | Aumentar a fila de 50 pra 500 músicas | álbum de 120 cabe; fila cheia avisa |
| **3.2** | Marcar várias na lista e mandar pra fila ou playlist | Shift pega o intervalo; "marcar todas" respeita o filtro |
| **3.3** | Colar vários links ou uma playlist do YouTube | 20 links com um quebrado e um repetido: entram 18 |

**Pronto quando:** você cola 20 links e guarda tudo junto.

### Entrega 4: Álbuns, coleções e anotações

| Commit | O que muda | Como conferimos |
|---|---|---|
| **4.1** | Guardar álbuns e coleções, com cópia de segurança das playlists | playlist antiga abre igual |
| **4.2** | Fazer a tela de álbuns e coleções, com envio das músicas marcadas | apagar a coleção não apaga as playlists |
| **4.3** | Pôr anotações por trecho da música | a nota sobrevive a fechar e abrir; a marca pula pro segundo certo |

**Pronto quando:** a "Campanha do Lich" está montada e anotada.

### Entrega 5: Fechar a 0.9.0

| Commit | O que muda | Como conferimos |
|---|---|---|
| **5.1** | Acertar o que o Marcelo achou nos testes | cada defeito ganha um teste |
| **5.2** | Atualizar a versão e a documentação | tudo na 0.9.0; todos os testes passam |

**Pronto quando:** você deu o "aprovado".

### Como andamos

- **A cada commit:** rodo os testes automáticos e os novos daquele commit.
- **No fim de cada entrega:** confiro na tela e você testa. Só então começa a próxima.
- **Se você achar um defeito:** a correção entra antes de seguir, em commit próprio se o original já tiver sido enviado.
- **Branch:** `dev/0.9.0`. Enviar pra lá guarda uma cópia no GitHub **sem** gerar instalador, porque o GitHub só compila `claude/**` e `codex/**`.
- **No fim:** com o seu "aprovado", vai pro `claude/v0.9.0`, o GitHub monta os instaladores, e o `main` é atualizado.

## 8. Como vamos saber que funcionou

Uma entrega só é dada como pronta depois das quatro etapas:

1. **Testes automáticos:** os do painel e do backend, tipos, build e versão.
2. **Testes novos da entrega**, da tabela abaixo.
3. **Na tela:** abrir o painel de verdade, fazer o pedido e conferir o texto que aparece. Sem som nas suas caixas.
4. **Você testa** com o roteiro, e só então começa a próxima.

| Entrega | O teste automático cobra |
|---|---|
| 1 | nenhum emoji no código das telas e das respostas; contraste mínimo de 4,5 em cada tema; tema antigo vira um novo |
| 2 | "triste" no Mesa nunca traz sertanejo, pagode, novela ou letra cantada; no Livre traz; painel e Discord dão a mesma resposta; a contagem bate com a lista |
| 3 | 20 links com um quebrado e um repetido: entram 18 e o resumo explica os outros 2; álbum de 120 cabe na fila |
| 4 | playlist antiga abre igual; nota sobrevive a fechar e abrir; a marca pula pro segundo certo; apagar a coleção não apaga as playlists |

### Roteiro do Marcelo

- [ ] Trocar pelos sete temas e ler tudo sem esforço.
- [ ] No Mesa, pedir "toca música triste" cinco vezes: nada quebra a imersão.
- [ ] No Livre, pedir "toca sertanejo": toca.
- [ ] Achar uma música de masmorra em caverna sem digitar.
- [ ] Marcar dez músicas e mandar pra uma coleção.
- [ ] Colar uma playlist do YouTube.
- [ ] Pôr uma nota em 1:32, fechar o Freddy, abrir e clicar nela.
- [ ] Repetir o "toca música triste" pelo Discord, na call.

**Testes que o Marcelo vai passar:** entram aqui, na entrega certa, antes de ela começar.

## 9. O que pode dar errado

| Risco | Como evitamos |
|---|---|
| Música com marcação errada fura o modo Mesa | botão "não cabe na mesa" na música; a correção fica guardada |
| Filtro lento com 10 mil músicas | medir na tela; meta de resposta em até 100 ms |
| Playlist grande do YouTube demora | mostrar andamento, permitir cancelar, até 200 por vez |
| PC com pouca memória faz teste estourar o tempo | repetir sozinho antes de chamar de defeito |

## 10. Depois da 0.9.0

| Versão | O que entra |
|---|---|
| **0.10.0 Cenas** | filtro, playlist, álbum ou marca de tempo vira botão com nome |
| **0.11.0 Soundboard** | efeitos e arquivos do PC, com atalhos de teclado |
| **0.12.0 Camadas** | a cena junta música, ambiente e efeitos, com transição suave |
| **Depois** | atualização automática, ilustrações das aves, microfone virtual |
