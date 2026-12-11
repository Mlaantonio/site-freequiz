"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { pusherClient } from "@/lib/pusher-client";
import { CheckCircle2, XCircle, Trophy, ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { AVATARS, preloadAvatars } from "@/lib/avatars";
import { preloadSounds, playSound, unlockSounds } from "@/lib/sound";
import { BrandLogo } from "@/components/BrandLogo";

type Question = {
  id: string;
  text: string;
  timeLimit: number;
  options: { id: string; text: string; order: number }[];
};

const BUTTON_STYLES = [
  "bg-rose-600 active:bg-rose-700",
  "bg-blue-600 active:bg-blue-700",
  "bg-amber-500 text-pine-950 active:bg-amber-600",
  "bg-emerald-600 active:bg-emerald-700",
];

// Sessão salva no celular para reconectar após recarregar a página
const SESSION_KEY = "quiz-player-session";
type PlayerSession = { pin: string; playerId: string };

function readSession(urlPin: string): PlayerSession | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    if (!saved?.pin || !saved?.playerId) return null;
    // Só reconecta se o link aberto for da mesma sala (ou não tiver PIN)
    if (urlPin && urlPin !== saved.pin) return null;
    return saved;
  } catch {
    return null;
  }
}

function JogadorContent() {
  const searchParams = useSearchParams();
  const initialPin = searchParams.get("pin") || "";

  const [savedSession] = useState(() => readSession(initialPin));
  const [restoring, setRestoring] = useState(savedSession !== null);
  const [pin, setPin] = useState(savedSession?.pin ?? initialPin);
  const [nickname, setNickname] = useState("");
  const [avatarIndex, setAvatarIndex] = useState(0);
  const avatar = AVATARS[avatarIndex];

  // Troca o avatar (-1 = anterior, +1 = próximo) com som de seleção
  function changeAvatar(step: number) {
    playSound("select", 0.6);
    setAvatarIndex((i) => (i + step + AVATARS.length) % AVATARS.length);
  }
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

  // Pré-carrega os sons do jogo e todos os avatares do seletor
  useEffect(() => {
    preloadSounds();
    preloadAvatars();
  }, []);

  // Reconecta o jogador após recarregar a página
  useEffect(() => {
    if (!savedSession) return;
    let cancelled = false;

    fetch(`/api/rooms/${savedSession.pin}/player/${savedSession.playerId}`)
      .then(async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          // Jogador ou sala não existem mais: volta para a tela de entrada
          if (res.status === 404) localStorage.removeItem(SESSION_KEY);
          return;
        }

        const data = await res.json();
        if (cancelled) return;

        setNickname(data.player.nickname);
        const idx = AVATARS.indexOf(data.player.avatar);
        setAvatarIndex(idx === -1 ? 0 : idx);
        setMyRank(data.rank);

        if (data.roomStatus === "IN_PROGRESS" && data.question) {
          setCurrentQuestion(data.question);
          if (data.answer) {
            setAnswerResult(data.answer);
            setGameState("ANSWERED");
          } else if (data.timeUp) {
            setAnswerResult({ isCorrect: false, pointsEarned: 0 });
            setGameState("ANSWERED");
          } else {
            setGameState("QUESTION");
          }
        } else if (data.roomStatus === "LEADERBOARD") {
          setGameState("LEADERBOARD");
        } else if (data.roomStatus === "FINISHED") {
          setGameState("FINISHED");
        } else {
          setGameState("LOBBY");
        }

        setPlayerId(data.player.id);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });

    return () => {
      cancelled = true;
    };
  }, [savedSession]);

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
        body: JSON.stringify({ nickname, avatar }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Não foi possível entrar na sala.");
        setJoining(false);
        return;
      }

      setPlayerId(data.player.id);
      setGameState("LOBBY");
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ pin, playerId: data.player.id } satisfies PlayerSession)
      );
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

  // Enquanto reconecta, evita mostrar o formulário de entrada
  if (restoring) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-pine-300">
        Reconectando à sala...
      </div>
    );
  }

  // Tela 1: Formulário de entrada (PIN + Apelido)
  if (!playerId) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4 text-pine-100">
        <form
          onSubmit={handleJoin}
          className="w-full max-w-sm space-y-4 rounded-2xl border border-pine-800 bg-pine-900 p-6 shadow-xl"
        >
          <div className="flex justify-center">
            <BrandLogo size="md" />
          </div>
          <h1 className="text-gold text-center text-2xl font-black uppercase">
            Entrar no Quiz
          </h1>

          {error && (
            <div className="rounded-lg bg-red-500/15 p-3 text-center text-sm text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase text-pine-400">
              PIN da Sala
            </label>
            <input
              type="text"
              required
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              className="mt-1 w-full rounded-xl border border-pine-700 bg-pine-950 p-3 text-center font-mono text-xl font-bold tracking-widest text-white"
            />
          </div>

          <div>
            <label className="block text-center text-xs font-semibold uppercase text-pine-400">
              Escolha seu Avatar
            </label>
            <div className="mt-2 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => changeAvatar(-1)}
                aria-label="Avatar anterior"
                className="rounded-full border border-pine-700 bg-pine-800 p-3 text-white transition hover:bg-pine-700 active:scale-90"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>

              <Avatar
                id={avatar}
                size={144}
                alt={`Avatar ${avatarIndex + 1}`}
                priority
                className="border-4 border-noel-500 shadow-lg shadow-noel-500/30"
              />

              <button
                type="button"
                onClick={() => changeAvatar(1)}
                aria-label="Próximo avatar"
                className="rounded-full border border-pine-700 bg-pine-800 p-3 text-white transition hover:bg-pine-700 active:scale-90"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-pine-500">
              {avatarIndex + 1} de {AVATARS.length}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-pine-400">
              Seu Apelido no Pódio
            </label>
            <input
              type="text"
              required
              maxLength={20}
              placeholder="Ex: Jalim"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="mt-1 w-full rounded-xl border border-pine-700 bg-pine-950 p-3 text-center text-lg font-bold text-white"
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
    <div className="flex min-h-screen flex-col justify-between p-4 text-pine-100">
      <header className="flex items-center justify-between border-b border-pine-800 pb-3 text-sm">
        <span className="flex items-center gap-2 font-bold text-noel-400">
          <Avatar id={avatar} size={32} />
          {nickname}
        </span>
        <span className="font-mono text-pine-400">PIN: {pin}</span>
      </header>

      <main className="my-auto py-6">
        {gameState === "LOBBY" && (
          <div className="text-center">
            <div className="mx-auto mb-4 h-12 w-12 animate-pulse rounded-full bg-emerald-500/20 p-3 text-emerald-400">
              ✓
            </div>
            <h2 className="text-2xl font-extrabold">Você está na sala!</h2>
            <p className="mt-2 text-pine-400">
              Veja seu nome na tela principal e aguarde o início.
            </p>
          </div>
        )}

        {gameState === "QUESTION" && currentQuestion && (
          <div className="space-y-4">
            {/* O texto da pergunta aparece só na tela do apresentador */}
            <p className="text-center text-sm font-semibold uppercase tracking-wide text-pine-400">
              Leia a pergunta na tela principal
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
              <p className="text-lg font-semibold text-pine-300">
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
                <p className="text-pine-400">0 pontos nesta rodada</p>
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
              <div className="mt-4 rounded-2xl border border-pine-800 bg-pine-900 p-6">
                <Avatar id={avatar} size={96} className="mx-auto mb-3 border-4 border-amber-400/60" />
                <p className="text-sm text-pine-400">Sua colocação atual</p>
                <p className="mt-1 text-4xl font-black text-amber-400">
                  {myRank.position}º lugar
                </p>
                <p className="mt-2 font-mono text-lg font-bold text-noel-400">
                  {myRank.score} pontos acumulados
                </p>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="flex justify-center opacity-80">
        <BrandLogo size="sm" />
      </footer>
    </div>
  );
}

export default function JogarPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-6 text-white">Carregando sala...</div>}>
      <JogadorContent />
    </Suspense>
  );
}