import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { temAlgumPapel } from "@/lib/auth/pode-acessar-painel";
import { obterPostParaExibicao } from "../queries";
import { CartaoPost } from "../cartao-post";

export default async function PostPage({
  params,
}: {
  params: Promise<{ postId: string }>;
}) {
  const { postId } = await params;
  const session = await auth();

  if (!session?.user) {
    return null;
  }

  const post = await obterPostParaExibicao(postId, session.user.id);
  if (!post) {
    notFound();
  }

  const podeModerar = temAlgumPapel(session.user.papeis, ["GESTORA", "ADMIN"]);

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-6">
      <Link
        href="/feed"
        className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft aria-hidden className="size-4" />
        Voltar ao feed
      </Link>
      <div className="mt-4">
        <CartaoPost post={post} usuarioId={session.user.id} podeModerar={podeModerar} />
      </div>
    </main>
  );
}
