import {
  contarCadastrosSemTermo,
  listarPendentes,
  listarComprovacoesPendentes,
} from "./queries";
import { rejeitarConta, rejeitarMarcacaoItem } from "./actions";
import { rejeitarParticipacao } from "../desafios/[desafioId]/actions";
import { BotaoAprovarParticipacao } from "../desafios/[desafioId]/botao-aprovar-participacao";
import { BotaoComConfirmacao } from "@/components/botao-com-confirmacao";
import { FotoComZoom } from "@/components/foto-com-zoom";
import { BotaoAprovarConta } from "./botao-aprovar-conta";
import { BotaoAprovarMarcacaoItem } from "./botao-aprovar-marcacao-item";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ImagemSensivel } from "@/components/imagem-sensivel";
import { requererAcessoPainelOuRedirecionar } from "@/lib/auth/requerer-acesso-painel";

// Comprovação de desafio encerrado não pode mais ser aprovada (o resultado
// está congelado): só descartar, sem avisar a cliente.
const MENSAGEM_DESCARTAR =
  "Descartar essa comprovação? O desafio já foi encerrado, então ela é removida sem pontuar e a cliente não é avisada.";

function BadgeDesafioEncerrado() {
  return <Badge variant="outline">Desafio encerrado</Badge>;
}

// Só a contagem: quem ainda não aceitou o termo não tem nome, email nem foto
// expostos à gestão, e não pode ser aprovado.
function AvisoCadastrosSemTermo({ total }: { total: number }) {
  if (total === 0) {
    return null;
  }
  return (
    <section aria-label="Cadastros sem termo aceito" className="mt-6">
      <p className="text-sm text-muted-foreground">
        {total === 1
          ? "1 cadastro ainda não aceitou o termo."
          : `${total} cadastros ainda não aceitaram o termo.`}{" "}
        Eles entram na fila assim que aceitarem.
      </p>
    </section>
  );
}

export default async function AprovacoesPage() {
  await requererAcessoPainelOuRedirecionar();

  const [pendentes, { itens, participacoesSurpresa }, cadastrosSemTermo] = await Promise.all([
    listarPendentes(),
    listarComprovacoesPendentes(),
    contarCadastrosSemTermo(),
  ]);

  const semNadaPendente =
    pendentes.length === 0 && itens.length === 0 && participacoesSurpresa.length === 0;

  if (semNadaPendente) {
    return (
      <main className="mx-auto w-full max-w-lg px-4 py-6">
        <h1 className="font-heading text-2xl text-foreground">Aprovações pendentes</h1>
        <p className="mt-6 text-sm text-muted-foreground">
          Nenhum pedido pendente no momento.
        </p>
        <AvisoCadastrosSemTermo total={cadastrosSemTermo} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-6">
      <h1 className="font-heading text-2xl text-foreground">Aprovações pendentes</h1>

      {pendentes.length > 0 && (
        <>
          <h2 className="mt-6 font-heading text-lg text-foreground">Contas</h2>
          <ul className="mt-2 flex flex-col gap-4">
            {pendentes.map((usuario) => (
              <li key={usuario.id}>
                <Card>
                  <CardContent className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-foreground">
                      {usuario.name ?? usuario.email}
                    </span>
                    <div className="flex items-center gap-2">
                      <BotaoAprovarConta userId={usuario.id} />
                      <BotaoComConfirmacao
                        label="Rejeitar"
                        mensagemConfirmacao={`Rejeitar o pedido de ${usuario.name ?? usuario.email}? Essa ação não pode ser desfeita.`}
                        action={rejeitarConta.bind(null, usuario.id)}
                      />
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      <AvisoCadastrosSemTermo total={cadastrosSemTermo} />

      {itens.length > 0 && (
        <>
          <h2 className="mt-6 font-heading text-lg text-foreground">Comprovações de item</h2>
          <ul className="mt-2 flex flex-col gap-4">
            {itens.map((marcacao) => (
              <li key={marcacao.id}>
                <Card>
                  <CardContent className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {marcacao.cliente.name ?? marcacao.cliente.email}
                      </span>
                      <Badge className="bg-primary text-primary-foreground">
                        {marcacao.item.descricao} · {marcacao.item.pontos} pts
                      </Badge>
                    </div>
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                      {marcacao.item.categoria.desafio.titulo}
                      {!marcacao.item.categoria.desafio.ativo && <BadgeDesafioEncerrado />}
                    </p>
                    {marcacao.fotoUrl && (
                      <FotoComZoom
                        src={marcacao.fotoUrl}
                        alt="Comprovação enviada pela cliente"
                      >
                        <ImagemSensivel
                          src={marcacao.fotoUrl}
                          alt="Comprovação enviada pela cliente"
                          width={400}
                          height={400}
                          sizes="(min-width: 512px) 400px, 100vw"
                          style={{ width: "100%", height: "auto" }}
                          className="rounded-lg object-cover"
                        />
                      </FotoComZoom>
                    )}
                    <div className="flex items-center gap-2">
                      {marcacao.item.categoria.desafio.ativo ? (
                        <>
                          <BotaoAprovarMarcacaoItem marcacaoId={marcacao.id} />
                          <BotaoComConfirmacao
                            label="Rejeitar"
                            mensagemConfirmacao="Rejeitar essa comprovação? A marcação será removida e a cliente pode marcar de novo."
                            action={rejeitarMarcacaoItem.bind(null, marcacao.id)}
                          />
                        </>
                      ) : (
                        <BotaoComConfirmacao
                          label="Descartar"
                          mensagemConfirmacao={MENSAGEM_DESCARTAR}
                          action={rejeitarMarcacaoItem.bind(null, marcacao.id)}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      {participacoesSurpresa.length > 0 && (
        <>
          <h2 className="mt-6 font-heading text-lg text-foreground">Desafio surpresa</h2>
          <ul className="mt-2 flex flex-col gap-4">
            {participacoesSurpresa.map((participacao) => (
              <li key={participacao.id}>
                <Card>
                  <CardContent className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {participacao.cliente.name ?? participacao.cliente.email}
                      </span>
                      <Badge className="bg-primary text-primary-foreground">
                        {participacao.desafioSurpresa.titulo} ·{" "}
                        {participacao.desafioSurpresa.pontos} pts
                      </Badge>
                    </div>
                    {!participacao.desafioSurpresa.desafio.ativo && (
                      <p className="text-xs text-muted-foreground">
                        <BadgeDesafioEncerrado />
                      </p>
                    )}
                    {!participacao.fotoChave && (
                      <p className="text-sm text-muted-foreground">
                        Sem foto — participação declarada pela cliente
                      </p>
                    )}
                    {participacao.fotoUrl && (
                      <FotoComZoom
                        src={participacao.fotoUrl}
                        alt="Comprovação enviada pela cliente"
                      >
                        <ImagemSensivel
                          src={participacao.fotoUrl}
                          alt="Comprovação enviada pela cliente"
                          width={400}
                          height={400}
                          sizes="(min-width: 512px) 400px, 100vw"
                          style={{ width: "100%", height: "auto" }}
                          className="rounded-lg object-cover"
                        />
                      </FotoComZoom>
                    )}
                    <div className="flex items-center gap-2">
                      {participacao.desafioSurpresa.desafio.ativo ? (
                        <>
                          <BotaoAprovarParticipacao participacaoId={participacao.id} />
                          <BotaoComConfirmacao
                            label="Rejeitar"
                            mensagemConfirmacao="Rejeitar essa participação? Ela será removida e a cliente pode enviar de novo."
                            action={rejeitarParticipacao.bind(null, participacao.id)}
                          />
                        </>
                      ) : (
                        <BotaoComConfirmacao
                          label="Descartar"
                          mensagemConfirmacao={MENSAGEM_DESCARTAR}
                          action={rejeitarParticipacao.bind(null, participacao.id)}
                        />
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
