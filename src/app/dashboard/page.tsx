import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { LogoutButton } from "@/components/LogoutButton";
import { Lock, Globe, Play, Plus, ShieldCheck } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const auth = await getCurrentUser();

  if (!auth) {
    redirect("/login");
  }

  // Busca todos os quizzes do usuário (privados e públicos)
  const myQuizzes = await prisma.quiz.findMany({
    where: { authorId: auth.user.id },
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { questions: true } },
    },
  });

  // Busca o histórico de sessões/tokens deste usuário
  const sessions = await prisma.accessSession.findMany({
    where: { userId: auth.user.id },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-6">
            <Link href="/" className="text-xl font-extrabold text-indigo-400">
              QuizLive<span className="text-white">.io</span>
            </Link>
            <span className="hidden text-sm text-slate-400 sm:inline">
              Olá, <strong className="text-white">{auth.user.name}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/criar-quiz"
              className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              Novo Quiz
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-6 py-10">
        {/* Seção: Meus Quizzes (Privados e Públicos) */}
        <section>
          <div className="mb-6">
            <h1 className="text-2xl font-bold">Meus Quizzes</h1>
            <p className="text-sm text-slate-400">
              Apenas você pode visualizar e iniciar seus quizzes privados.
            </p>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {myQuizzes.map((quiz) => (
              <div
                key={quiz.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900 p-6"
              >
                <div>
                  <div className="mb-3 flex items-center justify-between">
                    {quiz.isPublic ? (
                      <span className="flex items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
                        <Globe className="h-3 w-3" /> Público
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-400">
                        <Lock className="h-3 w-3" /> Privado
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {quiz._count.questions} perguntas
                    </span>
                  </div>

                  <h2 className="text-lg font-bold">{quiz.title}</h2>
                  <p className="mt-2 text-sm text-slate-400">
                    {quiz.description || "Sem descrição."}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-800 pt-4">
                  <Link
                    href={`/sala/nova?quizId=${quiz.id}`}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
                  >
                    <Play className="h-4 w-4" />
                    Abrir Sala ao Vivo
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Seção: Auditoria de Acessos e Tokens */}
        <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-400" />
            <h2 className="text-lg font-bold">Histórico de Acessos e Sessões</h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-3 pr-4">Status</th>
                  <th className="py-3 pr-4">IP</th>
                  <th className="py-3 pr-4">Criado em</th>
                  <th className="py-3 pr-4">Expira em</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-slate-300">
                {sessions.map((s) => {
                  const expired = s.expiresAt < new Date();
                  const isCurrent = s.id === auth.sessionId;
                  return (
                    <tr key={s.id}>
                      <td className="py-3 pr-4">
                        {isCurrent ? (
                          <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-xs font-semibold text-indigo-300">
                            Sessão Atual
                          </span>
                        ) : s.isRevoked ? (
                          <span className="rounded bg-red-500/20 px-2 py-0.5 text-xs text-red-300">
                            Encerrada
                          </span>
                        ) : expired ? (
                          <span className="rounded bg-slate-700 px-2 py-0.5 text-xs text-slate-300">
                            Expirada
                          </span>
                        ) : (
                          <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">
                            Ativa
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs">{s.ipAddress}</td>
                      <td className="py-3 pr-4">
                        {s.createdAt.toLocaleString("pt-BR")}
                      </td>
                      <td className="py-3 pr-4">
                        {s.expiresAt.toLocaleString("pt-BR")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}