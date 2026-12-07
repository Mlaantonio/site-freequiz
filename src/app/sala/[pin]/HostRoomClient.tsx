"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { QRCodeSVG } from "qrcode.react";
import { pusherClient } from "@/lib/pusher-client";
import {
  Users,
  Play,
  Trophy,
  Clock,
  CheckCircle2,
  ArrowRight,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  preloadSounds,
  playSound,
  unlockSounds,
  isMuted,
  setMuted,
  subscribeMute,
} from "@/lib/sound";
import Link from "next/link";

type Player = { id: string; nickname: string; score: number };
type Question = {
  id: string;
  text: string;
  order: number;
  timeLimit: number;
  points: number;
  options: { id: string; text: string; order: number }[];
};

const OPTION_COLORS = [
  "bg-rose-600 border-rose-400",
  "bg-blue-600 border-blue-400",
  "bg-amber-500 border-amber-300 text-slate-950",
  "bg-emerald-600 border-emerald-400",
];

export function HostRoomClient({
  pin,
  quizTitle,
  initialStatus,
  initialPlayers,
  questions,
}: {
  pin: string;
  quizTitle: string;
  initialStatus: string;
  initialPlayers: Player[];
  questions: Question[];
}) {
  const [status, setStatus] = useState(initialStatus);
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [questionNumber, setQuestionNumber] = useState(0);
  const [timeLeft, setTimeLeft] = useState(0);
  const [answersCount, setAnswersCount] = useState(0);
  const [leaderboard, setLeaderboard] = useState<Player[]>(initialPlayers);
  const [joinUrl, setJoinUrl] = useState("");
  const [loadingAction, setLoadingAction] = useState(false);
  const soundOn = !useSyncExternalStore(subscribeMute, isMuted, () => false);

  // Pré-carrega os sons do jogo
  useEffect(() => {
    preloadSounds();
  }, []);

  function toggleSound() {
    const next = !soundOn;
    setMuted(!next);
    if (next) {
      unlockSounds(); // o clique libera o autoplay do navegador
      playSound("join", 0.5);
    }
  }

  // Monta a URL completa para o QR Code usando o host atual (localhost ou domínio Vercel)
  useEffect(() => {
    setJoinUrl(`${window.location.origin}/jogar?pin=${pin}`);
  }, [pin]);

  // Conecta ao canal Pusher da sala
  useEffect(() => {
    const channel = pusherClient.subscribe(`room-${pin}`);

    channel.bind("player-joined", (data: { player: Player }) => {
      playSound("join", 0.5);
      setPlayers((prev) => {
        if (prev.some((p) => p.id === data.player.id)) return prev;
        return [...prev, data.player];
      });
    });

    channel.bind(
      "question-started",
      (data: { questionNumber: number; question: Question }) => {
        setStatus("IN_PROGRESS");
        setQuestionNumber(data.questionNumber);
        setCurrentQuestion(data.question);
        setTimeLeft(data.question.timeLimit);
        setAnswersCount(0);
      }
    );

    channel.bind("answer-received", (data: { answersCount: number }) => {
      setAnswersCount(data.answersCount);
    });

    channel.bind("round-leaderboard", (data: { leaderboard: Player[] }) => {
      playSound("podium", 0.8);
      setStatus("LEADERBOARD");
      setLeaderboard(data.leaderboard);
    });

    channel.bind("game-finished", (data: { podium: Player[] }) => {
      playSound("podium", 1.0);
      setStatus("FINISHED");
      setLeaderboard(data.podium);
    });

    return () => {
      pusherClient.unsubscribe(`room-${pin}`);
    };
  }, [pin]);

  // Tic-tac nos últimos 5 segundos
  useEffect(() => {
    if (status === "IN_PROGRESS" && timeLeft > 0 && timeLeft <= 5) {
      playSound("tick", 0.4);
    }
  }, [status, timeLeft]);

  // Cronômetro regressivo durante a pergunta ativa
  useEffect(() => {
    if (status !== "IN_PROGRESS" || timeLeft <= 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleShowLeaderboard(); // Exibe o pódio automaticamente ao zerar o tempo
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [status, timeLeft]);

  async function handleNextQuestion() {
    unlockSounds();
    setLoadingAction(true);
    await fetch(`/api/rooms/${pin}/state`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "NEXT_QUESTION" }),
    });
    setLoadingAction(false);
  }

  async function handleShowLeaderboard() {
    setLoadingAction(true);
    await fetch(`/api/rooms/${pin}/state`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SHOW_LEADERBOARD" }),
    });
    setLoadingAction(false);
  }

  return (
    <div className="min-h-screen bg-slate-950 p-6 text-slate-100">
      {/* Barra superior */}
      <header className="mx-auto mb-8 flex max-w-6xl items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            Sala ao Vivo
          </span>
          <h1 className="text-2xl font-bold">{quizTitle}</h1>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={toggleSound}
            title={soundOn ? "Silenciar sons" : "Ativar sons"}
            aria-label={soundOn ? "Silenciar sons" : "Ativar sons"}
            className="rounded-xl border border-slate-700 bg-slate-900 p-3 text-slate-300 transition hover:bg-slate-800 hover:text-white"
          >
            {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
          <div className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-right">
            <span className="block text-[10px] uppercase text-slate-400">PIN da Sala</span>
            <span className="font-mono text-2xl font-black tracking-widest text-emerald-400">
              {pin}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl">
        {/* FASE 1: LOBBY COM QR CODE */}
        {status === "WAITING" && (
          <div className="grid gap-8 md:grid-cols-2">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
              <p className="mb-4 text-sm font-medium text-slate-300">
                Aponte a câmera do celular para entrar na partida:
              </p>

              <div className="rounded-2xl bg-white p-5 shadow-xl">
                {joinUrl && <QRCodeSVG value={joinUrl} size={230} />}
              </div>

              <p className="mt-4 break-all font-mono text-xs text-slate-400">{joinUrl}</p>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900 p-8">
              <div>
                <div className="mb-6 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-xl font-bold">
                    <Users className="h-5 w-5 text-indigo-400" />
                    Jogadores Conectados
                  </h2>
                  <span className="rounded-full bg-indigo-500/20 px-3 py-1 text-sm font-bold text-indigo-300">
                    {players.length}
                  </span>
                </div>

                {players.length === 0 ? (
                  <p className="py-12 text-center text-slate-400">
                    Aguardando participantes escanearem o QR Code...
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-3">
                    {players.map((p) => (
                      <span
                        key={p.id}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 font-semibold text-white"
                      >
                        {p.nickname}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={handleNextQuestion}
                disabled={players.length === 0 || loadingAction}
                className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-4 text-lg font-extrabold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="h-5 w-5" />
                Iniciar 1ª Pergunta ({questions.length} rodadas)
              </button>
            </div>
          </div>
        )}

        {/* FASE 2: PERGUNTA ATIVA */}
        {status === "IN_PROGRESS" && currentQuestion && (
          <div className="space-y-8">
            <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <span className="text-sm font-semibold text-slate-400">
                Pergunta {questionNumber} de {questions.length}
              </span>

              <div className="flex items-center gap-3">
                <Clock className="h-6 w-6 text-amber-400" />
                <span className="font-mono text-3xl font-black text-amber-400">
                  {timeLeft}s
                </span>
              </div>

              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                {answersCount} / {players.length} responderam
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900 p-10 text-center">
              <h2 className="text-3xl font-extrabold leading-snug">
                {currentQuestion.text}
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {currentQuestion.options.map((opt, idx) => (
                <div
                  key={opt.id}
                  className={`rounded-xl border-2 p-6 text-xl font-bold shadow-lg ${
                    OPTION_COLORS[idx % OPTION_COLORS.length]
                  }`}
                >
                  {opt.text}
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                onClick={handleShowLeaderboard}
                disabled={loadingAction}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white transition hover:bg-indigo-500"
              >
                Encerrar Tempo e Ver Pódio da Rodada
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}

        {/* FASE 3 & 4: PÓDIO PARCIAL DA RODADA OU FINAL */}
        {(status === "LEADERBOARD" || status === "FINISHED") && (
          <div className="mx-auto max-w-3xl rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
            <Trophy className="mx-auto mb-3 h-12 w-12 text-amber-400" />
            <h2 className="text-3xl font-extrabold">
              {status === "FINISHED" ? "Pódio Final da Partida!" : `Pódio após a Rodada ${questionNumber}`}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Pontuação calculada por acerto + velocidade de resposta
            </p>

            {/* Top 3 Visual */}
            <div className="mt-8 grid grid-cols-3 items-end gap-4">
              {/* 2º Lugar */}
              <div className="rounded-t-xl border border-slate-700 bg-slate-800/80 p-4 pt-8">
                <span className="text-2xl font-black text-slate-300">2º</span>
                <p className="mt-2 truncate font-bold text-white">
                  {leaderboard[1]?.nickname || "—"}
                </p>
                <p className="font-mono text-sm text-indigo-400">
                  {leaderboard[1] ? `${leaderboard[1].score} pts` : ""}
                </p>
              </div>

              {/* 1º Lugar */}
              <div className="rounded-t-xl border-2 border-amber-400/60 bg-amber-500/10 p-4 pt-12">
                <span className="text-3xl font-black text-amber-400">1º</span>
                <p className="mt-2 truncate text-lg font-extrabold text-white">
                  {leaderboard[0]?.nickname || "—"}
                </p>
                <p className="font-mono text-base font-bold text-amber-300">
                  {leaderboard[0] ? `${leaderboard[0].score} pts` : ""}
                </p>
              </div>

              {/* 3º Lugar */}
              <div className="rounded-t-xl border border-slate-700 bg-slate-800/50 p-4 pt-6">
                <span className="text-xl font-black text-amber-600">3º</span>
                <p className="mt-2 truncate font-bold text-white">
                  {leaderboard[2]?.nickname || "—"}
                </p>
                <p className="font-mono text-sm text-indigo-400">
                  {leaderboard[2] ? `${leaderboard[2].score} pts` : ""}
                </p>
              </div>
            </div>

            {/* Demais colocados */}
            {leaderboard.length > 3 && (
              <div className="mt-6 divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-950/60 text-left">
                {leaderboard.slice(3).map((p, i) => (
                  <div key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
                    <span>
                      <strong className="mr-2 text-slate-400">{i + 4}º</strong>
                      {p.nickname}
                    </span>
                    <span className="font-mono font-bold text-indigo-400">{p.score} pts</span>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-8">
              {status === "LEADERBOARD" ? (
                <button
                  onClick={handleNextQuestion}
                  disabled={loadingAction}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-8 py-4 text-lg font-extrabold text-white transition hover:bg-emerald-500"
                >
                  {questionNumber >= questions.length
                    ? "Finalizar e Exibir Pódio Geral"
                    : "Próxima Pergunta"}
                  <ArrowRight className="h-5 w-5" />
                </button>
              ) : (
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-8 py-4 font-bold text-white transition hover:bg-indigo-500"
                >
                  Voltar ao Painel
                </Link>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}