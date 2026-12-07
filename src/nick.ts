// Tiny on purpose (it is in the main bundle). The player's own name on this device (the league nickname, kept locally once signed in)
export const NICK_KEY = 'pokerbear-nick'
export function rememberNickname(n: string | null | undefined): void {
  try { if (n) localStorage.setItem(NICK_KEY, n); else localStorage.removeItem(NICK_KEY) } catch { /* private mode */ }
}
export function localNickname(): string | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(NICK_KEY) } catch { return null }
}

// Round 13 (item 12): every name the player gave on this device — the account nickname and the
// Friday group nickname. A bot never sits at the table under one of them.
export function playerNames(): string[] {
  const out: string[] = []
  const n = localNickname(); if (n) out.push(n)
  try { const g = JSON.parse(localStorage.getItem('pokerbear-friday-group-v1') ?? 'null') as { me?: string } | null; if (g?.me) out.push(g.me) } catch { /* ignore */ }
  return out
}
