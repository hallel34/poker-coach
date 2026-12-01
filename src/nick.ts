// Tiny on purpose (it is in the main bundle). The player's own name on this device (the league nickname, kept locally once signed in)
export const NICK_KEY = 'pokerbear-nick'
export function rememberNickname(n: string | null | undefined): void {
  try { if (n) localStorage.setItem(NICK_KEY, n); else localStorage.removeItem(NICK_KEY) } catch { /* private mode */ }
}
export function localNickname(): string | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(NICK_KEY) } catch { return null }
}
