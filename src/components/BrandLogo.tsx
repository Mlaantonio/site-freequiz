import Image from "next/image";

/** Escudo dos Sarados (com gorro de Natal), fundo transparente. */
export function SaradosShield({
  size,
  className = "",
  priority = false,
}: {
  size: number | string;
  className?: string;
  priority?: boolean;
}) {
  return (
    <span
      className={`relative inline-block shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <Image
        src="/brand/logo-sarados.png"
        alt="Sarados"
        fill
        sizes={typeof size === "number" ? `${size * 2}px` : "256px"}
        priority={priority}
        className="object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.6)]"
      />
    </span>
  );
}

/** Logo completo: escudo + "SARADOS" em dourado + "quiz". */
export function BrandLogo({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const s = {
    sm: { shield: 32, text: "text-xl", sub: "text-[10px]" },
    md: { shield: 44, text: "text-2xl", sub: "text-xs" },
    lg: { shield: 72, text: "text-4xl", sub: "text-sm" },
  }[size];

  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <SaradosShield size={s.shield} priority />
      <span className="flex flex-col leading-none">
        <span className={`text-gold font-black uppercase tracking-wide ${s.text}`}>
          Sarados
        </span>
        <span className={`font-bold uppercase tracking-[0.3em] text-noel-400 ${s.sub}`}>
          Quiz de Natal
        </span>
      </span>
    </span>
  );
}
