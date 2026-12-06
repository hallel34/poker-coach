// Round 8 (item 2): ONE dialog for the whole app. Every dialog has:
//  - an X button (aria-label="סגירה") in the same corner,
//  - Escape closes it,
//  - Android / browser back closes it (one history entry while open; useDismiss.ts),
//  - aria-modal, and aria-labelledby that follows the heading on screen (a dialog whose content
//    changes, like the lesson end → the daily goal, points at the visible heading).
// What "close" means is the caller's: the lesson end goes back to the path, "לצאת מהשיעור?" stays.
import type { ReactNode, MouseEvent } from 'react'
import { useDismiss } from './useDismiss'
import { IconClose } from './Icons'

export function Dialog({ onClose, className = '', labelledBy, label, children, onClick, closeLabel = 'סגירה', modal = true }: {
  onClose: () => void
  className?: string
  labelledBy?: string // id of the heading on screen
  label?: string // when there is no heading
  children: ReactNode
  onClick?: (e: MouseEvent<HTMLDivElement>) => void
  closeLabel?: string
  modal?: boolean
}) {
  const dismiss = useDismiss(true, onClose)
  return (
    <div className={`pb-dialog ${className}`.trim()} role="dialog" aria-modal={modal ? 'true' : undefined}
      aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} onClick={onClick}>
      <button type="button" className="pb-dialog-x" aria-label={closeLabel} onClick={e => { e.stopPropagation(); dismiss() }}><IconClose size={20} /></button>
      {children}
    </div>
  )
}
