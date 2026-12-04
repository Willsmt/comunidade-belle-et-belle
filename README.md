# Comunidade Belle et Belle

Aplicativo web da comunidade fechada de acompanhamento fitness/estética da Belle et Belle. Clientes entram com a conta Google, aguardam aprovação da gestora e então têm acesso a:

- **Feed** social com posts, curtidas, comentários e post fixado
- **Desafios** mensais gamificados (itens diários, bônus, comprovação por foto, ranking e emblemas)
- **Medidas** corporais e fotos de evolução
- **Pacotes** de sessões contratados, com controle das sessões realizadas
- **Parcerias** com profissionais (nutricionista, personal trainer) que acompanham as medidas e enviam planos em PDF

A gestora administra tudo isso por um painel próprio (aprovações, membros, vínculos, desafios e pacotes).

## Stack

- [Next.js](https://nextjs.org) 16 (App Router) + React 19
- Tailwind CSS v4 + shadcn/ui
- Prisma 7 com `@prisma/adapter-pg` sobre PostgreSQL ([Neon](https://neon.tech))
- NextAuth v5 com login Google e sessão em banco
- Cloudflare R2 (via AWS SDK v3) para fotos e PDFs
- Vitest para testes unitários e de integração

## Pré-requisitos

- Node.js 22
- npm
- Docker (só para os testes de integração)
- Um banco PostgreSQL, um app OAuth no Google Cloud e um bucket no Cloudflare R2

## Configuração

1. Instale as dependências (o `postinstall` já gera o Prisma Client):

   ```bash
   npm install
   ```

2. Crie o `.env` na raiz com as variáveis abaixo:

   ```bash
   DATABASE_URL=
   AUTH_SECRET=
   AUTH_GOOGLE_ID=
   AUTH_GOOGLE_SECRET=
   R2_ACCOUNT_ID=
   R2_ACCESS_KEY_ID=
   R2_SECRET_ACCESS_KEY=
   R2_BUCKET_NAME=
   ```

   No Google Cloud, cadastre `http://localhost:3000/api/auth/callback/google` como URI de redirecionamento autorizado.

3. Crie o `.env.local` com um `DATABASE_URL` de desenvolvimento. O `next dev` dá prioridade a ele, o que evita escrever no banco de produção sem querer.

4. Aplique as migrations e suba o servidor:

   ```bash
   npm run db:migrate
   npm run dev
   ```

   O app fica em [http://localhost:3000](http://localhost:3000).

Mais detalhes sobre qual arquivo `.env*` é carregado em cada comando estão no [`CLAUDE.md`](CLAUDE.md#variáveis-de-ambiente).

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e servidor de produção |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| `npm test` | Testes unitários e de componente |
| `npm run test:watch` | Testes em modo watch |
| `npm run test:integration` | Aplica as migrations no banco de teste e roda os testes de integração |
| `npm run db:generate` | Gera o Prisma Client em `src/generated/prisma` |
| `npm run db:migrate` | Cria/aplica migrations em desenvolvimento |
| `npm run db:deploy` | Aplica migrations existentes (usado no CI) |

### Scripts de manutenção (`scripts/`)

Rodados manualmente, contra o banco do `DATABASE_URL` do `.env` (carregado por `dotenv/config`). Confira o banco antes de gravar.

| Script | O que faz |
| --- | --- |
| `scripts/backfill-resultados-desafio.ts` | Congela o resultado final (`ResultadoDesafio`) dos desafios encerrados que ainda não têm. Por padrão só simula e imprime um relatório (inclusive divergências com o emblema de campeã, que nunca são corrigidas); grava só com `--aplicar --host=<host do DATABASE_URL>`. Desafio sem participantes é relatado, não gravado. Detalhes em [`docs/features/desafios.md`](docs/features/desafios.md#backfill-do-resultado-congelado) |
| `scripts/backfill-papel-cliente.ts` | Dá o papel `CLIENTE` às contas `ATIVO` que não têm nenhum papel. Grava direto, sem modo de simulação |

## Testes de integração

Rodam contra um Postgres real em Docker, na porta 5435:

```bash
cp .env.test.example .env.test
docker compose -f docker-compose.test.yml up -d
npm run test:integration
```

## CI

O GitHub Actions (`.github/workflows/ci.yml`) roda lint, typecheck, testes unitários, testes de integração e build em todo push na `main` e em todo pull request.

## Documentação

- [`CLAUDE.md`](CLAUDE.md): visão geral, padrões-chave e convenções
- [`docs/index.md`](docs/index.md): índice da documentação
- [`docs/architecture.md`](docs/architecture.md): autenticação, gates de acesso e integrações
- [`docs/database.md`](docs/database.md): modelo de dados
- [`docs/features/`](docs/features/): uma página por feature
