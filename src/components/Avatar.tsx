import Image from "next/image";
import { avatarSrc } from "@/lib/avatars";

/** Exibe o avatar do jogador em um círculo do tamanho informado (px). */
export function Avatar({
  id,
  size,
  alt = "",
  className = "",
  priority = false,
}: {
  id: string | null | undefined;
  size: number;
  alt?: string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-full bg-slate-800 ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src={avatarSrc(id)}
        alt={alt}
        fill
        sizes={`${size}px`}
        priority={priority}
        className="object-cover"
      />
    </span>
  );
}
