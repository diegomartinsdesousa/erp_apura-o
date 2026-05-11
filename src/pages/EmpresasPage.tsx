import { ChevronsDown, MoreHorizontal, Pencil, Printer, Search, Trash2, Upload } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { PortalDropdown } from '../components/ui/PortalDropdown'
import type { EmpresaRow } from '../data/empresasSeed'
import { EMPRESAS_STORAGE_KEY, loadEmpresas, saveEmpresas } from '../data/empresasStorage'
import {
  downloadEmpresasImportTemplate,
  exportEmpresasExcel,
  exportEmpresasPdf,
  parseEmpresasImportWorkbook,
} from '../lib/empresasExportImport'
import { formatCnpjInput } from '../lib/cnpj'

type TabId = 'ativas' | 'inativas' | 'todas'

export function EmpresasPage() {
  const navigate = useNavigate()
  const [empresas, setEmpresas] = useState<EmpresaRow[]>(() => loadEmpresas())
  const [tab, setTab] = useState<TabId>('ativas')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [maisOpen, setMaisOpen] = useState(false)
  const [importFeedback, setImportFeedback] = useState<{ ok: boolean; message: string } | null>(null)

  const exportBtnRef = useRef<HTMLButtonElement>(null)
  const maisBtnRef = useRef<HTMLButtonElement>(null)
  const importInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    saveEmpresas(empresas)
  }, [empresas])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === EMPRESAS_STORAGE_KEY) setEmpresas(loadEmpresas())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const counts = useMemo(() => {
    const ativas = empresas.filter((e) => e.situacao === 'ativa').length
    const inativas = empresas.filter((e) => e.situacao === 'inativa').length
    return { ativas, inativas, todas: empresas.length }
  }, [empresas])

  const rows = useMemo(() => {
    let list = empresas
    if (tab === 'ativas') list = list.filter((e) => e.situacao === 'ativa')
    if (tab === 'inativas') list = list.filter((e) => e.situacao === 'inativa')
    const needle = q.trim().toLowerCase()
    if (needle) {
      list = list.filter(
        (e) =>
          e.razaoSocial.toLowerCase().includes(needle) ||
          e.cnpjDigits.includes(needle.replace(/\D/g, '')),
      )
    }
    return list
  }, [empresas, tab, q])

  useEffect(() => {
    if (!openMenuId && !exportOpen && !maisOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpenMenuId(null)
      setExportOpen(false)
      setMaisOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [openMenuId, exportOpen, maisOpen])

  const imprimirLista = () => {
    setExportOpen(false)
    setMaisOpen(false)
    window.print()
  }

  const onImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setImportFeedback(null)
    try {
      const buf = await file.arrayBuffer()
      const { added, errors } = await parseEmpresasImportWorkbook(buf)
      const dupMsgs: string[] = []
      let imported = 0
      setEmpresas((prev) => {
        const seen = new Set(prev.map((x) => x.cnpjDigits))
        const next = [...prev]
        for (const row of added) {
          if (seen.has(row.cnpjDigits)) {
            dupMsgs.push(`CNPJ ${formatCnpjInput(row.cnpjDigits)} já está cadastrado.`)
            continue
          }
          seen.add(row.cnpjDigits)
          next.push(row)
          imported++
        }
        return next
      })
      const parts = [...errors, ...dupMsgs]
      if (imported === 0 && parts.length === 0) {
        setImportFeedback({ ok: false, message: 'Nenhuma linha válida encontrada na planilha.' })
      } else if (parts.length) {
        setImportFeedback({
          ok: imported > 0,
          message: [
            imported > 0 ? `${imported} empresa(s) importada(s).` : 'Nenhuma empresa importada.',
            ...parts,
          ].join('\n'),
        })
      } else {
        setImportFeedback({ ok: true, message: `${imported} empresa(s) importada(s) com sucesso.` })
      }
    } catch {
      setImportFeedback({ ok: false, message: 'Não foi possível ler o arquivo. Use .xlsx ou .xls.' })
    }
  }

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (selected.size === rows.length && rows.length > 0) setSelected(new Set())
    else setSelected(new Set(rows.map((r) => r.id)))
  }

  const excluir = (row: EmpresaRow) => {
    if (
      !window.confirm(
        `Excluir a empresa "${row.razaoSocial}"?\n\nEsta ação será definitiva após integração com a API.`,
      )
    ) {
      return
    }
    setEmpresas((list) => list.filter((e) => e.id !== row.id))
    setSelected((prev) => {
      const next = new Set(prev)
      next.delete(row.id)
      return next
    })
    setOpenMenuId(null)
  }

  const editar = (row: EmpresaRow) => {
    setOpenMenuId(null)
    navigate(`/empresas/${row.id}/editar`)
  }

  return (
    <div className="space-y-5 text-base">
      <input
        ref={importInputRef}
        type="file"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        className="sr-only"
        aria-hidden
        onChange={onImportFile}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Link
          to="/empresas/nova"
          className="inline-flex h-11 items-center rounded-md bg-emerald-600 px-5 text-base font-semibold text-white shadow-sm hover:bg-emerald-700"
        >
          Nova empresa
        </Link>

        <PortalDropdown
          open={exportOpen}
          onOpenChange={(v) => {
            setExportOpen(v)
            if (v) setMaisOpen(false)
          }}
          triggerRef={exportBtnRef}
          menuId="menu-exportar-empresas"
          trigger={
            <button
              ref={exportBtnRef}
              type="button"
              className="inline-flex h-11 items-center gap-1 rounded-md border border-ca-border bg-white px-3.5 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              aria-expanded={exportOpen}
              aria-haspopup="menu"
              aria-controls="menu-exportar-empresas"
              onClick={() => {
                setExportOpen((o) => !o)
                setMaisOpen(false)
              }}
            >
              <Upload className="h-4 w-4 shrink-0" aria-hidden />
              Exportar
              <ChevronsDown className="h-4 w-4 shrink-0 opacity-60" aria-hidden />
            </button>
          }
          items={[
            {
              label: 'Excel (.xlsx)',
              onClick: () => exportEmpresasExcel(empresas),
            },
            {
              label: 'PDF',
              onClick: () => exportEmpresasPdf(empresas),
            },
          ]}
        />

        <button
          type="button"
          className="inline-flex h-11 items-center rounded-md border border-ca-border bg-white px-3.5 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50"
          onClick={imprimirLista}
        >
          <Printer className="mr-2 h-4 w-4" aria-hidden />
          Imprimir
        </button>

        <PortalDropdown
          open={maisOpen}
          onOpenChange={(v) => {
            setMaisOpen(v)
            if (v) setExportOpen(false)
          }}
          triggerRef={maisBtnRef}
          menuId="menu-mais-empresas"
          trigger={
            <button
              ref={maisBtnRef}
              type="button"
              className="inline-flex h-11 items-center gap-1 rounded-md border border-ca-border bg-white px-3.5 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              aria-expanded={maisOpen}
              aria-haspopup="menu"
              aria-controls="menu-mais-empresas"
              onClick={() => {
                setMaisOpen((o) => !o)
                setExportOpen(false)
              }}
            >
              Mais ações
              <ChevronsDown className="h-4 w-4 opacity-60" aria-hidden />
            </button>
          }
          items={[
            {
              label: 'Importar Excel (.xlsx / .xls)',
              onClick: () => importInputRef.current?.click(),
            },
            {
              label: 'Baixar modelo de importação',
              onClick: () => downloadEmpresasImportTemplate(),
            },
          ]}
        />
      </div>

      {importFeedback ? (
        <div
          role="status"
          className={`whitespace-pre-wrap rounded-md border px-4 py-3 text-base ${
            importFeedback.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {importFeedback.message}
        </div>
      ) : null}

      <div className="rounded-md border border-ca-border bg-surface-muted p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block w-full min-w-0 lg:max-w-xl">
            <span className="sr-only">Pesquisar empresas</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Pesquisar por razão social ou CNPJ"
              className="w-full rounded-md border border-ca-border bg-white py-2.5 pl-11 pr-3 text-base text-slate-800 outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
            />
          </label>
          <button
            type="button"
            className="shrink-0 rounded-md border border-ca-border bg-white px-4 py-2.5 text-base font-medium text-ca-primary shadow-sm hover:bg-slate-50"
          >
            Mais filtros
          </button>
        </div>
      </div>

      <div
        className="flex flex-wrap gap-2 border-b border-ca-border pb-4"
        role="tablist"
        aria-label="Situação do cadastro"
      >
        <TabButton
          id="ativas"
          selected={tab === 'ativas'}
          onClick={() => setTab('ativas')}
          label="Ativas"
          count={counts.ativas}
          variant="success"
        />
        <TabButton
          id="inativas"
          selected={tab === 'inativas'}
          onClick={() => setTab('inativas')}
          label="Inativas"
          count={counts.inativas}
          variant="muted"
        />
        <TabButton
          id="todas"
          selected={tab === 'todas'}
          onClick={() => setTab('todas')}
          label="Todas"
          count={counts.todas}
          variant="primary"
        />
      </div>

      <div className="rounded-md border border-ca-border bg-white shadow-sm">
        <div className="min-h-[min(42vh,26rem)] overflow-x-auto overflow-y-visible">
          <table className="w-full min-w-[920px] border-collapse text-left text-base">
            <thead>
              <tr className="border-b border-ca-border bg-slate-50/90 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <th className="w-12 px-4 py-3.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300"
                    checked={rows.length > 0 && selected.size === rows.length}
                    onChange={toggleAll}
                    aria-label="Selecionar todos"
                  />
                </th>
                <th className="px-4 py-3.5 font-semibold">Razão social</th>
                <th className="px-4 py-3.5 font-semibold">CNPJ</th>
                <th className="px-4 py-3.5 font-semibold">Simples</th>
                <th className="px-4 py-3.5 font-semibold">Situação</th>
                <th className="w-36 px-4 py-3.5 text-right font-semibold">Ações</th>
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
                  <td className="px-4 py-3.5">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300"
                      checked={selected.has(row.id)}
                      onChange={() => toggle(row.id)}
                      aria-label={`Selecionar ${row.razaoSocial}`}
                    />
                  </td>
                  <td className="max-w-[300px] truncate px-4 py-3.5 font-medium text-slate-900">{row.razaoSocial}</td>
                  <td className="whitespace-nowrap px-4 py-3.5 tabular-nums text-slate-700">
                    {formatCnpjInput(row.cnpjDigits)}
                  </td>
                  <td className="px-4 py-3.5 text-slate-700">
                    Anexo {row.anexo}
                    {row.fatorR ? ' — Fator R' : ' — sem F. R.'}
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={
                        row.situacao === 'ativa'
                          ? 'inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200'
                          : 'inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200'
                      }
                    >
                      {row.situacao === 'ativa' ? 'Ativa' : 'Inativa'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <RowActionsMenu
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
          <p className="border-t border-ca-border px-4 py-10 text-center text-base text-slate-500">
            Nenhuma empresa encontrada para este filtro.
          </p>
        ) : null}
      </div>

      <p className="print:hidden text-center text-base text-slate-500">
        Lista de demonstração — conecte a API para carregar empresas reais.
      </p>
    </div>
  )
}

const MENU_WIDTH = 192
const MENU_HEIGHT = 92

function RowActionsMenu({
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
  const menuDomId = `empresa-acoes-${rowId}`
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
        className="z-[200] rounded-md border border-ca-border bg-white py-1.5 shadow-xl ring-1 ring-black/10"
      >
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left text-base text-slate-700 hover:bg-slate-50"
          onClick={onEdit}
        >
          <Pencil className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          Editar
        </button>
        <button
          type="button"
          role="menuitem"
          className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left text-base font-medium text-red-700 hover:bg-red-50"
          onClick={onDelete}
        >
          <Trash2 className="h-4 w-4 shrink-0" aria-hidden />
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
        className="inline-flex h-11 items-center gap-1.5 rounded-md border border-ca-border bg-white px-3 text-base font-medium text-slate-600 hover:bg-slate-50"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuDomId}
        onClick={() => onOpenChange(!open)}
      >
        Ações
        <MoreHorizontal className="h-4 w-4 opacity-70" aria-hidden />
      </button>
      {menu}
    </div>
  )
}

function TabButton({
  id,
  selected,
  onClick,
  label,
  count,
  variant,
}: {
  id: string
  selected: boolean
  onClick: () => void
  label: string
  count: number
  variant: 'success' | 'muted' | 'primary'
}) {
  const color =
    variant === 'success'
      ? selected
        ? 'text-emerald-700 ring-2 ring-emerald-200 bg-emerald-50/80'
        : 'text-emerald-700 hover:bg-emerald-50/50'
      : variant === 'primary'
        ? selected
          ? 'text-ca-primary ring-2 ring-ca-primary/25 bg-sky-50/80'
          : 'text-ca-primary hover:bg-sky-50/50'
        : selected
          ? 'text-slate-800 ring-2 ring-slate-200 bg-white'
          : 'text-slate-600 hover:bg-white/80'

  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={selected}
      onClick={onClick}
      className={`rounded-md px-4 py-2.5 text-base font-semibold transition ${color}`}
    >
      {label}: {count}
    </button>
  )
}
