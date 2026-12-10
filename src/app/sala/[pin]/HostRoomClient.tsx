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
  startLoop,
  stopSound,
  stopAllSounds,
} from "@/lib/sound";
import Link from "next/link";
import { Avatar } from "@/components/Avatar";

type Player = { id: string; nickname: string; avatar: string; score: number };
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
  // Etapa da animação do pódio final (ao recarregar a página já finalizada, pula direto ao fim)
  const [revealStep, setRevealStep] = useState(
    initialStatus === "FINISHED" ? Number.POSITIVE_INFINITY : 0
  );
  const soundOn = !useSyncExternalStore(subscribeMute, isMuted, () => false);

  // Tela de TV: a fonte-base acompanha o tamanho da janela, então todo o layout
  // (que usa rem) cresce ou encolhe na mesma proporção e cabe sem rolagem.
  useEffect(() => {
    const html = document.documentElement;
    const previous = html.style.fontSize;
    html.style.fontSize = "clamp(8px, min(1.6vh, 0.95vw), 32px)";
    return () => {
      html.style.fontSize = previous;
    };
  }, []);

  // Pré-carrega os sons do jogo e para todos ao sair da sala
  useEffect(() => {
    preloadSounds();
    return () => stopAllSounds();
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
      setStatus("FINISHED");
      setLeaderboard(data.podium);
      // Com 4+ jogadores começa pela lista; senão vai direto às colunas do pódio
      setRevealStep(data.podium.length > 3 ? 0 : 2);
    });

    return () => {
      pusherClient.unsubscribe(`room-${pin}`);
    };
  }, [pin]);

  // ── Animação do pódio final ──────────────────────────────────────────
  // Etapas (L = jogadores do 4º lugar em diante):
  //   0          → tela "Classificação Final" vazia
  //   1..L       → revela a lista de baixo (último) para cima (4º)
  //   L+1        → a lista some
  //   L+2        → coluna do 3º lugar
  //   L+3        → coluna do 2º lugar
  //   L+4        → coluna do 1º lugar (som de vitória)
  //   L+5        → pódio completo com a lista embaixo
  const restCount = Math.max(0, leaderboard.length - 3);
  const FINAL_STEP = restCount + 5;

  useEffect(() => {
    if (status !== "FINISHED" || revealStep >= FINAL_STEP) return;

    const L = restCount;
    const rowDelay = Math.max(250, Math.min(700, 8000 / Math.max(1, L)));
    let delay: number;
    if (revealStep === 0) delay = 1000;
    else if (revealStep < L) delay = rowDelay;
    else if (revealStep === L) delay = 2000; // segura a lista completa
    else if (revealStep === L + 1) delay = 700; // tempo do fade-out
    else if (revealStep === L + 4) delay = 2500; // segura o 1º lugar antes da lista
    else delay = 2200; // entre as colunas

    const timer = setTimeout(() => {
      const next = revealStep + 1;
      if (next >= 1 && next <= L) {
        playSound("select", 0.5);
        // Mantém visível a linha recém-revelada em listas longas
        document
          .getElementById(`final-row-${L - next}`)
          ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      } else if ((next === L + 2 && leaderboard[2]) || (next === L + 3 && leaderboard[1])) {
        playSound("join", 0.7);
      } else if (next === L + 4) {
        playSound("win", 1.0); // Comemoração do campeão
      }
      setRevealStep(next);
    }, delay);

    return () => clearTimeout(timer);
  }, [status, revealStep, restCount, FINAL_STEP, leaderboard]);

  // Música de fundo enquanto o tempo da pergunta corre
  const questionRunning = status === "IN_PROGRESS" && timeLeft > 0;
  useEffect(() => {
    if (!questionRunning || !soundOn) return;
    startLoop("fundoPergunta", 0.3);
    return () => stopSound("fundoPergunta");
  }, [questionRunning, soundOn, questionNumber]);

  // Tic-tac: recomeça a cada segundo nos últimos 6 segundos e para quando o tempo acaba
  const finalSeconds = questionRunning && timeLeft <= 6;
  useEffect(() => {
    if (!finalSeconds || !soundOn) return;
    playSound("tick", 0.4);
    return () => stopSound("tick");
  }, [finalSeconds, soundOn, questionNumber, timeLeft]);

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
    <div className="flex h-screen flex-col overflow-hidden bg-slate-950 p-6 text-slate-100">
      {/* Barra superior */}
      <header className="mx-auto mb-6 flex w-full max-w-[110rem] shrink-0 items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="min-w-0">
          <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
            Sala ao Vivo
          </span>
          <h1 className="truncate text-2xl font-bold">{quizTitle}</h1>
        </div>

        <div className="flex shrink-0 items-center gap-4">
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

      <main className="mx-auto flex min-h-0 w-full max-w-[110rem] flex-1 flex-col">
        {/* FASE 1: LOBBY COM QR CODE */}
        {status === "WAITING" && (
          <div className="grid min-h-0 flex-1 grid-cols-2 gap-6">
            <div className="flex min-h-0 flex-col items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
              <p className="mb-4 shrink-0 text-lg font-medium text-slate-300">
                Aponte a câmera do celular para entrar na partida:
              </p>

              <div className="aspect-square min-h-0 max-w-full flex-1 rounded-2xl bg-white p-[3%] shadow-xl">
                {joinUrl && (
                  <QRCodeSVG value={joinUrl} size={512} className="h-full w-full" />
                )}
              </div>

              <p className="mt-4 shrink-0 break-all font-mono text-sm text-slate-400">{joinUrl}</p>
            </div>

            <div className="flex min-h-0 flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6">
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="mb-6 flex shrink-0 items-center justify-between">
                  <h2 className="flex items-center gap-2 text-2xl font-bold">
                    <Users className="h-6 w-6 text-indigo-400" />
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
                  <div className="flex min-h-0 flex-1 flex-wrap content-start gap-3 overflow-y-auto">
                    {players.map((p) => (
                      <span
                        key={p.id}
                        className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 py-1 pl-1 pr-4 text-lg font-semibold text-white"
                      >
                        <Avatar id={p.avatar} size="2.75rem" sizes="64px" />
                        {p.nickname}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={handleNextQuestion}
                disabled={players.length === 0 || loadingAction}
                className="mt-6 flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 py-4 text-lg font-extrabold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Play className="h-5 w-5" />
                Iniciar 1ª Pergunta ({questions.length} rodadas)
              </button>
            </div>
          </div>
        )}

        {/* FASE 2: PERGUNTA ATIVA */}
        {status === "IN_PROGRESS" && currentQuestion && (
          <div className="flex min-h-0 flex-1 flex-col gap-5">
            <div className="flex shrink-0 items-center justify-between rounded-2xl border border-slate-800 bg-slate-900 px-6 py-4">
              <span className="text-lg font-semibold text-slate-400">
                Pergunta {questionNumber} de {questions.length}
              </span>

              <div className="flex items-center gap-3">
                <Clock className="h-8 w-8 text-amber-400" />
                <span className="font-mono text-4xl font-black text-amber-400">
                  {timeLeft}s
                </span>
              </div>

              <div className="flex items-center gap-2 text-lg font-semibold text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
                {answersCount} / {players.length} responderam
              </div>
            </div>

            <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 px-10 py-6 text-center">
              <h2 className="break-words text-6xl font-extrabold leading-tight">
                {currentQuestion.text}
              </h2>
            </div>

            <div className="grid shrink-0 grid-cols-2 gap-4">
              {currentQuestion.options.map((opt, idx) => (
                <div
                  key={opt.id}
                  className={`rounded-xl border-2 px-6 py-5 text-3xl font-bold shadow-lg ${
                    OPTION_COLORS[idx % OPTION_COLORS.length]
                  }`}
                >
                  {opt.text}
                </div>
              ))}
            </div>

            <div className="flex shrink-0 justify-end">
              <button
                onClick={handleShowLeaderboard}
                disabled={loadingAction}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-bold text-white transition hover:bg-indigo-500"
              >
                Encerrar antes do Tempo
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}

        {/* FASE 3 & 4: PÓDIO PARCIAL DA RODADA OU FINAL */}
        {(status === "LEADERBOARD" || status === "FINISHED") && (() => {
          const isFinal = status === "FINISHED";
          const rest = leaderboard.slice(3);
          const L = rest.length;
          const listPhase = isFinal && revealStep <= L + 1;
          const show = (step: number) => !isFinal || revealStep >= step;

          // Parte 1 do pódio final: lista revelada do último até o 4º lugar
          if (listPhase) {
            const revealedRows = Math.min(revealStep, L);
            return (
              <div
                className={`mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center transition-opacity duration-700 ${
                  revealStep === L + 1 ? "opacity-0" : "opacity-100"
                }`}
              >
                <Trophy className="mx-auto mb-2 h-12 w-12 shrink-0 text-amber-400" />
                <h2 className="shrink-0 text-4xl font-extrabold">Classificação Final</h2>

                <div className="mt-6 min-h-0 flex-1 divide-y divide-slate-800 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 text-left">
                  {rest.map((p, i) => (
                    <RankRow
                      key={p.id}
                      id={`final-row-${i}`}
                      player={p}
                      position={i + 4}
                      visible={i >= L - revealedRows}
                      large
                    />
                  ))}
                </div>
              </div>
            );
          }

          // Parte 2: colunas 3º → 2º → 1º e, por fim, a lista embaixo
          const listBelow = show(L + 5);
          return (
            <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
              <Trophy className="mx-auto mb-2 h-10 w-10 shrink-0 text-amber-400" />
              <h2 className="shrink-0 text-4xl font-extrabold">
                {isFinal ? "PÓDIO FINAL" : `Classificação da Rodada ${questionNumber}`}
              </h2>
              <p className="mt-1 shrink-0 text-sm text-slate-400">
                .
              </p>

              {/* Top 3 Visual */}
              <div className="mt-4 grid shrink-0 grid-cols-3 items-end gap-4">
                <PodiumColumn player={leaderboard[1]} place={2} visible={show(L + 3)} />
                <PodiumColumn player={leaderboard[0]} place={1} visible={show(L + 4)} />
                <PodiumColumn player={leaderboard[2]} place={3} visible={show(L + 2)} />
              </div>

              {/* Demais colocados */}
              {L > 0 && (
                <div
                  className={`mt-4 grid min-h-0 flex-1 auto-rows-min grid-cols-2 gap-x-6 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/60 text-left transition-all duration-700 ${
                    listBelow ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
                  }`}
                >
                  {rest.map((p, i) => (
                    <RankRow key={p.id} player={p} position={i + 4} visible />
                  ))}
                </div>
              )}

              <div
                className={`mt-4 shrink-0 transition-opacity duration-700 ${
                  listBelow ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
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
                    onClick={stopAllSounds}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-8 py-4 font-bold text-white transition hover:bg-indigo-500"
                  >
                    Voltar ao Painel
                  </Link>
                )}
              </div>
            </div>
          );
        })()}
      </main>
    </div>
  );
}

const PODIUM_STYLES = {
  1: {
    box: "border-2 border-amber-400/60 bg-amber-500/10 pt-10",
    avatar: "9rem",
    ring: "border-amber-400",
    label: "text-3xl text-amber-400",
    name: "text-2xl font-extrabold",
    score: "text-lg font-bold text-amber-300",
  },
  2: {
    box: "border border-slate-700 bg-slate-800/80 pt-8",
    avatar: "6.5rem",
    ring: "border-slate-300",
    label: "text-2xl text-slate-300",
    name: "text-xl font-bold",
    score: "text-base text-indigo-400",
  },
  3: {
    box: "border border-slate-700 bg-slate-800/50 pt-6",
    avatar: "5.5rem",
    ring: "border-amber-600",
    label: "text-xl text-amber-600",
    name: "text-xl font-bold",
    score: "text-base text-indigo-400",
  },
} as const;

/** Coluna do pódio (1º, 2º ou 3º), que sobe ao aparecer. */
function PodiumColumn({
  player,
  place,
  visible,
}: {
  player: Player | undefined;
  place: 1 | 2 | 3;
  visible: boolean;
}) {
  const st = PODIUM_STYLES[place];
  return (
    <div
      className={`rounded-t-xl p-4 transition-all duration-700 ease-out ${st.box} ${
        visible ? "translate-y-0 scale-100 opacity-100" : "translate-y-16 scale-95 opacity-0"
      }`}
    >
      {player && (
        <Avatar
          id={player.avatar}
          size={st.avatar}
          sizes="256px"
          alt={player.nickname}
          className={`mx-auto mb-2 block border-4 ${st.ring}`}
        />
      )}
      <span className={`font-black ${st.label}`}>{place}º</span>
      <p className={`mt-2 truncate text-white ${st.name}`}>{player?.nickname || "—"}</p>
      <p className={`font-mono ${st.score}`}>{player ? `${player.score} pts` : ""}</p>
    </div>
  );
}

/** Linha da classificação (4º lugar em diante). */
function RankRow({
  id,
  player,
  position,
  visible,
  large = false,
}: {
  id?: string;
  player: Player;
  position: number;
  visible: boolean;
  large?: boolean;
}) {
  return (
    <div
      id={id}
      className={`flex items-center justify-between px-4 transition-all duration-500 ${
        large ? "py-3 text-2xl" : "border-b border-slate-800 py-2 text-lg"
      } ${visible ? "translate-x-0 opacity-100" : "-translate-x-6 opacity-0"}`}
    >
      <span className="flex items-center gap-3">
        <strong className="w-10 text-slate-400">{position}º</strong>
        <Avatar id={player.avatar} size={large ? "3.5rem" : "2.5rem"} sizes="96px" />
        {player.nickname}
      </span>
      <span className="font-mono font-bold text-indigo-400">{player.score} pts</span>
    </div>
  );
}
