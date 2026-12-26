// The store app and the website are one code base. IN_APP is fixed at build time (vite --mode app), so the website
// carries none of the app's code. In the app the address is https://localhost: links for friends use the public one.
declare const __IN_APP__: boolean
export const IN_APP: boolean = typeof __IN_APP__ !== 'undefined' && __IN_APP__
export const PUBLIC_URL = 'https://poker-coach-hallels-projects-79be8cfa.vercel.app'
export const webOrigin = (): string => (IN_APP ? PUBLIC_URL : typeof location !== 'undefined' ? location.origin : '')
