import { MoreHorizontal, Pencil, Search, Trash2, UserPlus } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import type { ContadorRow } from '../data/contadoresSeed'
import { contadoresSeed } from '../data/contadoresSeed'
import { formatCnpjInput } from '../lib/cnpj'
import { formatCpfInput } from '../lib/cpfCnpj'

function formatDoc(row: ContadorRow): string {
  return row.tipoDoc === 'cpf' ? formatCpfInput(row.documentoDigits) : formatCnpjInput(row.documentoDigits)
}

const MENU_WIDTH = 200
const MENU_HEIGHT = 100

function ContadorRowActionsMenu({
  rowId,
  open,
  onOpenChange,
  onEdit,
  onDelete,
}: {
  rowId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onEdit: () => void
  onDelete: () => void
}) {
  const menuDomId = `contador-acoes-${rowId}`
  const btnRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })

  useLayoutEffect(() => {
    if (!open) return
    const compute = () => {
      const el = btnRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      let left = r.right - MENU_WIDTH
      if (left < 12) left = 12
      if (left + MENU_WIDTH > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - MENU_WIDTH - 12)
      }
      let top = r.bottom + 8
      if (top + MENU_HEIGHT > window.innerHeight - 12) {
        top = r.top - MENU_HEIGHT - 8
      }
      if (top < 12) top = 12
      setPos({ top, left })
    }
    compute()
    window.addEventListener('scroll', compute, true)
    window.addEventListener('resize', compute)
    return () => {
      window.removeEventListener('scroll', compute, true)
      window.removeEventListener('resize', compute)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node
      if (btnRef.current?.contains(t)) return
      if (menuRef.current?.contains(t)) return
      onOpenChange(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open, onOpenChange])

  const menu =
    open &&
    createPortal(
      <div
        ref={menuRef}
        role="menu"
        id={menuDomId}
        style={{ position: 'fixed', top: pos.top, left: pos.left, width: MENU_WIDTH }}
        className="z-[200] rounded-md border border-ca-border bg-white py-2 shadow-xl ring-1 ring-black/10"
      >
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-3 px-4 py-3 text-left text-base text-slate-700 hover:bg-slate-50"
          onClick={onEdit}
        >
          <Pencil className="h-5 w-5 shrink-0 text-slate-500" aria-hidden />
          Editar
        </button>
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-3 px-4 py-3 text-left text-base font-medium text-red-700 hover:bg-red-50"
          onClick={onDelete}
        >
          <Trash2 className="h-5 w-5 shrink-0" aria-hidden />
          Excluir
        </button>
      </div>,
      document.body,
    )

  return (
    <div className="inline-block text-left">
      <button
        ref={btnRef}
        type="button"
        className="inline-flex h-11 items-center gap-2 rounded-md border border-ca-border bg-white px-3.5 text-base font-medium text-slate-600 hover:bg-slate-50"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuDomId}
        onClick={() => onOpenChange(!open)}
      >
        Ações
        <MoreHorizontal className="h-5 w-5 opacity-70" aria-hidden />
      </button>
      {menu}
    </div>
  )
}

export function ContadoresPage() {
  const navigate = useNavigate()
  const [contadores, setContadores] = useState<ContadorRow[]>(() => [...contadoresSeed])
  const [q, setQ] = useState('')
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)

  useEffect(() => {
    if (!openMenuId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuId(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [openMenuId])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return contadores
    return contadores.filter(
      (c) =>
        c.nome.toLowerCase().includes(needle) ||
        c.documentoDigits.includes(needle.replace(/\D/g, '')),
    )
  }, [contadores, q])

  const excluir = (row: ContadorRow) => {
    if (!window.confirm(`Excluir o contador "${row.nome}"?\n\nEsta ação será definitiva após integração com a API.`)) {
      return
    }
    setContadores((list) => list.filter((c) => c.id !== row.id))
    setOpenMenuId(null)
  }

  const editar = (row: ContadorRow) => {
    setOpenMenuId(null)
    navigate(`/contadores/${row.id}/editar`)
  }

  return (
    <div className="space-y-6 leading-relaxed">
      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/contadores/nova"
          className="inline-flex h-12 items-center rounded-md bg-emerald-600 px-5 text-base font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          <UserPlus className="mr-2 h-5 w-5" aria-hidden />
          Novo contador
        </Link>
      </div>

      <div className="rounded-md border border-ca-border bg-surface-muted p-5 sm:p-6">
        <label className="relative block w-full max-w-2xl">
          <span className="sr-only">Pesquisar contadores</span>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Pesquisar por nome ou CPF/CNPJ"
            className="w-full rounded-md border border-ca-border bg-white py-3.5 pl-14 pr-4 text-base text-slate-800 outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
          />
        </label>
      </div>

      <div className="rounded-md border border-ca-border bg-white shadow-sm">
        <div className="min-h-[min(40vh,24rem)] overflow-x-auto overflow-y-visible">
          <table className="w-full min-w-[880px] border-collapse text-left text-base">
            <thead>
              <tr className="border-b border-ca-border bg-slate-50/90 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-5 py-4 font-semibold">Nome</th>
                <th className="px-5 py-4 font-semibold">CPF / CNPJ</th>
                <th className="px-5 py-4 font-semibold">Tipo</th>
                <th className="px-5 py-4 font-semibold">Certificado A1</th>
                <th className="w-40 px-5 py-4 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr
                  key={row.id}
                  className={`border-b border-ca-border last:border-0 ${
                    i % 2 === 1 ? 'bg-sky-50/40' : 'bg-white'
                  }`}
                >
                  <td className="px-5 py-4 font-semibold text-slate-900">{row.nome}</td>
                  <td className="whitespace-nowrap px-5 py-4 tabular-nums text-slate-800">{formatDoc(row)}</td>
                  <td className="px-5 py-4 text-slate-700">{row.tipoDoc === 'cpf' ? 'CPF' : 'CNPJ'}</td>
                  <td className="px-5 py-4">
                    <span
                      className={
                        row.temCertificado
                          ? 'inline-flex rounded-full bg-emerald-50 px-3.5 py-1.5 text-sm font-semibold text-emerald-800 ring-1 ring-emerald-200'
                          : 'inline-flex rounded-full bg-slate-100 px-3.5 py-1.5 text-sm font-semibold text-slate-600 ring-1 ring-slate-200'
                      }
                    >
                      {row.temCertificado ? 'Cadastrado' : 'Não informado'}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-right">
                    <ContadorRowActionsMenu
                      rowId={row.id}
                      open={openMenuId === row.id}
                      onOpenChange={(o) => setOpenMenuId(o ? row.id : null)}
                      onEdit={() => editar(row)}
                      onDelete={() => excluir(row)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? (
          <p className="border-t border-ca-border px-5 py-12 text-center text-base text-slate-500">
            Nenhum contador encontrado.
          </p>
        ) : null}
      </div>

      <p className="text-center text-base text-slate-500">
        Lista de demonstração — vínculo com empresas e permissões na próxima etapa.
      </p>
    </div>
  )
}
