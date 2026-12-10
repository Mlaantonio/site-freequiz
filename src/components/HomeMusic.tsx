"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { isMuted, setMuted, subscribeMute } from "@/lib/sound";

const MUSIC_SRC = "/sounds/sarados-natal.mp3";
const MUSIC_VOLUME = 0.4;

/**
 * Música de fundo da página inicial, em loop.
 * Os navegadores bloqueiam áudio antes da primeira interação: por isso a música
 * tenta tocar ao abrir e, se for bloqueada, começa no primeiro clique/toque/tecla.
 * O botão flutuante liga/desliga o som (preferência compartilhada com o resto do site).
 */
export function HomeMusic() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const muted = useSyncExternalStore(subscribeMute, isMuted, () => false);

  useEffect(() => {
    const audio = new Audio(MUSIC_SRC);
    audio.loop = true;
    audio.volume = MUSIC_VOLUME;
    audioRef.current = audio;

    const tryPlay = () => {
      if (isMuted()) return;
      audio.play().catch(() => {});
    };

    // Primeira interação libera o áudio caso o autoplay tenha sido bloqueado
    const onFirstInteraction = (e: Event) => {
      // O clique no botão de som é tratado no próprio botão
      if (buttonRef.current?.contains(e.target as Node)) return;
      tryPlay();
      removeListeners();
    };
    const events = ["pointerdown", "keydown", "touchstart"] as const;
    const removeListeners = () =>
      events.forEach((e) => window.removeEventListener(e, onFirstInteraction));
    events.forEach((e) => window.addEventListener(e, onFirstInteraction));

    tryPlay();

    return () => {
      removeListeners();
      audio.pause();
      audio.src = "";
      audioRef.current = null;
    };
  }, []);

  // Pausa ou retoma quando o mudo muda
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (muted) audio.pause();
    else audio.play().catch(() => {});
  }, [muted]);

  function handleClick() {
    const audio = audioRef.current;
    // Som ligado, mas o navegador bloqueou o autoplay: o clique só inicia a música
    if (!muted && audio?.paused) {
      audio.play().catch(() => {});
      return;
    }
    setMuted(!muted);
  }

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      title={muted ? "Ligar música" : "Desligar música"}
      aria-label={muted ? "Ligar música" : "Desligar música"}
      className="fixed bottom-5 right-5 z-50 rounded-full border border-amber-500/40 bg-pine-900/90 p-3 text-amber-300 shadow-lg shadow-black/40 backdrop-blur transition hover:bg-pine-800 hover:text-amber-200"
    >
      {muted ? <VolumeX className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
    </button>
  );
}
