@AGENTS.md

# Comunidade Belle et Belle

> 📖 Documentação completa em [`docs/index.md`](docs/index.md) — arquitetura, banco de dados e uma página por feature.

## O que é este projeto

A Comunidade Belle et Belle é o aplicativo web de uma comunidade fechada de acompanhamento fitness/estética, administrada por Patrícia Almeida (Belle et Belle). Clientes se cadastram (login Google), aguardam aprovação manual, e depois têm acesso a: um feed social, desafios mensais gamificados com pontos/ranking/emblemas, registro de medidas corporais, um pacote de sessões contratado (personal trainer/estúdio) com controle de quantas sessões já foram realizadas, e parcerias com profissionais (nutricionista, personal trainer) que acompanham suas medidas e enviam planos em PDF. A gestora (Patrícia e equipe) administra tudo isso por um painel próprio.

## Stack

| Camada | Tecnologia | Fonte que confirma |
| --- | --- | --- |
| Framework | Next.js 16.3.0 (App Router) | `package.json` |
| UI | React 19.2.8 + Tailwind CSS v4 + shadcn/ui (`@base-ui/react`, `class-variance-authority`) | `package.json` |
| ORM | Prisma ^7.9.1, client gerado em `src/generated/prisma` | `prisma/schema.prisma:3-6`, `package.json` |
| Driver do banco | `@prisma/adapter-pg` (driver adapter, não a engine binária padrão do Prisma) | `src/lib/prisma.ts:1-10` |
| Banco de dados | PostgreSQL via **Neon** (`sslmode=verify-full&channel_binding=require`) | `.env` (`DATABASE_URL`) |
| Storage de arquivos | Cloudflare R2, acessado via **AWS SDK v3** (`@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`), porque R2 é compatível com a API S3 | `src/lib/storage/r2.ts` |
| Autenticação | NextAuth v5 (beta) + `@auth/prisma-adapter`, único provedor **Google**, sessão em **banco** (não JWT) | `src/auth.ts:1-25` |
| Gerenciador de pacotes | npm (`package-lock.json`, scripts do `package.json`) | `package.json` |
| Testes | Vitest ^4, com config separada para testes de integração (banco real) | `vitest.config.mts`, `vitest.integration.config.mts` |
| CI | GitHub Actions: lint, typecheck, testes unitários e de integração, build | `.github/workflows/ci.yml` |

**Deploy**: não há `vercel.json` nem configuração de deploy no repositório — o README ainda traz o boilerplate padrão do `create-next-app` mencionando Vercel, mas isso não está confirmado como a infraestrutura real de produção. Trate essa parte como não documentada até confirmar com o time.

## Comandos

```bash
npm install              # instala dependências (roda `prisma generate` via postinstall)
npm run dev               # sobe o Next em modo dev (usa .env.local)
npm run build              # build de produção
npm start                  # sobe o build de produção

npm run db:generate         # gera o Prisma Client (src/generated/prisma)
npm run db:migrate          # cria/aplica migration em dev (prisma migrate dev)
npm run db:deploy           # aplica migrations existentes sem gerar nova (prisma migrate deploy — usado em CI)

npm run lint                # eslint
npm run typecheck            # next typegen && tsc --noEmit

npm test                     # testes unitários/componente (vitest.config.mts)
npm run test:watch            # idem, em watch mode
docker compose -f docker-compose.test.yml up -d   # sobe o Postgres de teste (porta 5435); o script abaixo não faz isso
npm run test:integration       # aplica migrations no banco de teste (.env.test) e roda os testes de integração reais
```

## Variáveis de ambiente

O Next.js carrega arquivos `.env*` diferentes dependendo do comando — isso já causou confusão real neste projeto (ver "Armadilhas" em `.claude/skills/load-testing-nextjs/SKILL.md`: um `next dev` de teste chegou a apontar para o banco de **produção** porque a variável só tinha sido sobrescrita no arquivo errado).

| Arquivo | Quando é carregado | Propósito | Nunca faça |
| --- | --- | --- | --- |
| `.env` | `next build` / `next start` (produção) e qualquer script que use `dotenv` diretamente (ex. `prisma.config.ts`) | Contém `DATABASE_URL` (Neon), `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` — as credenciais "de verdade" do ambiente onde o processo roda | Não commitar valores reais (está no `.gitignore`) |
| `.env.local` | `next dev` (e também `next build`/`start`, `.local` sempre tem prioridade) | Neste projeto contém só um `DATABASE_URL` — usado para apontar o dev local para um banco diferente do de `.env`, evitando escrever em produção sem querer durante o desenvolvimento | Não deixar vazio nem apontar sem querer pro banco de produção |
| `.env.test` | Scripts de teste de integração (`scripts/migrate-test-db.mjs` carrega explicitamente) | `DATABASE_URL` do Postgres efêmero subido por `docker-compose.test.yml` (porta 5435) | Não usar para nada além dos testes de integração |
| `.env.test.example` | Nunca carregado automaticamente — é só um exemplo versionado | Mostra o formato esperado de `.env.test` para quem for configurar o projeto pela primeira vez | — |

Variáveis de storage (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`) estão em `.env`, junto das demais, e são lidas em runtime por `src/lib/storage/r2.ts` via `obterVariavelObrigatoria`, que lança erro claro se alguma faltar.

## Arquitetura de alto nível

- **App Router** (`src/app/`) organizado por área de acesso, cada uma com seu próprio `layout.tsx` que já faz o gate de papel (`podeAcessarPainel`/`podeAcessarAreaCliente`/`podeAcessarAreaParceria`) e redireciona para `/` se a pessoa não tiver o papel certo:
  - `cliente/` — área da cliente (medidas, fotos, planos, parcerias, desafios, perfil)
  - `painel/` — área da gestora/admin (aprovações, membros, vínculos, desafios, pacotes)
  - `parceria/` — área do profissional parceiro (planos, medidas das clientes, perfil)
  - `feed/`, `perfil/[clienteId]/`, `notificacoes/`, `login/`, `bem-vinda/`, `aguardando-aprovacao/`, `conta-suspensa/` — telas transversais, fora dessas três áreas
- **`middleware.ts`** roda antes de qualquer página (exceto `/login` e `/api/auth/*`) e decide, com base no `status` da conta e se ela já aceitou o termo de consentimento, se redireciona para `/login`, `/conta-suspensa`, `/aguardando-aprovacao`, `/bem-vinda` ou deixa passar — ver `docs/architecture.md`.
- Cada pasta de feature segue o mesmo padrão de arquivos: `page.tsx` (Server Component, busca dados via `queries.ts`), `actions.ts` (Server Actions, `"use server"`), `queries.ts` (funções de leitura Prisma), e componentes `"use client"` para interações.
- Detalhes completos, diagramas e integrações externas: **`docs/architecture.md`**.

## Features

| Feature | Responsabilidade em uma linha | Doc |
| --- | --- | --- |
| Identidade & acesso | Login (Google/NextAuth), aprovação de conta, papéis (CLIENTE/PARCERIA/GESTORA/ADMIN), consentimento, gates de rota | [`docs/features/identidade-acesso.md`](docs/features/identidade-acesso.md) |
| Desafios | Desafios mensais gamificados: itens diários, bônus, desafios surpresa, comprovação por foto, ranking, emblemas, jornada antes/depois, resultado final congelado (`ResultadoDesafio`), histórico de desafios anteriores e relatório no painel | [`docs/features/desafios.md`](docs/features/desafios.md) |
| Pacotes | Catálogo de tipos de sessão/pacote e o controle de quantas sessões cada cliente já realizou do pacote contratado | [`docs/features/pacotes.md`](docs/features/pacotes.md) |
| Medidas | Registro de medidas corporais da cliente e a visão dessas medidas pela parceria vinculada | [`docs/features/medidas.md`](docs/features/medidas.md) |
| Parcerias | Vínculo cliente↔parceria (criado pela gestora), perfil da parceria, envio de planos de treino/dieta em PDF | [`docs/features/parcerias.md`](docs/features/parcerias.md) |
| Feed | Posts, curtidas, comentários, post fixado ("destaque") no topo, página de cada post (`/feed/[postId]`) | [`docs/features/feed.md`](docs/features/feed.md) |
| Perfil | Perfil público (visível para outras clientes conforme escolhas de privacidade) e autoedição do próprio perfil | [`docs/features/perfil.md`](docs/features/perfil.md) |
| Notificações | Avisos dentro do app (comentário, curtida, desafio novo/encerrado, comprovação aprovada/rejeitada, conta e foto aguardando aprovação, plano recebido), sino com contador e página `/notificacoes` | [`docs/features/notificacoes.md`](docs/features/notificacoes.md) |

## Padrões-chave

Estes padrões se repetem em quase toda Server Action do projeto — vale conhecê-los antes de mexer em qualquer feature.

### `executarAction` / `AppError` (`src/lib/actions/executar-action.ts`)

Toda Server Action envolve seu corpo em `executarAction(async () => { ... })`. Isso garante que:
- Sinais internos do Next (`redirect`, `notFound`) continuem funcionando (`unstable_rethrow`).
- Um `throw new AppError("mensagem amigável")` chega ao client exatamente com essa mensagem — inclusive as validações de upload em `src/lib/storage/*` (formato/tamanho de arquivo, assinatura `%PDF-` do plano) e as cotas de `src/lib/storage/cotas.ts`, que lançam `AppError` para isso.
- Qualquer outro erro (bug, erro do Prisma, uma variável de ambiente obrigatória ausente) vira a mensagem genérica `"Não foi possível concluir a ação."` no client, e o erro real é logado no servidor com `console.error`.

### `useAcaoComErro` (`src/hooks/use-acao-com-erro.ts`)

Hook client-side usado por quase todo formulário/botão que chama uma Server Action: controla `isPending` (via `useTransition`) e `erro`, exibindo `error.message` na tela quando a action lança — seguro porque toda Server Action já passa por `executarAction`. Exceção ao padrão "action + `revalidatePath`": `BotaoCurtir` (`src/app/feed/botao-curtir.tsx`) atualiza a curtida de forma otimista e `alternarCurtida` devolve `{ curtiu, total }` sem revalidar o feed (ver `docs/features/feed.md`, "Fluxo: curtir").

### Gates de acesso (`src/lib/auth/`)

- `requererSessao()` — exige sessão válida de conta com status `ATIVO`, lança `AppError("Acesso negado")` senão (`requererPapel` e `requererAcessoPainel` também exigem `ATIVO`).
- `requererPapel(["CLIENTE"])` / `requererPapel(["GESTORA", "ADMIN"])` — exige que a sessão tenha pelo menos um dos papéis informados.
- `requererAcessoPainel()` — atalho para `requererPapel(["GESTORA", "ADMIN"])`, usado em quase toda action de `painel/*`.
- `requererAcessoPainelOuRedirecionar()` — mesma regra, mas redireciona para `/` em vez de lançar; é a variante para **leitura** (queries e `page.tsx` do painel).
- `requererSessaoOuRedirecionar()` — mesma regra de `requererSessao`, redirecionando para `/`; variante de **leitura** fora do painel (`/notificacoes` e `/feed/[postId]`, page e query).
- Essas funções (em `src/lib/auth/requerer-acesso-painel.ts`) são para uso **dentro de Server Actions, queries e pages** (as três primeiras lançam erro; as `OuRedirecionar` redirecionam). As funções booleanas equivalentes para uso em **Server Components/layouts** (que redirecionam em vez de lançar) ficam em `src/lib/auth/pode-acessar-painel.ts`: `podeAcessarPainel`, `podeAcessarAreaCliente`, `podeAcessarAreaParceria`, `podeAcessarDesafiosCliente`.

### Autorização perto dos dados

Toda query, page e action que lê ou altera dado protegido chama o gate correspondente no início. Layout e middleware não são barreira de segurança.

Exceção deliberada: o funil de entrada atende contas que ainda não estão `ATIVO`, então `aceitarTermo` (`/bem-vinda`, usa `auth()` direto), o polling de `/aguardando-aprovacao` (`useSession`), `/conta-suspensa` e `sair()` não passam por esses gates. Tabelas de quem usa cada gate em `docs/architecture.md` ("Gates de acesso").

### Nome exibido para outra usuária (`src/lib/nome-exibicao.ts`)

Quando uma usuária aparece na tela de outra (ranking e pódio dos desafios anteriores, notificações, `cliente/parcerias`, `cliente/planos`, `parceria/medidas`, `parceria/planos`), use `nomeParaExibicao(nome)`, que cai para `"Membra da comunidade"` quando não há nome, e não selecione `email` na query. Só as telas do painel mostram `name ?? email`. Detalhes em `docs/architecture.md`.

### Confirmação com `DialogoConfirmacao` (`src/components/dialogo-confirmacao.tsx`)

Não use `window.confirm`. Para pedir confirmação antes de uma ação destrutiva use `BotaoComConfirmacao` (`src/components/botao-com-confirmacao.tsx`, botão + diálogo + erro da action) ou, para um gatilho próprio, `DialogoConfirmacao({ gatilho, mensagem, titulo?, onConfirmar })`, um `AlertDialog` acessível em que `onConfirmar` só roda em "Confirmar". Nos testes, use `confirmarDialogo`/`cancelarDialogo` (`src/test-utils/dialogo-confirmacao.ts`). Detalhes em `docs/architecture.md`.

### Notificações (`src/lib/notificacoes/`)

Para avisar alguém, chame `agendarNotificacao(() => notificar...(...))` **depois** da escrita principal da action. `agendarNotificacao` usa `after()` de `next/server` (roda depois da resposta; fora de requisição roda na hora, sem `await`), e as funções de `notificar.ts` (`notificar`, `notificarAgrupado`, `notificarClientesAtivas`, `notificarClientesAtivasPorChave`, `notificarGestao`) são de melhor esforço: falha vira `console.error` e nunca derruba a action. O `link` precisa ser rota interna (`/...`), e a notificação não guarda texto: a frase é montada na leitura por `textoDaNotificacao`. Tipos, gatilhos e agrupamento em `docs/features/notificacoes.md`.

### Foto com prévia e rotação (`SeletorDeFoto`)

Todo campo de foto usa `SeletorDeFoto` (`src/components/seletor-de-foto.tsx`, prévia + "Girar"), exceto a comprovação de item de desafio, que tem prévia própria. A rotação chega no campo `rotacao`; a action lê com `lerRotacao` (allowlist 0/90/180/270, senão `AppError`) antes do upload e repassa ao módulo de storage, e `comprimirImagem` aplica a orientação EXIF e depois a rotação escolhida. Detalhes em `docs/architecture.md` ("Orientação e rotação na compressão").

### Pontuação oficial dos desafios (`src/lib/desafios/pontuacao.ts`)

`calcularPontuacao(desafioId, periodo?)` é a única fonte de pontos (marcações validadas; surpresas validadas só no geral) e `comPosicoes` dá a posição de competição (empate: 1, 1, 3). Ranking da cliente, emblemas de ranking, o `ResultadoDesafio` congelado no `encerrarDesafio`, o script `scripts/backfill-resultados-desafio.ts` e o fallback do pôster de comemoração (`obterDesempenhoNoDesafio`, quando o desafio não tem `ResultadoDesafio`) usam as duas. Não recalcule pontos em outro lugar. Detalhes em `docs/features/desafios.md`.

### Padrão "um ativo por vez"

Três models usam o mesmo padrão — um booleano `ativo`/`destaque` que só pode ser `true` para no máximo um registro por vez dentro de um escopo:

| Model | Campo | Escopo | Onde é garantido |
| --- | --- | --- | --- |
| `Desafio` | `ativo` | Global (só um desafio ativo no sistema todo) | Checagem manual antes de criar/reabrir (`findFirst({ where: { ativo: true }})` + `AppError` se já existir) — **não** é uma constraint de banco, é lógica de aplicação em `src/app/painel/desafios/actions.ts` |
| `CicloPacote` | `ativo` | Por cliente | `$transaction` que primeiro desativa (`arquivadoEm: new Date()`) todos os ciclos ativos da cliente e depois cria o novo, em `src/app/painel/membros/[membroId]/actions.ts:vincularPacote` |
| `Post` | `destaque` | Global (só um post fixado no feed todo) | `$transaction` que zera `destaque` de todos antes de marcar o novo, em `src/app/feed/actions.ts` (`criarPost` e `alternarDestaque`) |

Em nenhum dos três casos existe um índice único parcial no banco garantindo isso — é responsabilidade da lógica de aplicação (transação ou checagem antes de escrever). Ao adicionar um novo caminho de escrita para esses campos, replique o mesmo cuidado.

### `ImagemSensivel` (`src/components/imagem-sensivel.tsx`)

Wrapper de `next/image` que força `unoptimized`, para que fotos corporais e comprovantes sejam servidos direto pela signed URL do R2 (expira em 5 minutos), sem passar pelo otimizador `/_next/image`. Use-o em toda tela que exiba foto de evolução, foto de jornada (antes/depois) ou comprovante de desafio — inclusive imagem de post com `fotoEvolucaoId`. Imagens não sensíveis (foto de perfil, upload próprio de post) continuam com `next/image`. Lista de usos em `docs/architecture.md`.

### URL assinada efêmera vs. cacheável (`src/lib/storage/objetos.ts`)

- `gerarUrlAssinada(chave)` — expira em 300s e muda a cada chamada. Use para o mesmo conteúdo que vai em `ImagemSensivel` (fotos de evolução, imagem de post com `fotoEvolucaoId`, jornada, comprovantes) e para o PDF de plano.
- `gerarUrlAssinadaCacheavel(chave)` — assina a partir do início da hora cheia e expira em 7200s, então devolve a **mesma** URL durante a hora, o que deixa o navegador e o otimizador do Next reaproveitarem a imagem. Usada para foto de perfil (cliente e parceria, ranking de desafios) e imagem de post com upload próprio (`src/app/feed/queries.ts` e `src/app/perfil/[clienteId]/queries.ts` escolhem por post, olhando `fotoEvolucaoId`).

Detalhes e lista de chamadores em `docs/architecture.md` ("Dois tipos de URL assinada").

### Cotas de upload (`src/lib/storage/cotas.ts`)

Três actions conferem uma cota por usuária **antes** de subir o arquivo ao R2; estourada, a função lança `AppError` com a mensagem do limite e nada é enviado:

| Função | Limite | Chamada em |
| --- | --- | --- |
| `garantirCotaFotosEvolucao` | 100 `FotoEvolucao` por cliente, no total | `enviarFoto` (`src/app/cliente/fotos/actions.ts`) |
| `garantirCotaPostsComImagem` | 10 posts com upload de imagem em 24h por autora (posts com `fotoEvolucaoId` não contam) | `criarPost` (`src/app/feed/actions.ts`), só com arquivo novo |
| `garantirCotaPlanos` | 5 `PlanoRecebido` em 24h por parceria | `enviarPlano` (`src/app/parceria/planos/actions.ts`) |

`editarPost` não confere cota porque a troca de imagem apaga a antiga. O PDF de plano tem limite de 5MB e precisa começar com `%PDF-` (`src/lib/storage/planos.ts`). Detalhes em `docs/architecture.md` ("Cotas de upload por usuária").

### Consistência banco ↔ R2 (`apagarObjetoEmMelhorEsforco`)

O banco é a fonte da verdade: na dúvida, o app prefere deixar um objeto órfão no R2 (logado) a deixar uma linha apontando para arquivo inexistente. Toda remoção de objeto feita por action passa por `apagarObjetoEmMelhorEsforco(chave, contexto)` (`src/lib/storage/objetos.ts`), que chama `deletarObjeto` num `try/catch` e só faz `console.error` em caso de falha, sem relançar. Três formatos:

| Formato | Ordem | Actions |
| --- | --- | --- |
| Upload novo com compensação | Upload → escrita no banco em `try`; se o banco falhar, apaga o objeto novo e relança o erro | `enviarFoto`, `criarPost` (só upload próprio), `enviarPlano`, `marcarItemComFoto`, `participarDesafioSurpresa`, `enviarFotoJornada` |
| Substituição | Upload do novo → `update`/`upsert` → só então apaga o antigo; se o banco falhar, apaga o novo e mantém o antigo | `atualizarPerfil`, `atualizarPerfilParceria`, `enviarFotoJornada`, `editarPost` (não apaga o antigo se for foto de evolução) |
| Exclusão | Banco primeiro, R2 depois (quando há cascade, as chaves são listadas antes do `delete`) | `excluirFoto`, `apagarPost`, `deletarMembro` (lista as chaves, deleta o `User`, depois apaga os objetos deduplicados), aprovar/rejeitar comprovação (`painel/aprovacoes`, `painel/desafios/[desafioId]`; aprovar zera `fotoChave` no mesmo `update`), `removerCategoria`/`removerItem`/`removerDesafioSurpresa` |

Ao criar um novo caminho que grave chave de arquivo no banco, siga um desses formatos. Detalhes em `docs/architecture.md` ("Consistência entre banco e R2").

### Foto de evolução ↔ post

Só `FotoEvolucao` com `publica = true` pode ser anexada a um `Post` (`criarPost` rejeita a privada). Tornar a foto privada ou excluí-la apaga, numa `$transaction`, os posts com aquele `fotoEvolucaoId` da própria cliente (`deleteMany({ where: { fotoEvolucaoId, autorId: session.user.id } })`, em `src/app/cliente/fotos/actions.ts`). Ao criar um novo caminho que anexe ou exponha foto de evolução, mantenha essa regra. Detalhes em `docs/features/feed.md` e `docs/features/perfil.md`.

## Sincronização da documentação

Ao concluir uma mudança que altere o comportamento do sistema (model ou campo do Prisma, migration, rota, Server Action, gate de acesso, módulo de storage, variável de ambiente ou dependência) e antes de commitar, execute o agente `doc-sync-onboarding` para atualizar `CLAUDE.md` e `docs/`. Não execute para ajustes que não mudam comportamento (testes, estilo, textos, refatoração interna).

O repositório é público: nunca registre vulnerabilidades nem proteções ausentes em arquivo versionado.

## Mapa de dependências (graphify, opcional)

Se o `graphify` estiver instalado (`graphify --version`), antes de alterar uma função ou componente usado em vários lugares:

1. Atualize o grafo: `graphify update .` (não usa API).
2. Rode `graphify affected "nome()" --depth 1` para ver quem é impactado e `graphify explain "nome()"` para ver o que ele usa.

Nunca leia `graphify-out/graph.json` diretamente (é grande); use os comandos acima. O grafo cobre chamadas e imports de código. Não cobre tipos, models do Prisma nem testes, e um resultado vazio não prova que nada usa o símbolo. Para tipos e campos do Prisma use `npm run typecheck`, e confirme com `grep -rn` antes de concluir que nada mais o usa.

Ao afirmar que um símbolo não é referenciado fora de `src/`, busque em todos os tipos de arquivo (sem `--include`), porque `docs/`, `specs/` e os agentes citam nomes de função.
