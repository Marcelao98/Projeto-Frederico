---
name: chips
description: Adiciona uma franquia (playlist do YouTube) ao acervo do Freddy (acervo/musicas.json) — extrai, tagueia os temas de cada faixa, mescla no musicas.json e testa. Usar quando pedirem pra colocar trilha de um jogo/anime/filme novo no Freddy, ou pra classificar faixas "não classificado" que já estão no acervo.
---

# chips — nova franquia no acervo do Freddy

Pipeline em quatro passos. **Todos os comandos rodam de dentro de `backend/`**
(`cd backend`); os caminhos abaixo são relativos a ela. Uma franquia = um arquivo de staging = um
pipeline; não misturar franquias no mesmo staging. `staging/` está no
`.gitignore` — só o `acervo/musicas.json` vai pro commit.

## 1. Extrair

```
npm run acervo -- extrair "<url da playlist>" \
    --origem-nome "Hollow Knight" --origem-tipo jogo \
    --saida staging/hollow_knight.json
```

- Na primeira vez, `npm ci` (precisa do Node 22 ou mais novo).
- Aceita URL de playlist ou de vídeo com `&list=`. O yt-dlp é o do Freddy:
  ele baixa sozinho na pasta do mestre se ainda não tiver.
- Antes, confira que a playlist é a certa (abrir o link, ou, com o yt-dlp
  instalado: `yt-dlp --flat-playlist --print "%(playlist_title)s" -I 1 "<url>"`).
- A ferramenta limpa o título do YouTube ("<Jogo> OST - ", "01 ", "【Audio】",
  "(... Original Soundtrack)") e gera o `id` como `<origem>-<nome>` em slug.
  Confira os nomes no staging; ajuste à mão o que ficou estranho.
- Toda faixa sai com `"temas": ["não classificado"]`.

## 2. Tagueiar

Trocar `["não classificado"]` por **2 a 5 temas** por faixa.

- **Reusar o vocabulário existente**, nunca inventar sinônimo. Ver os temas
  em uso (com contagem):

  ```
  node -e "const c={};for(const m of require('../acervo/musicas.json').musicas)for(const t of m.temas)c[t]=(c[t]||0)+1;console.log(Object.entries(c).sort((a,b)=>b[1]-a[1]).map(([t,n])=>t+' '+n).join('\n'))"
  ```

  As categorias de busca (`triste`, `chefe`, `masmorra`...) saem dos temas
  via `acervo/vocabulario.json` — um tema que já está lá ou
  no dataset é o que faz a faixa aparecer nas buscas.
- **Contexto de jogo conta tanto quanto clima**: onde a faixa toca
  (`boss fight`, `hub`, `exploração`, `masmorra`, `cidade`, `menu`,
  `final`, `descanso`) é o que o mestre pede na mesa.
- `vocal` quando a faixa tem voz; `final` pra créditos/finais.
- **Nome não-óbvio → pesquisar** onde a faixa toca antes de tagueiar
  (wiki da franquia, lista de uso do OST). Sem fonte confiável, deixa
  `["não classificado"]` — tag chutada polui a busca mais que faixa sem tag.
- Pra conferir que nenhum tema é novo, compare contra o snippet acima
  (normalizando acento/maiúscula).
- `escopo`: quase sempre `"faixa_individual"`. `"album_completo"` só pra
  uma entrada única que representa o álbum inteiro (raro — a ideia do
  dataset é granularidade por faixa).
- `comentario_pessoal`: fica `""`. É a opinião do mestre sobre a faixa, não
  descrição gerada; só preencher se ele disser algo sobre aquela faixa.

## 3. Mesclar

```
npm run acervo -- mesclar staging/<franquia>.json --dry-run
npm run acervo -- mesclar staging/<franquia>.json
```

- O dry-run mostra quantas entram, quais são duplicadas e quais ficaram
  `não classificado`. Conferir a contagem antes de rodar de verdade.
- Duplicada = mesmo vídeo, mesmo `id`, ou mesmo nome na mesma origem (a
  faixa pode já estar no dataset com outro upload). Essas são puladas.
- As `categorias` das faixas novas são preenchidas pelo vocabulário. Se
  mexer no `vocabulario.json` depois, rodar `npm run acervo -- categorizar`.

## Reclassificar faixas "não classificado" que já estão no dataset

Não precisa do pipeline: editar o `temas` da faixa direto no
`musicas.json` (achar pelo `id` ou `nome`), com as mesmas regras do passo 2
(reusar vocabulário, sem fonte não chuta). Depois rodar
`npm run acervo -- categorizar` pra atualizar as categorias.

## 4. Testar e commitar

```
npm run typecheck && npm test
```

Commitar só o `musicas.json` (e as ferramentas, se mudaram). Antes, `git status`
pra confirmar que `.env` e `credentials.json` não estão staged. O Freddy
relê o acervo sozinho; no painel, é só recarregar (F5).

## No final

Fechar explicando em português o que entrou e por quê: quantas faixas por
franquia, as decisões de tagueamento (por que essa tag, de onde veio a
fonte) e, separado, a lista das que ficaram `não classificado` e o motivo.
Essas dependem da memória/opinião do mestre — wiki raramente documenta
clima faixa a faixa.
