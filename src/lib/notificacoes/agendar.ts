import { after } from "next/server";

// Roda a notificação depois da resposta (after/waitUntil na Vercel), sem
// somar latência à ação. Fora de uma requisição (scripts, testes de
// integração) o after() lança — aí executa na hora, sem esperar.
export function agendarNotificacao(tarefa: () => Promise<unknown>): void {
  const executar = () =>
    tarefa().catch((erro) => console.error("Notificação agendada falhou:", erro));
  try {
    after(executar);
  } catch {
    void executar();
  }
}
