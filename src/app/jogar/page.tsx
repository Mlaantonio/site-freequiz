"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { pusherClient } from "@/lib/pusher-client";
import { CheckCircle2, XCircle, Trophy } from "lucide-react";
import { preloadSounds, playSound, unlockSounds } from "@/lib/sound";

type Question = {
  id: string;
  text: string;
  timeLimit: number;
  options: { id: string; text: string; order: number }[];
};

const BUTTON_STYLES = [
  "bg-rose-600 active:bg-rose-700",
  "bg-blue-600 active:bg-blue-700",
  "bg-amber-500 text-slate-950 active:bg-amber-600",
  "bg-emerald-600 active:bg-emerald-700",
];

function JogadorContent() {
  const searchParams = useSearchParams();
  const initialPin = searchParams.get("pin") || "";

  const [pin, setPin] = useState(initialPin);
  const [nickname, setNickname] = useState("");
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [joining, setJoining] = useState(false);

  const [gameState, setGameState] = useState<
    "LOBBY" | "QUESTION" | "ANSWERED" | "LEADERBOARD" | "FINISHED"
  >("LOBBY");
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [answerResult, setAnswerResult] = useState<{
    isCorrect: boolean;
    pointsEarned: number;
  } | null>(null);
  const [myRank, setMyRank] = useState<{ position: number; score: number } | null>(null);

  // Pré-carrega os sons do jogo
  useEffect(() => {
    preloadSounds();
  }, []);

  // Escuta os eventos da sala assim que o jogador entra
  useEffect(() => {
    if (!playerId || !pin) return;

    const channel = pusherClient.subscribe(`room-${pin}`);

    channel.bind("question-started", (data: { question: Question }) => {
      setCurrentQuestion(data.question);
      setAnswerResult(null);
      setGameState("QUESTION");
    });

    channel.bind(
      "round-leaderboard",
      (data: { leaderboard: { id: string; score: number }[] }) => {
        const idx = data.leaderboard.findIndex((p) => p.id === playerId);
        if (idx !== -1) {
          setMyRank({ position: idx + 1, score: data.leaderboard[idx].score });
        }
        setGameState("LEADERBOARD");
      }
    );

    channel.bind(
      "game-finished",
      (data: { podium: { id: string; score: number }[] }) => {
        const idx = data.podium.findIndex((p) => p.id === playerId);
        if (idx !== -1) {
          setMyRank({ position: idx + 1, score: data.podium[idx].score });
        }
        setGameState("FINISHED");
      }
    );

    return () => {
      pusherClient.unsubscribe(`room-${pin}`);
    };
  }, [playerId, pin]);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    unlockSounds(); // o toque em "Entrar" libera o áudio no celular
    setError("");
    setJoining(true);

    try {
      const res = await fetch(`/api/rooms/${pin}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nickname }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível entrar na sala.");
        setJoining(false);
        return;
      }

      setPlayerId(data.player.id);
      setGameState("LOBBY");
    } catch {
      setError("Erro de rede.");
    } finally {
      setJoining(false);
    }
  }

  async function handleAnswer(optionId: string) {
    if (!playerId || !currentQuestion || gameState !== "QUESTION") return;

    setGameState("ANSWERED");

    const res = await fetch(`/api/rooms/${pin}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        playerId,
        questionId: currentQuestion.id,
        optionId,
      }),
    });

    const data = await res.json();
    if (res.ok) {
      playSound(data.isCorrect ? "correct" : "wrong", 0.8);
      setAnswerResult({
        isCorrect: data.isCorrect,
        pointsEarned: data.pointsEarned,
      });
    }
  }

  // Tela 1: Formulário de entrada (PIN + Apelido)
  if (!playerId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
        <form
          onSubmit={handleJoin}
          className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl"
        >
          <h1 className="text-center text-2xl font-extrabold text-indigo-400">
            Entrar no Quiz
          </h1>

          {error && (
            <div className="rounded-lg bg-red-500/15 p-3 text-center text-sm text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400">
              PIN da Sala
            </label>
            <input
              type="text"
              required
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-center font-mono text-xl font-bold tracking-widest text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-400">
              Seu Apelido no Pódio
            </label>
            <input
              type="text"
              required
              maxLength={20}
              placeholder="Ex: Mario"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-center text-lg font-bold text-white"
            />
          </div>

          <button
            type="submit"
            disabled={joining}
            className="w-full rounded-xl bg-emerald-600 py-3.5 text-lg font-extrabold text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            {joining ? "Entrando..." : "Entrar na Partida"}
          </button>
        </form>
      </div>
    );
  }

  // Tela 2: Conectado, aguardando início ou exibição de respostas
  return (
    <div className="flex min-h-screen flex-col justify-between bg-slate-950 p-4 text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 pb-3 text-sm">
        <span className="font-bold text-indigo-400">{nickname}</span>
        <span className="font-mono text-slate-400">PIN: {pin}</span>
      </header>

      <main className="my-auto py-6">
        {gameState === "LOBBY" && (
          <div className="text-center">
            <div className="mx-auto mb-4 h-12 w-12 animate-pulse rounded-full bg-emerald-500/20 p-3 text-emerald-400">
              ✓
            </div>
            <h2 className="text-2xl font-extrabold">Você está na sala!</h2>
            <p className="mt-2 text-slate-400">
              Veja seu nome na tela principal e aguarde o início.
            </p>
          </div>
        )}

        {gameState === "QUESTION" && currentQuestion && (
          <div className="space-y-4">
            <p className="text-center text-base font-bold text-slate-200">
              {currentQuestion.text}
            </p>
            <div className="grid grid-cols-1 gap-3">
              {currentQuestion.options.map((opt, idx) => (
                <button
                  key={opt.id}
                  onClick={() => handleAnswer(opt.id)}
                  className={`rounded-2xl p-5 text-left text-lg font-extrabold shadow-lg transition active:scale-95 ${
                    BUTTON_STYLES[idx % BUTTON_STYLES.length]
                  }`}
                >
                  {opt.text}
                </button>
              ))}
            </div>
          </div>
        )}

        {gameState === "ANSWERED" && (
          <div className="text-center">
            {!answerResult ? (
              <p className="text-lg font-semibold text-slate-300">
                Calculando pontuação...
              </p>
            ) : answerResult.isCorrect ? (
              <div className="space-y-2">
                <CheckCircle2 className="mx-auto h-16 w-16 text-emerald-400" />
                <h2 className="text-3xl font-black text-emerald-400">Acertou!</h2>
                <p className="font-mono text-2xl font-bold text-white">
                  +{answerResult.pointsEarned} pontos
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <XCircle className="mx-auto h-16 w-16 text-rose-500" />
                <h2 className="text-3xl font-black text-rose-400">Resposta incorreta</h2>
                <p className="text-slate-400">0 pontos nesta rodada</p>
              </div>
            )}
          </div>
        )}

        {(gameState === "LEADERBOARD" || gameState === "FINISHED") && (
          <div className="text-center">
            <Trophy className="mx-auto mb-3 h-14 w-14 text-amber-400" />
            <h2 className="text-2xl font-extrabold">
              {gameState === "FINISHED" ? "Fim de Jogo!" : "Fim da Rodada!"}
            </h2>
            {myRank && (
              <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-900 p-6">
                <p className="text-sm text-slate-400">Sua colocação atual</p>
                <p className="mt-1 text-4xl font-black text-amber-400">
                  {myRank.position}º lugar
                </p>
                <p className="mt-2 font-mono text-lg font-bold text-indigo-400">
                  {myRank.score} pontos acumulados
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="text-center text-xs text-slate-500">QuizLive.io</footer>
    </div>
  );
}

export default function JogarPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950 p-6 text-white">Carregando sala...</div>}>
      <JogadorContent />
    </Suspense>
  );
}