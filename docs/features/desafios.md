# Feature: Desafios

## Visão geral (sem jargão)

É o "cartão de fidelidade gamificado" da comunidade: uma vez por edição (normalmente mensal), a gestora monta um desafio com categorias de itens (ex.: "Alimentação" → "Beber 2L de água"), cada item vale pontos e pode ser marcado todo dia (ou toda semana). Quem marca mais itens sobe no ranking — que tem duas visões, a semana atual e o desafio inteiro. Por cima disso existem bônus (fazer um combo de itens no mesmo dia, completar uma categoria inteira, bater um limiar diário de itens marcados) e "desafios surpresa" avulsos, que rendem pontos extras. Ao final, cada cliente registra uma foto de "antes" e "depois" e escreve uma reflexão, e pode baixar uma imagem pronta para postar nas redes comemorando a conquista. Vencer o ranking ou cumprir um bônus concede **emblemas** — badges colecionáveis que aparecem no perfil público de quem tiver essa visibilidade ligada.

Quando a gestora encerra um desafio, a classificação final é **congelada** (como a foto do placar no apito final): depois disso, nada que aconteça muda quem ficou em que posição, a não ser que a gestora reabra o desafio. Esse placar congelado alimenta o ranking final que a cliente vê, o histórico de **desafios anteriores** (com o pódio de cada edição e a posição da própria cliente) e o relatório de resultado no painel. As clientes recebem uma notificação quando sai desafio novo e quando um desafio termina (ver [`notificacoes.md`](./notificacoes.md)).

Alguns itens exigem **comprovação por foto** (ex.: "foto do prato saudável") — nesse caso a marcação fica pendente até a gestora aprovar manualmente, olhando a foto enviada, antes de contar pontos.

## Estrutura de arquivos

| Arquivo | Papel |
| --- | --- |
| `src/app/cliente/desafios/page.tsx` | Tela principal da cliente: desafio ativo (itens do dia, surpresas, ranking) **ou**, se não há desafio ativo, o fluxo de encerramento do último desafio (ranking final, fotos, reflexão, poster). Em todos os casos termina com o card do desafio anterior mais recente (`DesafiosAnteriores`), com link "Ver todos" quando há mais de um |
| `src/app/cliente/desafios/anteriores/page.tsx` | `/cliente/desafios/anteriores`: todos os desafios encerrados com resultado congelado, 10 por página (`?pagina=N`) |
| `src/app/cliente/desafios/desafios-anteriores.tsx` | Card de cada desafio anterior: título, período, pódio (posições 1 a 3, com "Você" destacado) e "Você ficou em Nº de M, com X pts" |
| `src/app/cliente/desafios/actions.ts` | `alternarMarcacao`, `marcarItemComFoto`, `participarDesafioSurpresa`, `enviarFotoAntes`/`enviarFotoDepois`, `marcarAvisoEncerramentoVisto`, `salvarReflexao` |
| `src/app/cliente/desafios/queries.ts` | `obterDesafioAtivoParaCliente`, `obterFluxoEncerramento`, `listarDesafiosAnteriores`, `contarDesafiosAnteriores`, `DESAFIOS_POR_PAGINA`; funções internas `calcularRanking` (ranking ao vivo, sobre `calcularPontuacao`) e `obterRankingFinal` (ranking congelado, com fallback) |
| `src/app/cliente/desafios/botao-marcar-item.tsx`, `formulario-marcar-item-com-foto.tsx`, `formulario-participar-surpresa.tsx`, `formulario-reflexao.tsx`, `fotos-jornada.tsx`, `ranking-toggle.tsx`, `botao-continuar-encerramento.tsx` | Componentes client de cada interação (fotos de antes/depois em `fotos-jornada.tsx` e fotos de comprovação em `painel/aprovacoes` e `painel/desafios/[desafioId]` são exibidas com `ImagemSensivel` — ver [`docs/architecture.md`](../architecture.md#exibindo-imagens-sensíveis-imagemsensivel)). Os campos de foto têm prévia com botão "Girar" — ver [Prévia e rotação das fotos](#prévia-e-rotação-das-fotos) |
| `src/app/cliente/desafios/poster/route.tsx` | Route handler que gera (via `next/og` + `sharp`) a imagem "cartão de comemoração" para download — ver [Pôster de comemoração](#pôster-de-comemoração) |
| `src/app/cliente/desafios/poster/reflexao.ts` | `truncarReflexao`: corta cada resposta da reflexão por palavra, com "…", para caber no pôster |
| `src/app/cliente/desafios/poster/desempenho.ts` | `obterDesempenhoNoDesafio` (dados do bloco "Seu desempenho" do pôster) e as funções puras `montarDesempenho`, `agruparEmblemas`, `mostrarFileiraDeFotos`, `totalDiasDoDesafio` |
| `src/app/painel/desafios/page.tsx`, `actions.ts`, `queries.ts` | Gestora cria/encerra/reabre edições de desafio |
| `src/app/painel/desafios/[desafioId]/page.tsx`, `actions.ts`, `queries.ts` | Gestão de categorias, itens, regras de bônus e desafios surpresa de **uma** edição |
| `src/app/painel/desafios/[desafioId]/resultado/page.tsx`, `queries.ts` | Relatório do resultado final de uma edição (`obterResultadoDesafio`), aberto pelo link "Ver resultado" de cada desafio encerrado em `/painel/desafios` |
| `src/app/painel/desafios/emblemas/page.tsx`, `actions.ts`, `queries.ts` | Catálogo de `Emblema` (nome, ícone, descrição) |
| `src/app/painel/aprovacoes/*` | Fila de aprovação **compartilhada** com identidade & acesso — aqui trata comprovações de item (`aprovarMarcacaoItem`/`rejeitarMarcacaoItem`) e de desafio surpresa (reusa `aprovarParticipacao`/`rejeitarParticipacao` de `painel/desafios/[desafioId]/actions.ts`). Participação em surpresa sem comprovação também entra na fila (nasce pendente como as outras) e o card mostra "Sem foto — participação declarada pela cliente" no lugar da foto, com Aprovar/Rejeitar. Comprovação de desafio **encerrado** aparece com o badge "Desafio encerrado", sem botão Aprovar, e o botão de rejeitar vira "Descartar"; ver [`docs/features/identidade-acesso.md`](./identidade-acesso.md#integração-com-outras-features) |
| `src/lib/desafios/pontuacao.ts` | **Fonte oficial da pontuação**: `calcularPontuacao(desafioId, periodo?)` e `comPosicoes(linhas)` — usada pelos emblemas de ranking, pelo resultado congelado, pelo ranking da cliente e pelo script de backfill |
| `src/lib/desafios/conquistas.ts` | Verificação/concessão de `Conquista` (bônus, ranking semanal, ranking geral); os rankings vêm de `calcularPontuacao` |
| `src/lib/desafios/reflexao.ts` | Limite e perguntas da reflexão final (`LIMITE_CARACTERES_REFLEXAO`, `PERGUNTAS_REFLEXAO`, `CAMPOS_REFLEXAO`, `normalizarQuebrasDeLinha`, `contarCaracteresReflexao`), compartilhados por `formulario-reflexao.tsx`, `salvarReflexao` e o pôster — ver [Limite da reflexão final](#limite-da-reflexão-final) |
| `src/lib/desafios/desafio-encerrado.ts` | `MENSAGEM_APROVAR_DESAFIO_ENCERRADO` — mensagem do `AppError` ao tentar aprovar comprovação de desafio encerrado |
| `scripts/backfill-resultados-desafio.ts` | Script de manutenção que congela o `ResultadoDesafio` dos desafios encerrados antes de esse model existir — ver [Backfill do resultado congelado](#backfill-do-resultado-congelado) |
| `src/lib/emblemas/icones.ts` | Catálogo fixo de ícones (Lucide) disponíveis para um `Emblema` |
| `src/lib/storage/comprovantes-item-desafio.ts`, `comprovantes-surpresa.ts`, `jornada-desafio.ts` | Upload/validação/compressão/delete das fotos de cada um dos três fluxos de foto (comprovação de item, comprovação de surpresa, jornada antes/depois) — três módulos praticamente idênticos, só a pasta de destino no R2 muda |

## Models envolvidos

Ver [`../database.md`](../database.md#desafios--ver-docsfeaturesdesafiosmd) para os campos completos: `Desafio`, `CategoriaDesafio`, `ItemDesafio`, `MarcacaoItem`, `RegraBonus`, `DesafioSurpresa`, `ParticipacaoSurpresa`, `Emblema`, `Conquista`, `JornadaDesafio`, `ResultadoDesafio`. As notificações disparadas por esta feature gravam em `Notificacao` (ver [`notificacoes.md`](./notificacoes.md)).

## Rotas e Server Actions

| Action | O que faz | Gate | Models |
| --- | --- | --- | --- |
| `criarDesafio` (`painel/desafios/actions.ts`) | Cria uma nova edição; recusa se já existir um `Desafio.ativo`. Agenda `NOVO_DESAFIO` para as clientes ativas (`notificarClientesAtivas`) | `requererAcessoPainel()` | `Desafio`, `Notificacao` |
| `encerrarDesafio(id)` | `ativo:false` + congela o `ResultadoDesafio` na mesma transação (posição e pontos calculados antes por `comPosicoes(await calcularPontuacao(id))`; a transação apaga as linhas antigas do desafio e grava as novas) + roda a verificação final de conquistas de ranking (semanal e geral). Na transição ativo → encerrado avisa as clientes ativas com **uma** `DESAFIO_ENCERRADO` por desafio (`chaveAgrupamento` `desafio-encerrado:<id>`, via `notificarClientesAtivasPorChave`): reencerrar depois de reabrir reaviva a mesma notificação (não lida, sobe pro topo) e só cria para quem ainda não tinha | `requererAcessoPainel()` | `Desafio`, `ResultadoDesafio`, `Conquista`, `Notificacao` |
| `reabrirDesafio(id)` | Volta `ativo:true`, apaga o `ResultadoDesafio` e zera `JornadaDesafio.avisoEncerramentoVisto` do desafio (o card "O desafio terminou!" volta no próximo encerramento), tudo numa transação; recusa se **outro** desafio já estiver ativo | `requererAcessoPainel()` | `Desafio`, `ResultadoDesafio`, `JornadaDesafio` |
| `criarCategoria`/`removerCategoria` | CRUD de `CategoriaDesafio` (remover é cascade: leva itens e marcações; os comprovantes dessas marcações são listados antes do `delete` e apagados do R2 depois) | `requererAcessoPainel()` | `CategoriaDesafio` |
| `criarItem`/`removerItem`/`alternarExigeFoto` | CRUD de `ItemDesafio`, incluindo ligar/desligar a exigência de foto (`removerItem` lista os comprovantes das marcações do item antes do `delete` e apaga do R2 depois) | `requererAcessoPainel()` | `ItemDesafio` |
| `criarRegraLimiar`/`criarRegraCombo`/`criarRegraCategoriaCompleta`/`removerRegraBonus` | CRUD de `RegraBonus`, um construtor por `TipoBonus` | `requererAcessoPainel()` | `RegraBonus` |
| `criarDesafioSurpresa`/`removerDesafioSurpresa` | CRUD de `DesafioSurpresa` (`criarDesafioSurpresa` agenda `NOVO_DESAFIO` para as clientes ativas; `removerDesafioSurpresa` lista os comprovantes das participações antes do `delete` e apaga do R2 depois) | `requererAcessoPainel()` | `DesafioSurpresa` |
| `aprovarParticipacao`/`rejeitarParticipacao` | Aprova (`validado:true` e `fotoChave: null` na mesma escrita, um `updateMany` com `desafioSurpresa.desafio.ativo: true` no `where`, depois apaga a foto do R2) ou rejeita (apaga a `ParticipacaoSurpresa` inteira e depois a foto) uma participação em desafio surpresa. Desafio encerrado: aprovar falha com `AppError("Este desafio já foi encerrado. Reabra o desafio para aprovar.")`; rejeitar continua permitido (é o "Descartar" da fila), mas não envia `FOTO_DESAFIO_REJEITADA`. Com desafio ativo, aprovar agenda `FOTO_DESAFIO_APROVADA` e rejeitar agenda `FOTO_DESAFIO_REJEITADA` para a cliente | `requererAcessoPainel()` | `ParticipacaoSurpresa`, `Notificacao` |
| `criarEmblema`/`removerEmblema` (`emblemas/actions.ts`) | CRUD do catálogo de emblemas; remover um emblema já concedido é bloqueado (violação de FK tratada explicitamente) | `requererAcessoPainel()` | `Emblema` |
| `aprovarMarcacaoItem`/`rejeitarMarcacaoItem` (`painel/aprovacoes/actions.ts`) | Aprova (`validado:true` e `fotoChave: null` na mesma escrita, um `updateMany` com `validado: false` e `item.categoria.desafio.ativo: true` no `where`, depois apaga a foto do R2 e roda verificação de conquistas) ou rejeita (apaga a `MarcacaoItem` inteira e depois a foto) uma marcação pendente de comprovação. Desafio encerrado: aprovar falha com o mesmo `AppError` (o resultado já está congelado; para aprovar, reabrir o desafio); rejeitar continua permitido, sem `FOTO_DESAFIO_REJEITADA` (o aviso convida a reenviar, o que não dá mais). Com desafio ativo, aprovar agenda `FOTO_DESAFIO_APROVADA` e rejeitar agenda `FOTO_DESAFIO_REJEITADA` | `requererAcessoPainel()` | `MarcacaoItem`, `Conquista`, `Notificacao` |
| `alternarMarcacao(itemId)` | Toggle de marcação para item **sem** foto; ao marcar, roda verificação de bônus/ranking na hora | `requererPapel(["CLIENTE"])` | `MarcacaoItem`, `Conquista` |
| `marcarItemComFoto(itemId, formData)` | Cria a marcação **pendente** (`validado:false`) para item que exige foto; não roda verificação de bônus até ser aprovada. Aplica a rotação escolhida na prévia (`lerRotacao`). Se o `create` falhar depois do upload, apaga a foto recém-enviada e relança o erro. Depois agenda `FOTO_AGUARDANDO_APROVACAO` para a gestão | `requererPapel(["CLIENTE"])` | `MarcacaoItem` |
| `participarDesafioSurpresa(id, formData)` | Participa de um desafio surpresa; se `exigeComprovacao`, sobe o comprovante (com a rotação de `lerRotacao`). Com ou sem foto, a participação é criada com `validado:false` (default do schema) e fica pendente de aprovação; se o `create` falhar, apaga o comprovante recém-enviado e relança o erro. Depois do `create`, agenda `FOTO_AGUARDANDO_APROVACAO` para a gestão | `requererPapel(["CLIENTE"])` | `ParticipacaoSurpresa` |
| `enviarFotoAntes`/`enviarFotoDepois` | Lê a rotação (`lerRotacao`) e faz upsert de `JornadaDesafio` (via função interna `enviarFotoJornada`), substituindo a foto anterior (se houver): sobe a nova → `upsert` → só então apaga a antiga. Se o `upsert` falhar, apaga a nova e mantém a antiga | `requererPapel(["CLIENTE"])` | `JornadaDesafio` |
| `salvarReflexao` | Upsert das 3 reflexões finais em `JornadaDesafio`. Cada resposta tem no máximo 280 caracteres (`LIMITE_CARACTERES_REFLEXAO`, contados com a quebra de linha valendo 1, como no navegador; o texto é gravado com `\n`); acima disso lança `AppError` com a pergunta e nada é gravado — ver [Limite da reflexão final](#limite-da-reflexão-final) | `requererPapel(["CLIENTE"])` | `JornadaDesafio` |
| `marcarAvisoEncerramentoVisto` | Marca que a cliente já viu o card de "o desafio terminou" | `requererPapel(["CLIENTE"])` | `JornadaDesafio` |
| `GET /cliente/desafios/anteriores?pagina=N` | Histórico paginado de desafios anteriores (ver [Histórico de desafios anteriores](#histórico-de-desafios-anteriores)) | `podeAcessarDesafiosCliente` no `page.tsx` (`redirect("/")` se negado) + `auth()` nas queries | `Desafio`, `ResultadoDesafio`, `User`, `Perfil` |
| `GET /painel/desafios/[desafioId]/resultado` | Relatório do resultado final (ver [Relatório de resultado no painel](#relatório-de-resultado-no-painel)) | `requererAcessoPainelOuRedirecionar()` no `page.tsx` | `Desafio`, `ResultadoDesafio`, `Conquista`, `MarcacaoItem`, `ParticipacaoSurpresa` |
| `GET /cliente/desafios/poster` | Gera um PNG (via `next/og`) com fotos antes/depois, o bloco "Seu desempenho" (posição no pódio, pontos, dias ativos, itens feitos, emblemas) e a reflexão do **último desafio encerrado** da cliente logada — ver [Pôster de comemoração](#pôster-de-comemoração) | Sessão via `auth()` (401 se ausente) | leitura de `Desafio`, `JornadaDesafio`, `ResultadoDesafio`, `MarcacaoItem`, `Conquista` (e `ParticipacaoSurpresa` no fallback de `calcularPontuacao`) |

**Leituras do painel.** `/painel/desafios`, `/painel/desafios/[desafioId]`, `/painel/desafios/emblemas` e `/painel/aprovacoes` chamam `requererAcessoPainelOuRedirecionar()` no início do `page.tsx` e de cada função de leitura (`listarDesafios`, `obterDesafioComCategorias`, `listarEmblemas`, `listarPendentes`, `listarComprovacoesPendentes`): conta não `ATIVO` ou sem papel `GESTORA`/`ADMIN` é redirecionada para `/` antes de qualquer consulta. Ver [`docs/architecture.md`](../architecture.md#gates-de-acesso).

## Fluxos principais

### Ciclo de vida completo de uma edição

```mermaid
flowchart TD
    A[Gestora: criarDesafio] --> B[Cliente marca itens diários/semanais]
    B --> C{Item exige foto?}
    C -- não --> D[alternarMarcacao: pontua na hora, valida bônus]
    C -- sim --> E[marcarItemComFoto: pendente, validado=false]
    E --> F[Gestora aprova/rejeita em /painel/aprovacoes]
    F -- aprova --> D
    F -- rejeita --> G[Marcação apagada, cliente pode marcar de novo]
    B --> H[Cliente participa de desafios surpresa]
    H --> I{Surpresa exige comprovação?}
    I -- não --> J[Sem foto: validado=false, pendente]
    I -- sim --> K[Com foto: validado=false, pendente]
    J --> L
    K --> L[Gestora aprova/rejeita em /painel/desafios/id ou /painel/aprovacoes]
    A --> M[Gestora: encerrarDesafio]
    M --> R[Congela ResultadoDesafio + avisa clientes: DESAFIO_ENCERRADO]
    R --> N[Concede Conquistas de ranking semanal/geral pendentes]
    N --> O[Cliente: envia fotos antes/depois + reflexão final]
    R --> H2[Histórico de desafios anteriores + relatório no painel]
    O --> P[Cliente: baixa poster de comemoração]
```

### Estados de uma `MarcacaoItem` (item que exige foto)

Documentado com precisão em `specs/002-comprovacao-foto-desafio/data-model.md` (confirmado linha a linha contra o código — sem divergência):

| Situação | `validado` | `fotoChave` | Conta no ranking/bônus? | Como sai desse estado |
| --- | --- | --- | --- | --- |
| Item sem `exigeFoto`, marcada | `true` (default) | `null` | Sim, na hora | `alternarMarcacao` desmarca (delete da linha) |
| Item com `exigeFoto`, aguardando decisão | `false` | chave da foto | Não | Gestora aprova → linha abaixo; rejeita → linha apagada por completo, cliente pode marcar de novo |
| Item com `exigeFoto`, aprovada | `true` | `null` (apagada do R2 na aprovação) | Sim | Sem caminho de "desmarcar" depois de aprovada |

Não existe um estado "rejeitada" persistido — rejeitar sempre apaga o registro (mesmo padrão em `ParticipacaoSurpresa`). Mudar `ItemDesafio.exigeFoto` depois de já existirem marcações **não** recalcula o `validado` das marcações passadas.

### Cálculo de pontos e ranking

**Em linguagem simples:** existe uma única "calculadora oficial" de pontos do desafio. O ranking que a cliente vê, os emblemas de campeã (semanal e geral), o placar congelado no encerramento e o script de correção de dados antigos usam todos a mesma conta, então nunca discordam entre si. Empate divide a posição: duas clientes com a mesma pontuação no topo ficam ambas em 1º, e a próxima fica em 3º.

`calcularPontuacao(desafioId, periodo?)` (`src/lib/desafios/pontuacao.ts`) soma:

| Origem | Entra quando | Pontos |
| --- | --- | --- |
| `MarcacaoItem` com `validado: true` de itens do desafio | Sempre; com `periodo`, só marcações com `data` dentro dele | `ItemDesafio.pontos` |
| `ParticipacaoSurpresa` com `validado: true` de surpresas do desafio | **Só sem `periodo`** (ranking geral): desafio surpresa não tem data/semana própria no schema | `DesafioSurpresa.pontos` |

Bônus de `RegraBonus` **não** entram na soma: eles só concedem uma `Conquista` avulsa (um emblema), não pontos no placar. O resultado é uma lista `{ clienteId, pontos }` só de quem tem pontos registrados, ordenada por pontos decrescentes e, no empate, por `clienteId` (ordem determinística entre execuções).

`comPosicoes(linhas)` acrescenta a **posição de competição**: a posição só avança quando a pontuação muda, e pula as seguintes (`1, 1, 3`). Os demais campos de cada linha são preservados, então dá para aplicar em linhas que já carregam dados da pessoa.

Quem usa:

| Uso | Onde | Como |
| --- | --- | --- |
| Ranking semanal e geral ao vivo (desafio ativo) | `calcularRanking` em `src/app/cliente/desafios/queries.ts` | `calcularPontuacao` → busca as pessoas (`User` + `Perfil.fotoChave`) → descarta linha de conta que não existe mais (conta apagada entre as duas consultas) → `comPosicoes` (as posições são calculadas **depois** do descarte, sem buraco) → nome e foto |
| Ranking final (desafio encerrado) | `obterRankingFinal` (mesmo arquivo) | Lê o `ResultadoDesafio` congelado; sem linhas congeladas (ninguém pontuou, ou desafio encerrado antes do backfill), cai para `calcularRanking` |
| Emblema de ranking semanal | `verificarConquistasRankingSemanal` (`src/lib/desafios/conquistas.ts`) | `calcularPontuacao(desafioId, { inicio, fim })` da semana |
| Emblema de ranking geral (campeã) | `verificarConquistaRankingGeral` | `calcularPontuacao(desafioId)` — inclui os desafios surpresa validados |
| Resultado congelado | `encerrarDesafio` | `comPosicoes(await calcularPontuacao(id))` |
| Backfill | `scripts/backfill-resultados-desafio.ts` | Mesmo cálculo de `encerrarDesafio` |
| Pontos e posição no pôster | `obterDesempenhoNoDesafio` (`src/app/cliente/desafios/poster/desempenho.ts`) | Lê o `ResultadoDesafio` congelado da cliente; se o desafio não tem nenhuma linha congelada, `comPosicoes(await calcularPontuacao(id))` |

- **Ranking semanal**: janela da semana atual calculada a partir de `Desafio.dataInicio`, em semanas de 7 dias corridos desde o início (não desde domingo).
- **Ranking geral**: soma tudo, sem filtro de data, incluindo desafios surpresa.
- Cada linha exibida tem `posicao`, e `ranking-toggle.tsx` mostra essa posição (`Nº`) em vez do índice da lista, então empatadas aparecem com o mesmo número.
- A foto de cada linha vem de `gerarUrlAssinadaPerfil` (alias de `gerarUrlAssinadaCacheavel` de `src/lib/storage/perfil.ts`, URL estável durante a hora cheia; ver [`docs/architecture.md`](../architecture.md#dois-tipos-de-url-assinada-efêmera-vs-cacheável)), com fallback pra `User.image` (foto do Google) — uma assinatura por cliente distinta, dentro de um `Promise.all`.
- O nome de cada linha vem de `nomeParaExibicao(name)` (`src/lib/nome-exibicao.ts`), montado em `montarLinhasRanking`: sem nome cadastrado, aparece `"Membra da comunidade"`. A seleção de pessoa (`selecaoPessoaComFoto`) traz só `id`, `name`, `image` e `perfil.fotoChave` — o ranking é visto por outras clientes, então o e-mail não é lido. Ver [`docs/architecture.md`](../architecture.md#nome-exibido-para-outra-usuária-nomeparaexibicao).

### Resultado congelado (`ResultadoDesafio`)

**Em linguagem simples:** no apito final, o placar é fotografado e guardado. A partir daí, o ranking final, o histórico e o relatório da gestora olham essa foto, não a conta ao vivo, e uma aprovação de comprovação atrasada não muda mais o resultado (por isso o painel não deixa aprovar comprovação de desafio encerrado, só descartar).

| Momento | O que acontece com `ResultadoDesafio` |
| --- | --- |
| `encerrarDesafio` | Numa `$transaction`: `desafio.update({ ativo: false })`, `deleteMany` das linhas do desafio e `createMany` da classificação (`clienteId`, `pontos`, `posicao`). Encerrar de novo um desafio já encerrado recalcula e regrava |
| `reabrirDesafio` | Na mesma `$transaction` que volta `ativo: true`, apaga as linhas do desafio (e zera `JornadaDesafio.avisoEncerramentoVisto`). O próximo encerramento congela de novo |
| Desafio sem ninguém pontuando | `createMany` com lista vazia: o desafio fica sem linhas e **não** aparece no histórico de anteriores |

Quem lê: `obterRankingFinal` (fluxo de encerramento da cliente, com fallback para o cálculo ao vivo), `obterDesempenhoNoDesafio` (pôster, com o mesmo fallback), `listarDesafiosAnteriores`/`contarDesafiosAnteriores` (histórico, sem fallback: só desafios com linhas congeladas) e `obterResultadoDesafio` (relatório do painel).

```mermaid
sequenceDiagram
    participant G as Gestora
    participant E as encerrarDesafio
    participant P as pontuacao.ts
    participant DB as Banco
    participant N as agendarNotificacao

    G->>E: Encerrar
    E->>DB: lê ativo (estado anterior)
    E->>P: calcularPontuacao(id) + comPosicoes
    E->>DB: $transaction [ativo=false, deleteMany ResultadoDesafio, createMany ResultadoDesafio]
    E->>DB: verificarConquistasRankingSemanal / verificarConquistaRankingGeral
    opt estava ativo
        E->>N: DESAFIO_ENCERRADO (chave desafio-encerrado:id)
    end
```

### Backfill do resultado congelado

Desafios encerrados antes da existência de `ResultadoDesafio` não têm classificação congelada. `scripts/backfill-resultados-desafio.ts` grava essas linhas com o mesmo cálculo de `encerrarDesafio`:

| Aspecto | Comportamento |
| --- | --- |
| Banco alvo | O `DATABASE_URL` carregado por `import "dotenv/config"` (ou seja, o `.env`, não o `.env.local`). O script imprime `Banco: <nome> @ <host>` antes de tudo |
| Modo padrão | **Simulação**: nada é gravado, só o relatório |
| Gravar | `--aplicar --host=<host do DATABASE_URL>`; se `--host` não conferir com o host do `DATABASE_URL`, aborta antes de qualquer consulta |
| Quais desafios | Todos com `ativo: false`, por `dataFim` crescente |
| Já congelado | Pulado ("já congelado (pulado)") |
| Ninguém pontuou | Relatado como "sem participantes (nada a gravar)", sem escrita |
| Demais | "seria gravado"/"gravado", com nº de participantes, campeã(s) pelo cálculo, quem tem o emblema `RANKING_GERAL` e a coluna `divergencia` ("SIM", "não" ou "sem emblema configurado") |
| `Conquista` | **Nunca** é alterada: divergências de emblema são só relatadas, para a gestão decidir |
| Escrita | Por desafio, `$transaction` com `deleteMany` + `createMany` de `ResultadoDesafio` |

O script importa `@/lib/prisma` e `@/lib/desafios/pontuacao`, então precisa de um executor de TypeScript que resolva o alias `@/` do `tsconfig.json`. Rode primeiro em simulação, confira o banco impresso e o relatório, e só então repita com `--aplicar --host=...`.

### Histórico de desafios anteriores

**Em linguagem simples:** na tela de desafios, abaixo do conteúdo principal, aparece o último desafio que já terminou, com o pódio (1º, 2º e 3º) e a posição da cliente. Um link leva à página com todos os desafios anteriores.

`listarDesafiosAnteriores(excluirDesafioId?, { limite = 10, pagina = 1 })` (`src/app/cliente/desafios/queries.ts`):

- Considera só desafios `ativo: false` **com pelo menos uma linha de `ResultadoDesafio`** (`resultados: { some: {} }`), ordenados por `dataFim` desc e `id` desc. Nunca recalcula: lê o resultado congelado.
- Para cada desafio devolve `titulo`, `dataInicio`, `dataFim`, `participantes` (número de linhas congeladas), `podio` (linhas com `posicao <= 3`, então empatadas entram todas) e `minhaPosicao` (`{ posicao, pontos }` da cliente logada, ou `null` se ela não pontuou).
- Cada pessoa do pódio tem nome via `nomeParaExibicao`, foto via URL cacheável (fallback para `User.image`) e `voce: true` quando é a cliente logada (o card mostra "Você" sem link; as outras linkam para `/perfil/[clienteId]`).
- `contarDesafiosAnteriores(excluirDesafioId?)` conta com o mesmo filtro.

| Onde | O que mostra |
| --- | --- |
| `/cliente/desafios` com desafio ativo ou sem nenhum desafio | O desafio anterior mais recente (`limite: 1`) |
| `/cliente/desafios` no fluxo de encerramento | O anterior mais recente **excluindo** o desafio que está sendo exibido no encerramento (`excluirDesafioId`) |
| Link "Ver todos os desafios anteriores" | Aparece quando o total (com o mesmo filtro) é maior que 1 |
| `/cliente/desafios/anteriores` | Todos, `DESAFIOS_POR_PAGINA` (10) por página, `?pagina=N` (valor inválido vira 1; acima do total vira a última página), navegação "← Mais recentes" / "Mais antigos →". Sem nenhum: "Nenhum desafio encerrado ainda." |

### Relatório de resultado no painel

`/painel/desafios/[desafioId]/resultado` (`page.tsx` e `obterResultadoDesafio` chamam `requererAcessoPainelOuRedirecionar()`; id inexistente → `notFound()`). O link "Ver resultado" aparece em `/painel/desafios` para cada desafio encerrado. `obterResultadoDesafio` (`resultado/queries.ts`) traz:

| Bloco | Conteúdo |
| --- | --- |
| Cabeçalho | Título, período e badge "Ativo"/"Encerrado" |
| Desafio ainda ativo | Só o aviso "Este desafio ainda está em andamento. O resultado é congelado quando ele for encerrado." |
| Resumo | Participantes (linhas de `ResultadoDesafio`), marcações validadas e participações em surpresa validadas do desafio |
| Classificação final | Todas as linhas de `ResultadoDesafio` por `posicao` (top 3 destacado), com link para o perfil; sem linhas: "Ninguém pontuou neste desafio." |
| Emblemas concedidos | Todas as `Conquista` do desafio, com nome do emblema e tipo ("Ranking semanal", "Campeã geral", "Bônus") mais um detalhe: no bônus, um resumo da `RegraBonus` cujo id está em `referencia` ("3 itens no dia", "Combo (A + B)", `Categoria "Pele"`), ou nada se a regra foi removida; no ranking semanal, "Semana N" (a `referencia` `semana-<n>` conta a partir de 0), ou nada se ela fugir desse formato |

Como é tela do painel, o nome exibido é `name ?? email` (ver [`docs/architecture.md`](../architecture.md#nome-exibido-para-outra-usuária-nomeparaexibicao)).

### Pôster de comemoração

**Em linguagem simples:** depois que o desafio acaba, a cliente baixa uma imagem pronta para postar: título do desafio, fotos de antes e depois, um quadro "Seu desempenho" com os números dela e as respostas da reflexão. Os números são os mesmos do placar congelado, então batem com o histórico.

`GET /cliente/desafios/poster` (`route.tsx`) desenha um PNG de 1000×1400 com `ImageResponse` (Satori: só flexbox, sem hooks). Ordem de cima para baixo: cabeçalho e título, fileira de fotos, "Seu desempenho", reflexões, frase final. O desafio é o último encerrado (`ativo: false`, `criadoEm` mais recente) e a cliente é a da sessão.

Dados do bloco "Seu desempenho" (`obterDesempenhoNoDesafio(desafio, clienteId)`, sem campo novo no banco):

| Número | De onde vem |
| --- | --- |
| Pontos e posição | Linha da cliente no `ResultadoDesafio`; "de N" é o total de linhas do resultado do desafio. Sem nenhuma linha congelada no desafio, `calcularPontuacao` + `comPosicoes` (N = quem pontuou) |
| Dias ativos ("X de Y") | Dias distintos com `MarcacaoItem` validada da cliente em itens do desafio, contando só datas entre `dataInicio` e `dataFim`; Y = dias de `dataInicio` a `dataFim`, inclusive |
| Itens feitos | Total de `MarcacaoItem` validadas da cliente no desafio (pendentes não contam) |
| Emblemas | `Conquista` da cliente no desafio, por ordem de concessão. O mesmo emblema concedido mais de uma vez vira uma pílula com "×N" |

Regras de exibição:

| Situação | O que o pôster mostra |
| --- | --- |
| Posição 1 a 3 com pontos | Cartão destacado "Nº / lugar de N" antes de pontos, dias e itens |
| Posição 4 ou mais (ou sem linha no resultado) | Só pontos, dias e itens |
| Sem pontos, sem item validado e sem emblema | O bloco não aparece (um quadro de zeros não combina com o pôster de comemoração) |
| Mais de 4 emblemas distintos | 4 pílulas e uma pílula "+N" |
| Nome de emblema com mais de 24 caracteres | Cortado com "…" (o nome pode ter até 60) |
| Nenhuma das duas fotos (ou nenhuma que carregou) | A fileira de fotos sai e o desempenho sobe |
| Só uma foto | A outra caixa mostra "Sem foto" |

Layout vertical: a frase final fica colada na base, e o bloco inteiro acima dela (marca, título, subtítulo, fotos, desempenho, reflexões) é centralizado no espaço que sobra, de modo que a sobra se divide em cima e embaixo sem separar o título do conteúdo. Entre o subtítulo e o conteúdo há sempre 48px (`ESPACO_SUBTITULO_CONTEUDO`). Entre a última reflexão e a frase final há sempre pelo menos 40px (`ESPACO_MINIMO_ANTES_DO_RODAPE`).

Cada resposta da reflexão passa por `truncarReflexao` (`src/app/cliente/desafios/poster/reflexao.ts`): espaços e quebras de linha viram um espaço só, e acima de 280 caracteres (`CARACTERES_MAXIMOS_REFLEXAO`, ~3 linhas de texto comum na largura do pôster) o texto é cortado na última palavra inteira e termina com "…". O `lineClamp: 4` no texto é só rede de segurança para glifos largos: o do Satori corta no meio da palavra, por isso o corte principal é feito no servidor. O limite é o mesmo do formulário (ver abaixo), então o corte só aparece em reflexões salvas antes de o limite existir.

### Limite da reflexão final

**Em linguagem simples:** cada resposta da reflexão cabe em 280 caracteres, o suficiente para aparecer inteira no pôster. Quem escreveu mais que isso antes do limite continua vendo o texto inteiro, mas precisa encurtar para salvar de novo.

| Peça | Comportamento |
| --- | --- |
| `src/lib/desafios/reflexao.ts` | `LIMITE_CARACTERES_REFLEXAO` (280), `PERGUNTAS_REFLEXAO` (texto de cada pergunta, usado no formulário, no `AppError` e no pôster), `CAMPOS_REFLEXAO`, `normalizarQuebrasDeLinha`, `contarCaracteresReflexao` |
| `formulario-reflexao.tsx` | Cada textarea tem `maxLength={280}` e um contador "N/280" ligado por `aria-describedby`. Texto carregado acima do limite (reflexão antiga) aparece inteiro; o contador fica vermelho, o campo ganha `aria-invalid` e uma frase explica que é preciso encurtar para salvar. O `maxLength` impede digitar além do limite, mas não corta o que já veio carregado |
| `salvarReflexao` | Confere o limite antes de buscar o desafio. Conta depois de trocar `\r\n` por `\n`: o envio do formulário transforma cada quebra em `\r\n`, e sem isso um texto com 280 no contador chegaria com mais no servidor. Acima do limite: `AppError("A resposta \"<pergunta>\" passou de 280 caracteres. Encurte para salvar.")`, sem gravar nenhuma das três respostas |
| Reflexões antigas | Nenhuma migration: o que já está gravado acima de 280 continua no banco e é exibido normalmente (o pôster corta com `truncarReflexao`) |

### Prévia e rotação das fotos

Os campos de foto da cliente mostram uma prévia antes do envio, com botão **Girar** (90° por clique). A rotação vai para o servidor no campo `rotacao` e é aplicada de verdade por `comprimirImagem` — ver [`docs/architecture.md`](../architecture.md#orientação-e-rotação-na-compressão).

| Formulário | Componente de prévia |
| --- | --- |
| Fotos de antes e depois (`fotos-jornada.tsx`) | `SeletorDeFoto` (`src/components/seletor-de-foto.tsx`) |
| Participar de desafio surpresa com comprovação (`formulario-participar-surpresa.tsx`) | `SeletorDeFoto` (campo `comprovacao`) |
| Marcar item com foto (`formulario-marcar-item-com-foto.tsx`) | Prévia própria do formulário (estado `rotacao` local, botão Girar), que monta o `FormData` com `foto` e `rotacao` |

### Bônus e emblemas

`RegraBonus.tipo` decide qual condição `regraSatisfeitaHoje` (`src/lib/desafios/conquistas.ts:31-87`) avalia:

| Tipo | Condição |
| --- | --- |
| `LIMIAR_DIARIO` | Cliente tem `≥ limiarItens` marcações válidas **no dia** (qualquer categoria) |
| `COMBO` | Todos os itens de `itensCombo` foram marcados e validados **no mesmo dia** |
| `CATEGORIA_COMPLETA` | Todo `ItemDesafio` daquela `CategoriaDesafio` foi marcado e validado **no dia** |

`verificarConquistasBonus` roda a cada marcação bem-sucedida (ou aprovação de comprovação) e concede no máximo **uma** `Conquista` por par (cliente, regra) — a checagem `jaTem` usa `referencia: regra.id` para não conceder duas vezes o mesmo bônus à mesma cliente no mesmo desafio, mesmo que a condição volte a ser satisfeita em outro dia.

Ranking semanal e geral também concedem emblema, mas só se o `Desafio` tiver `emblemaRankingSemanalId`/`emblemaRankingGeralId` configurado:

- **Semanal**: `verificarConquistasRankingSemanal` roda a cada marcação **e** ao encerrar o desafio, iterando todas as semanas já **completas** (`semana < semanaAtual`) que ainda não têm `Conquista` com `referencia: "semana-N"`. Empate no topo do ranking daquela semana **concede o emblema a todas as vencedoras empatadas**, não só a uma.
- **Geral**: `verificarConquistaRankingGeral` só roda ao encerrar o desafio (não a cada marcação), concede uma vez por desafio, também com suporte a empate múltiplo. A pontuação considera os desafios surpresa validados (vem de `calcularPontuacao` sem período). Nenhum dos dois concede emblema se a maior pontuação for 0.

### "Um ativo por vez" para `Desafio.ativo`

Ver [`../architecture.md`](../architecture.md#padrão-um-ativo-por-vez) para o padrão geral. Aqui a checagem é simples (não usa transação, porque só há uma escrita): `criarDesafio` e `reabrirDesafio` fazem `findFirst({ where: { ativo: true } })` e lançam `AppError` se já existir outro — não há proteção contra uma condição de corrida entre duas chamadas simultâneas (janela pequena, mas existe, já que a checagem e a escrita não estão na mesma transação/constraint).

## Integração com outras features

- **Identidade & acesso**: `/painel/aprovacoes` é uma página compartilhada com a aprovação de contas — ver [`identidade-acesso.md`](./identidade-acesso.md).
- **Emblemas** aparecem no perfil público (`/perfil/[clienteId]`) só se `Perfil.emblemasPublicos = true` — ver [`perfil.md`](./perfil.md#visibilidade-como-os-3-toggles--a-flag-por-foto-se-combinam).
- **Notificações**: `NOVO_DESAFIO` (desafio e surpresa novos), `DESAFIO_ENCERRADO`, `FOTO_DESAFIO_APROVADA`/`FOTO_DESAFIO_REJEITADA` e `FOTO_AGUARDANDO_APROVACAO` — ver [`notificacoes.md`](./notificacoes.md#tipos-de-notificação-e-quem-dispara).
- **Feed**: a home do feed mostra um "teaser" do desafio ativo (`obterTeaserDesafioAtivo`, em `feed/queries.ts`) linkando para `/cliente/desafios` — ver [`feed.md`](./feed.md).
- **Nav principal**: o item "Desafios" (`itens-navegacao-principal.ts`) aparece tanto para quem tem papel `CLIENTE` quanto para quem tem acesso ao painel (`GESTORA`/`ADMIN`) — a página é a mesma, mas a gestora vê em modo **somente leitura** (sem nenhum botão de ação), controlado pela flag `ehCliente` calculada em `cliente/desafios/page.tsx`.

## Pegadinhas e dívidas técnicas

- **`painel/desafios/emblemas/actions.ts` trata manualmente um caso avançado de erro do Prisma** (`ehViolacaoRestricaoFK`, em `removerEmblema`) para diferenciar uma violação de FK "solta" (código `P2003`) de uma violação de `RESTRICT` (que cai no fallback genérico `P2039` com o driver adapter `@prisma/adapter-pg`, exigindo checar `meta.driverAdapterError.cause`) — é o jeito de dar a mensagem amigável "esse emblema já foi concedido a alguém" em vez de deixar o erro genérico do `executarAction` cobrir esse caso.
- **`obterDesafioRelevante` (usado por `enviarFotoAntes`/`enviarFotoDepois`) aceita o desafio ativo OU o mais recente encerrado** — ou seja, a cliente ainda consegue enviar/trocar as fotos de jornada mesmo depois de o desafio ter encerrado (necessário para o fluxo de encerramento, que pede essas fotos só depois de o desafio já estar fechado), mas isso também significa que não há um prazo final para enviar essas fotos — a janela fica aberta indefinidamente até o **próximo** desafio ser criado.
- **Fotos de desafio seguem "banco é a fonte da verdade"**: as três actions de upload da cliente (`marcarItemComFoto`, `participarDesafioSurpresa`, `enviarFotoAntes`/`enviarFotoDepois`) só consideram o arquivo "dela" depois que a linha no banco foi gravada; se a gravação falhar, o objeto recém-enviado é apagado com `apagarObjetoEmMelhorEsforco` e o erro original sobe para a tela. Na troca de foto de jornada, a foto antiga só é apagada depois do `upsert`. Do lado da gestora, vale o inverso — banco primeiro, R2 depois: aprovar/rejeitar comprovação (item ou surpresa) primeiro grava/apaga o registro e só então apaga a foto; `removerCategoria`, `removerItem` e `removerDesafioSurpresa` listam as chaves dos comprovantes (`fotoChave` não nula) **antes** do `delete` — porque o cascade apaga as linhas que as guardam — e só apagam os objetos depois, em paralelo, pelo helper interno `apagarComprovantes` (`src/app/painel/desafios/[desafioId]/actions.ts`). Ver [`docs/architecture.md`](../architecture.md#consistência-entre-banco-e-r2-o-banco-é-a-fonte-da-verdade).
- **`participarDesafioSurpresa` e `marcarItemComFoto` não limitam o tamanho/tipo do arquivo na Server Action** — a validação real acontece dentro de `uploadComprovante(Item)`/`uploadFotoJornada` (`validarArquivo`, 5MB, JPEG/PNG/WebP) e na leitura de magic bytes em `comprimir-imagem.ts`, então a proteção existe, só não é visível olhando só a action.
- **`RegraBonus` do tipo `COMBO`/`CATEGORIA_COMPLETA` não é reavaliada retroativamente** se um item for adicionado à categoria ou ao combo depois de a cliente já ter marcado todos os itens anteriores — a condição só é checada no momento de uma nova marcação, então a cliente precisaria marcar (ou desmarcar e remarcar) algum item para a conquista dedicada disparar depois da mudança no catálogo.
- A spec do spec-kit (`specs/002-comprovacao-foto-desafio/`) está alinhada com o código atual — nenhuma divergência encontrada na comparação linha a linha do `data-model.md` com o schema e as actions reais.
