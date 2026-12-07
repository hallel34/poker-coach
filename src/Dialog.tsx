// Round 8 (item 2): ONE dialog for the whole app. Every dialog has:
//  - an X button (aria-label="סגירה") in the same corner,
//  - Escape closes it,
//  - Android / browser back closes it (one history entry while open; useDismiss.ts),
//  - aria-modal, and aria-labelledby that follows the heading on screen (a dialog whose content
//    changes, like the lesson end → the daily goal, points at the visible heading).
// What "close" means is the caller's: the lesson end goes back to the path, "לצאת מהשיעור?" stays.
import { createContext, useContext } from 'react'
import type { ReactNode, MouseEvent } from 'react'
import { useDismiss } from './useDismiss'
import { IconClose } from './Icons'

// Round 10: a button inside a dialog that ends it ("המשך" on "הסבב נגמר!") closes it the same way
// as the X: out of the dialog's history entry first, then the dialog's onClose. Otherwise the
// button's navigation and the dialog's entry made two steps back (about:blank).
const DismissCtx = createContext<() => void>(() => {})
export const useDialogDismiss = () => useContext(DismissCtx)

export function Dialog({ onClose, className = '', labelledBy, label, children, onClick, closeLabel = 'סגירה', modal = true, staysOpen = false }: {
  onClose: () => void
  className?: string
  labelledBy?: string // id of the heading on screen
  label?: string // when there is no heading
  children: ReactNode
  onClick?: (e: MouseEvent<HTMLDivElement>) => void
  closeLabel?: string
  modal?: boolean
  staysOpen?: boolean // closing keeps this dialog on screen (it changes its content): it takes a history entry again
}) {
  const dismiss = useDismiss(true, onClose, staysOpen)
  return (
    <div className={`pb-dialog ${className}`.trim()} role="dialog" aria-modal={modal ? 'true' : undefined}
      aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} onClick={onClick}>
      <button type="button" className="pb-dialog-x" aria-label={closeLabel} onClick={e => { e.stopPropagation(); dismiss() }}><IconClose size={20} /></button>
      <DismissCtx.Provider value={dismiss}>{children}</DismissCtx.Provider>
    </div>
  )
}
