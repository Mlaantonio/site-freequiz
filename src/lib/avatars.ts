/** Avatares disponíveis em public/avatars/<id>.png */
export const AVATARS = [
  "a", "b", "c", "d", "e", "f", "g", "h", "i",
  "j", "l", "m", "n", "o", "p", "q", "r",
] as const;

export type AvatarId = (typeof AVATARS)[number];

export const DEFAULT_AVATAR: AvatarId = "a";

export function isAvatarId(value: unknown): value is AvatarId {
  return typeof value === "string" && (AVATARS as readonly string[]).includes(value);
}

export function avatarSrc(id: string | null | undefined): string {
  return `/avatars/${isAvatarId(id) ? id : DEFAULT_AVATAR}.png`;
}
