import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

export type PortalMenuItem = {
  label: string
  onClick: () => void | Promise<void>
  danger?: boolean
}

const MENU_MIN_WIDTH = 200

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactNode
  triggerRef: React.RefObject<HTMLButtonElement | null>
  items: PortalMenuItem[]
  menuId: string
}

export function PortalDropdown({ open, onOpenChange, trigger, triggerRef, items, menuId }: Props) {
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0, width: MENU_MIN_WIDTH })

  useLayoutEffect(() => {
    if (!open) return
    const compute = () => {
      const el = triggerRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const w = Math.max(MENU_MIN_WIDTH, r.width)
      let left = r.left
      if (left + w > window.innerWidth - 12) left = window.innerWidth - w - 12
      if (left < 12) left = 12
      let top = r.bottom + 6
      const estH = items.length * 44 + 12
      if (top + estH > window.innerHeight - 12) {
        top = r.top - estH - 6
      }
      if (top < 12) top = 12
      setPos({ top, left, width: w })
    }
    compute()
    window.addEventListener('scroll', compute, true)
    window.addEventListener('resize', compute)
    return () => {
      window.removeEventListener('scroll', compute, true)
      window.removeEventListener('resize', compute)
    }
  }, [open, items.length, triggerRef])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t)) return
      if (menuRef.current?.contains(t)) return
      onOpenChange(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, onOpenChange, triggerRef])

  const menu =
    open &&
    createPortal(
      <div
        ref={menuRef}
        id={menuId}
        role="menu"
        style={{ position: 'fixed', top: pos.top, left: pos.left, minWidth: pos.width }}
        className="z-[200] rounded-md border border-ca-border bg-white py-1.5 shadow-xl ring-1 ring-black/10"
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className={`flex w-full px-3.5 py-3 text-left text-base ${
              item.danger
                ? 'font-medium text-red-700 hover:bg-red-50'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
            onClick={() => {
              void Promise.resolve(item.onClick()).finally(() => onOpenChange(false))
            }}
          >
            {item.label}
          </button>
        ))}
      </div>,
      document.body,
    )

  return (
    <div className="inline-flex">
      {trigger}
      {menu}
    </div>
  )
}
