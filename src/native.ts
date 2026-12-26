// Only in the store app (main.tsx loads it when IN_APP). It gives the web code what a phone's WebView lacks:
// sharing (text and pictures), real daily reminders, and Android's back button. No screen knows about it.
import { registerPlugin } from '@capacitor/core'
import { App } from '@capacitor/app'
import { Share } from '@capacitor/share'
import { Directory, Filesystem } from '@capacitor/filesystem'

registerPlugin('LocalNotifications') // reminders.ts finds it at window.Capacitor.Plugins

const base64 = (f: File): Promise<string> => new Promise((res, rej) => {
  const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error ?? new Error('read')); r.readAsDataURL(f)
})
async function share(d: ShareData = {}): Promise<void> {
  const files: string[] = []
  for (const f of d.files ?? []) files.push((await Filesystem.writeFile({ path: f.name, data: await base64(f), directory: Directory.Cache })).uri)
  try { await Share.share({ text: d.text, url: d.url, title: d.title, ...(files.length ? { files } : {}) }) } catch (e) {
    // the web's word for "closed the sheet without choosing"
    if (/cancel/i.test(String((e as Error)?.message))) throw new DOMException('cancelled', 'AbortError')
    throw e
  }
}
Object.defineProperty(navigator, 'share', { configurable: true, value: share })
Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })

// Back: one level up like in the browser; on a main tab the app goes to the background and keeps the hand
void App.addListener('backButton', ({ canGoBack }) => { if (canGoBack) history.back(); else void App.minimizeApp() })
