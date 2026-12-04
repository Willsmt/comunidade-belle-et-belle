# Feature: Notificações

## Visão geral (sem jargão)

É a "caixinha de recados" de cada pessoa dentro do app. Quando acontece algo que interessa a ela (alguém comentou ou curtiu o post dela, saiu um desafio novo, a gestora aprovou a foto de comprovação, uma parceria mandou um plano novo, uma conta nova está esperando aprovação), o app deixa um recado guardado. No topo da tela, um **sino** mostra quantos recados ainda não foram lidos; tocando no sino, a pessoa vê a lista e, tocando em um recado, vai direto para a tela onde aquilo aconteceu (o post, o desafio, a fila de aprovação...).

Duas ideias guiam a feature:

1. **Recado nunca atrapalha a ação principal.** Curtir, comentar, aprovar ou enviar um plano sempre funciona, mesmo que gravar o recado dê errado; nesse caso o erro fica só no log do servidor. E o recado é gravado **depois** que a resposta já voltou para a tela, então não deixa a ação mais lenta.
2. **Recados parecidos se juntam.** Em vez de 15 recados "fulana curtiu seu post", fica um só: "Ana e mais 14 pessoas curtiram seu post". O mesmo vale para o aviso de "desafio encerrado": um por desafio, mesmo que a gestora encerre, reabra e encerre de novo.

Não há e-mail, push nem tempo real: a notificação existe só dentro do app, e o contador do sino se atualiza ao navegar ou ao voltar para a aba.

## Estrutura de arquivos

| Arquivo | Papel |
| --- | --- |
| `src/lib/notificacoes/notificar.ts` | Serviço de criação: `notificar`, `notificarVarios`, `notificarAgrupado`, `notificarClientesAtivas`, `notificarClientesAtivasPorChave`, `notificarGestao`. Tudo em melhor esforço (falha vira `console.error`) e com exigência de link interno |
| `src/lib/notificacoes/agendar.ts` | `agendarNotificacao(tarefa)` — roda a tarefa depois da resposta com `after()` de `next/server`; fora de uma requisição, executa na hora |
| `src/lib/notificacoes/texto.ts` | `textoDaNotificacao({ tipo, quantidade, ator })` — monta a frase exibida a partir do tipo e do nome atual de quem causou (nada de texto de usuário guardado na notificação) |
| `src/lib/notificacoes/tempo-relativo.ts` | `tempoRelativo(data, agora?)` — "agora", "há 5 min", "há 3 h", "há 2 dias" e, a partir de 7 dias, a data em pt-BR (fuso `America/Sao_Paulo`) |
| `src/app/notificacoes/page.tsx` | Página `/notificacoes`: lista com ícone por tipo, destaque das não lidas, tempo relativo e botão "Marcar todas como lidas" |
| `src/app/notificacoes/queries.ts` | `listarNotificacoes()` — as 30 mais recentes (`LIMITE_NOTIFICACOES`) da usuária da sessão (chama `requererSessaoOuRedirecionar()` e usa o id dela) |
| `src/app/notificacoes/actions.ts` | `contarNotificacoesNaoLidas`, `abrirNotificacao`, `marcarTodasComoLidas` |
| `src/app/notificacoes/botao-marcar-todas.tsx` | Botão client que chama `marcarTodasComoLidas` e dispara o evento que atualiza o sino |
| `src/components/sino-notificacoes.tsx` | `SinoNotificacoes` — ícone do sino com contador, no `HeaderPrincipal` (`src/components/header-principal.tsx`); exporta `EVENTO_ATUALIZAR_NOTIFICACOES` |
| `prisma/migrations/20261204155536_notificacoes/` | Cria o enum `TipoNotificacao` (9 tipos) e a tabela `Notificacao` |
| `prisma/migrations/20261204172221_notificacao_desafio_encerrado/` | Acrescenta o valor `DESAFIO_ENCERRADO` ao enum |

## Models envolvidos

Ver [`docs/database.md`](../database.md#notificações--ver-docsfeaturesnotificacoesmd) para a tabela completa.

- **`Notificacao`** — `destinatarioId` (quem recebe), `atorId` (quem causou, opcional), `tipo` (`TipoNotificacao`), `link` (rota interna para onde o clique leva), `chaveAgrupamento` (opcional), `quantidade` (default 1), `lidaEm` (nulo = não lida), `criadoEm`, `atualizadoEm`.
- `@@unique([destinatarioId, chaveAgrupamento])` garante no máximo uma notificação por pessoa e chave. Como `chaveAgrupamento` nulo não colide no Postgres, notificações sem chave (a maioria) podem se repetir livremente.
- `@@index([destinatarioId, lidaEm, atualizadoEm])` atende a contagem de não lidas e a listagem.
- Apagar o destinatário apaga as notificações dele (`onDelete: Cascade`); apagar o ator só zera `atorId` (`onDelete: SetNull`), e a frase passa a dizer "Alguém".

## Tipos de notificação e quem dispara

Toda criação é feita dentro de `agendarNotificacao(...)`, depois que a escrita principal da action já foi concluída.

| `tipo` | Disparada em | Quem recebe | `link` | Função / agrupamento | Frase exibida |
| --- | --- | --- | --- | --- | --- |
| `COMENTARIO_NO_POST` | `comentar` (`src/app/feed/actions.ts`) | Autora do post (não recebe se comentou o próprio post) | `/feed/<postId>` | `notificar` | "**Nome** comentou no seu post" |
| `CURTIDA_NO_POST` | `alternarCurtida`, só ao **curtir** (descurtir não mexe na notificação) | Autora do post (não recebe se curtiu o próprio post) | `/feed/<postId>` | `notificarAgrupado`, chave `curtida:<postId>` | "**Nome** curtiu seu post" ou "**Nome** e mais N pessoas curtiram seu post" (o nome é o da curtida mais recente) |
| `POST_EM_DESTAQUE` | `criarPost` com destaque marcado; `alternarDestaque` ao **fixar** (desafixar não avisa) | Clientes `ATIVO`, menos a autora do post | `/feed` | `notificarClientesAtivas` | "Tem um post novo em destaque no feed." |
| `NOVO_DESAFIO` | `criarDesafio` (`src/app/painel/desafios/actions.ts`) e `criarDesafioSurpresa` (`src/app/painel/desafios/[desafioId]/actions.ts`) | Clientes `ATIVO` | `/cliente/desafios` | `notificarClientesAtivas` | "Tem desafio novo no ar! Confira e participe." |
| `DESAFIO_ENCERRADO` | `encerrarDesafio`, só na transição ativo → encerrado (encerrar um desafio já encerrado não avisa) | Clientes `ATIVO` | `/cliente/desafios` | `notificarClientesAtivasPorChave`, chave `desafio-encerrado:<desafioId>` | "O desafio terminou! Confira o resultado final." |
| `FOTO_DESAFIO_APROVADA` | `aprovarMarcacaoItem` (`src/app/painel/aprovacoes/actions.ts`) e `aprovarParticipacao` | A cliente que enviou | `/cliente/desafios` | `notificar` | "Sua comprovação no desafio foi aprovada. Pontos garantidos!" |
| `FOTO_DESAFIO_REJEITADA` | `rejeitarMarcacaoItem` e `rejeitarParticipacao`, **só se o desafio ainda está ativo** (com desafio encerrado a rejeição é um "Descartar" silencioso, porque o aviso convida a reenviar) | A cliente que enviou | `/cliente/desafios` | `notificar` | "Sua comprovação no desafio não foi aprovada. Você pode enviar de novo." |
| `FOTO_AGUARDANDO_APROVACAO` | `marcarItemComFoto` e `participarDesafioSurpresa` (`src/app/cliente/desafios/actions.ts`), depois do `create` | Gestão: contas `ATIVO` com `GESTORA` ou `ADMIN`, menos a própria remetente | `/painel/aprovacoes` | `notificarGestao` | "**Nome** enviou uma participação no desafio para você aprovar" (a mesma frase para item com foto e surpresa com ou sem foto) |
| `CONTA_AGUARDANDO_APROVACAO` | `aceitarTermo` (`src/app/bem-vinda/actions.ts`), só no **primeiro** aceite; a tarefa agendada relê o `User` e só avisa se ele ainda estiver `PENDENTE` | Gestão | `/painel/aprovacoes` | `notificarGestao` | "**Nome** concluiu o cadastro e aguarda aprovação" |
| `PLANO_RECEBIDO` | `enviarPlano` (`src/app/parceria/planos/actions.ts`) | A cliente do plano | `/cliente/planos` | `notificar` | "**Nome** te enviou um plano novo" |

O nome do ator vem de `nomeParaExibicao(ator.name)` (`src/lib/nome-exibicao.ts`), lido **na hora de exibir**: se a pessoa trocar de nome, as notificações antigas mostram o nome novo; sem nome cadastrado, aparece "Membra da comunidade"; ator apagado aparece como "Alguém".

## O serviço de criação (`src/lib/notificacoes/notificar.ts`)

| Função | Para quem | Comportamento |
| --- | --- | --- |
| `notificar({ destinatarioId, tipo, link, atorId? })` | Uma pessoa | Não cria nada se `atorId === destinatarioId` (ninguém é avisado da própria ação). Um `create` |
| `notificarVarios(ids, { tipo, link, atorId? })` | Lista de pessoas | Remove ids repetidos e o próprio ator; lista vazia não grava nada. Um `createMany` |
| `notificarAgrupado({ ..., chaveAgrupamento })` | Uma pessoa, agrupando | Se não existe notificação com aquela chave: cria. Se existe e está **não lida**: `quantidade + 1` e troca o `atorId` pelo mais recente. Se existe e já foi **lida**: volta a `quantidade = 1`, `lidaEm = null` (não lida de novo). Não lê antes de escrever: numa `$transaction`, um `updateMany` zera a contagem da já lida e a marca como não lida, e um `upsert` com `quantidade: { increment: 1 }` cria ou soma (no Postgres, `INSERT … ON CONFLICT`), então curtidas simultâneas somam todas |
| `notificarClientesAtivas(base)` | Todas as contas `ATIVO` com papel `CLIENTE` | Busca os ids e delega para `notificarVarios` (o ator, se houver, fica de fora) |
| `notificarClientesAtivasPorChave({ tipo, link, chaveAgrupamento })` | Todas as clientes `ATIVO`, no máximo uma por chave | Numa `$transaction`: `updateMany` reaviva quem já tem a chave (`quantidade: 1`, `lidaEm: null`, `atualizadoEm: new Date()`, que faz subir para o topo da lista) e `createMany({ skipDuplicates: true })` cria para quem ainda não tinha |
| `notificarGestao(base)` | Contas `ATIVO` com `GESTORA` ou `ADMIN` | Busca os ids e delega para `notificarVarios` |

Regras que valem para todas:

- **Melhor esforço.** Cada função roda o trabalho dentro de `emMelhorEsforco(contexto, ...)`: qualquer erro vira `console.error("Notificação (<tipo>) falhou:", erro)` e não é relançado. Por isso nenhuma notificação derruba a action que a disparou.
- **Link sempre interno.** `exigirLinkInterno(link)` só aceita caminhos que começam com `/` (e não com `//`, nem contendo `\`). Fora disso a notificação não é criada (o erro cai no log pelo melhor esforço). Ao criar um tipo novo, use sempre uma rota do próprio app.
- **Sem texto livre.** A notificação guarda só `tipo`, `link`, `atorId` e `quantidade`; a frase é montada na leitura por `textoDaNotificacao`. Tipo novo exige um `case` novo em `texto.ts` (o `switch` tem checagem `never`, então o TypeScript acusa o tipo esquecido) e um ícone novo em `ICONES` (`src/app/notificacoes/page.tsx`, um `Record<TipoNotificacao, LucideIcon>`).

### `agendarNotificacao`: depois da resposta

```ts
agendarNotificacao(() =>
  notificar({ destinatarioId, tipo: "COMENTARIO_NO_POST", link: `/feed/${postId}`, atorId }),
);
```

`src/lib/notificacoes/agendar.ts` chama `after(executar)` (de `next/server`): a tarefa roda depois que a resposta da Server Action já foi enviada, sem somar latência para quem clicou. Se a tarefa rejeitar, o erro vira `console.error("Notificação agendada falhou:", erro)`. Fora de uma requisição (scripts, testes de integração que chamam a action direto), `after()` lança; nesse caso a tarefa é executada na hora, **sem** `await` (`void executar()`). Os valores usados dentro da tarefa são copiados para constantes locais antes de agendar (ex.: `const autoraDoPostId = post.autorId`), porque ela roda depois que a action terminou.

```mermaid
sequenceDiagram
    participant U as Usuária
    participant A as Server Action (ex.: comentar)
    participant DB as Banco
    participant AG as agendarNotificacao (after)
    participant N as notificar*

    U->>A: envia o formulário
    A->>DB: escrita principal (ex.: comentario.create)
    A->>AG: agenda a tarefa
    A-->>U: resposta (revalidatePath etc.)
    AG->>N: depois da resposta
    N->>N: ator == destinatário? link interno?
    N->>DB: create / createMany / update
    alt falhou
        N-->>N: console.error (nada sobe)
    end
```

## Rotas e Server Actions

| Rota/Action | O que faz | Gate | Models |
| --- | --- | --- | --- |
| `GET /notificacoes` (`page.tsx`) | Lista as 30 notificações mais recentes da pessoa logada (`orderBy: [{ atualizadoEm: "desc" }, { id: "desc" }]`), com ícone por tipo, frase, tempo relativo (de `atualizadoEm`) e marca de "não lida". Botão "Marcar todas como lidas" só aparece se houver alguma não lida. Sem notificações: "Nenhuma notificação por enquanto." | `requererSessaoOuRedirecionar()` na page e em `listarNotificacoes` (sem conta `ATIVO` → `redirect("/")`); a lista é filtrada por `destinatarioId: session.user.id`. Como toda rota, passa antes pelo `middleware.ts` | `Notificacao`, `User` (nome do ator) |
| `contarNotificacoesNaoLidas()` | `count` de `lidaEm: null` da pessoa logada. Usada pelo sino; nunca lança: sem sessão ativa devolve `0` | `requererSessao()` dentro de `try` | `Notificacao` |
| `abrirNotificacao(notificacaoId)` | Busca a notificação **da própria pessoa** (`findFirst({ id, destinatarioId })`); se não existir, volta para `/notificacoes`. Marca `lidaEm` se ainda não lida e redireciona para o `link`, conferindo de novo que é rota interna (senão vai para `/notificacoes`) | `requererSessao()` | `Notificacao` |
| `marcarTodasComoLidas()` | `updateMany` de todas as não lidas da pessoa com `lidaEm: new Date()`; `revalidatePath("/notificacoes")` | `executarAction` + `requererSessao()` | `Notificacao` |

Cada item da lista é um `<form action={abrirNotificacao.bind(null, id)}>` com um botão: o clique marca como lida e navega numa única ida ao servidor.

## Fluxo: o sino e o contador

**Em linguagem simples:** o número do sino é perguntado ao servidor sempre que a pessoa muda de tela ou volta para o app; não é atualizado "ao vivo" enquanto ela fica parada numa tela.

`SinoNotificacoes` é um componente client renderizado pelo `HeaderPrincipal` quando há `userId` (o header aparece no layout raiz só para quem pode ver a navegação). Como o layout raiz não re-renderiza a cada navegação, o próprio sino chama a Server Action `contarNotificacoesNaoLidas()`:

| Gatilho | Onde |
| --- | --- |
| Montagem e toda troca de rota (`usePathname`) | `useEffect` com `[pathname]` |
| Aba volta a ficar visível | `visibilitychange` com `document.visibilityState === "visible"` |
| Evento `notificacoes:atualizar` (`EVENTO_ATUALIZAR_NOTIFICACOES`) | Disparado por `BotaoMarcarTodasComoLidas` depois de marcar tudo como lido |

O contador mostra até `9` e depois `9+`; o `aria-label` do link diz "Notificações, N não lidas" (ou só "Notificações" sem pendências). O link leva a `/notificacoes`.

```mermaid
flowchart LR
    Nav[Troca de rota / aba visível / evento] --> S[SinoNotificacoes]
    S -->|Server Action| C[contarNotificacoesNaoLidas]
    C --> DB[(Notificacao lidaEm = null)]
    S -->|clique| P[/notificacoes/]
    P -->|clique num item| AB[abrirNotificacao]
    AB -->|marca lidaEm| DB
    AB -->|redirect| L[link da notificação]
```

## Fluxo: agrupamento de curtidas

```mermaid
stateDiagram-v2
    [*] --> NaoLida1: primeira curtida (create, quantidade 1)
    NaoLida1 --> NaoLidaN: nova curtida (quantidade + 1, ator = última)
    NaoLidaN --> NaoLidaN: nova curtida
    NaoLida1 --> Lida: abrir / marcar todas
    NaoLidaN --> Lida: abrir / marcar todas
    Lida --> NaoLida1: nova curtida (quantidade = 1, lidaEm = null)
```

Como `atualizadoEm` é `@updatedAt`, cada curtida nova também empurra a notificação para o topo da lista.

## Fluxo: um aviso de "desafio encerrado" por desafio

`encerrarDesafio` lê o `ativo` do desafio **antes** de encerrar e só agenda o aviso se ele estava ativo. A chave `desafio-encerrado:<desafioId>` faz com que encerrar → reabrir → encerrar de novo não duplique o aviso: quem já tinha a notificação recebe-a de volta como não lida e no topo; clientes que passaram a ser `ATIVO` nesse meio-tempo recebem a primeira. Ver [`desafios.md`](./desafios.md).

## Integração com outras features

- **Feed** ([`feed.md`](./feed.md)): comentário e curtida apontam para a página do post (`/feed/[postId]`); post em destaque aponta para `/feed`. O `CartaoPost` também tem âncora `id="post-<id>"` (com `scroll-mt-20`, para não ficar sob o header fixo).
- **Desafios** ([`desafios.md`](./desafios.md)): novo desafio, novo desafio surpresa, desafio encerrado, comprovação aprovada/rejeitada e comprovação aguardando aprovação.
- **Identidade & acesso** ([`identidade-acesso.md`](./identidade-acesso.md)): conta nova aguardando aprovação (no primeiro aceite do termo).
- **Parcerias** ([`parcerias.md`](./parcerias.md)): plano recebido.
- **Exclusão de membro**: `deletarMembro` apaga o `User`, e o cascade leva as notificações recebidas; nas notificações causadas por ela, `atorId` vira `null`.

## Pegadinhas e dívidas técnicas

- **Não há paginação**: `/notificacoes` mostra só as 30 mais recentes (`LIMITE_NOTIFICACOES`); as mais antigas continuam no banco e entram na contagem do sino se estiverem não lidas, mas não aparecem na lista. "Marcar todas como lidas" resolve a contagem.
- **Não há limpeza automática**: notificações antigas nunca são apagadas, só saem com a conta do destinatário.
- **Descurtir não desfaz a notificação** de curtida (a `quantidade` não diminui).
- **Público de "clientes ativas" é calculado na hora do envio**: quem for aprovada depois de um `NOVO_DESAFIO` não recebe esse aviso retroativamente.
- **Em testes de integração** que chamam a action direto (fora de requisição), a notificação é criada sem `await`: para afirmar que ela existe, espere a tarefa terminar antes de consultar o banco (ex.: `vi.waitFor` em `src/app/bem-vinda/funil-entrada.integration.test.ts`).
- **Ao adicionar um tipo novo**: migration alterando o enum `TipoNotificacao`, `case` em `textoDaNotificacao`, ícone em `ICONES` e chamada dentro de `agendarNotificacao` depois da escrita principal, com link interno.
