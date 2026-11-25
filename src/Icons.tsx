// One consistent 24px line-icon set (1.8 stroke, round caps), drawn inline.
type P = { size?: number; className?: string }
const base = (size = 22) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true,
})

export const IconPath = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="6" cy="5" r="2" /><circle cx="18" cy="12" r="2" /><circle cx="6" cy="19" r="2" /><path d="M8 5h4a4 4 0 0 1 4 4v1M16 14v1a4 4 0 0 1-4 4H8" /></svg>
)
export const IconTarget = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" fill="currentColor" /></svg>
)
export const IconCards = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="3.5" y="6" width="10" height="14" rx="1.8" transform="rotate(-10 8.5 13)" /><rect x="10" y="4" width="10" height="14" rx="1.8" /><path d="M15 9.2l1.6 2-1.6 2-1.6-2z" /></svg>
)
export const IconGrid = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></svg>
)
export const IconFlame = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.3 2.4-5.4 3.6-7.8.5 1.6 1.4 2.6 2.4 3.1C11.8 7 12.8 4.6 15 3c-.3 2.8 3.5 5.6 3.5 11.2 0 3.9-2.6 6.8-6.5 6.8z" /></svg>
)
export const IconBolt = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M13 3L5 13.5h6L10 21l8-10.5h-6z" /></svg>
)
export const IconHeart = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 20s-7.5-4.4-7.5-10.1A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.6C19.5 15.6 12 20 12 20z" fill="currentColor" stroke="none" /></svg>
)
export const IconClose = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M6 6l12 12M18 6L6 18" /></svg>
)
export const IconLock = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
)
export const IconCheck = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className} strokeWidth={2.4}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
)
export const IconX = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className} strokeWidth={2.4}><path d="M7 7l10 10M17 7L7 17" /></svg>
)
// RTL: "forward" points left
export const IconChevron = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M14.5 6l-6 6 6 6" /></svg>
)
export const IconBook = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M5 4.5h9.5a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h9.5" /></svg>
)
export const IconTable = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="3" y="7" width="18" height="10" rx="5" /><circle cx="9" cy="12" r="1.3" /><circle cx="15" cy="12" r="1.3" /></svg>
)
export const IconList = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M9 6.5h11M9 12h11M9 17.5h11" /><path d="M4.5 6.5l.01 0M4.5 12l.01 0M4.5 17.5l.01 0" strokeWidth={3} /></svg>
)
export const IconChecklist = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4 6.5l1.6 1.6L8.5 5M4 12.5l1.6 1.6 2.9-3.1M4 18.5l1.6 1.6 2.9-3.1" /><path d="M11.5 7h8.5M11.5 13h8.5M11.5 19h8.5" /></svg>
)
export const IconSliders = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></svg>
)
export const IconPlay = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M16 5.5v13L6.5 12z" fill="currentColor" stroke="none" /></svg>
)
export const IconSpeaker = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.7 7.7 0 0 1 0 11" /></svg>
)
export const IconStop = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><rect x="6.5" y="6.5" width="11" height="11" rx="2" /></svg>
)
export const IconPause = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M9 6v12M15 6v12" /></svg>
)
export const IconReplay = ({ size, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4.5 4.5v3.5H8" /></svg>
)
