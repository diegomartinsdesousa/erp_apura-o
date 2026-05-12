import { CheckCircle2, Moon, Puzzle, Upload } from 'lucide-react'
import { useCallback, useId, useRef, useState } from 'react'
import type { EmpresaRow } from '../data/empresasSeed'
import { loadEmpresas } from '../data/empresasStorage'
import { salvarPgdasLancamentosEmpresa } from '../data/pgdasImportStorage'
import { formatCnpjInput } from '../lib/cnpj'
import { extractPdfTextPrimeirasPaginas, matchEmpresaPeloPdf } from '../lib/pgdasPdfIdentify'
import { parsePgdasTabelaDoTexto, totaisPgdasLinhas, type PgdasMesLinha } from '../lib/pgdasPdfParse'

const PGDAS_MAX_PAGES = 36

type GravacaoResumo = {
  concluida: boolean
  inseridos: number
  atualizados: number
}

type ArquivoAnalisado = {
  id: string
  nome: string
  tamanhoBytes: number
  status: 'pendente' | 'lendo' | 'ok' | 'erro'
  mensagemErro?: string
  cnpjDetectado?: string
  empresa?: EmpresaRow | null
  multiplosCadastrados?: boolean
  linhasPgdas?: PgdasMesLinha[]
  gravacao?: GravacaoResumo
}

function novoId(): string {
  return crypto.randomUUID()
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

const fmtBrl = (n: number) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function PgdasPage() {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [arrastando, setArrastando] = useState(false)
  const [arquivos, setArquivos] = useState<ArquivoAnalisado[]>([])
  const [processando, setProcessando] = useState(false)

  const processarLista = useCallback(async (files: File[]) => {
    const pdfs = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name))
    if (pdfs.length === 0) return

    const base: ArquivoAnalisado[] = pdfs.map((f) => ({
      id: novoId(),
      nome: f.name,
      tamanhoBytes: f.size,
      status: 'pendente',
    }))
    setArquivos((prev) => [...prev, ...base])
    setProcessando(true)

    const emp = loadEmpresas()

    for (let i = 0; i < base.length; i++) {
      const item = base[i]!
      const file = pdfs[i]
      if (!file) continue

      setArquivos((prev) => prev.map((a) => (a.id === item.id ? { ...a, status: 'lendo' as const } : a)))

      try {
        const buf = await file.arrayBuffer()
        const texto = await extractPdfTextPrimeirasPaginas(buf, PGDAS_MAX_PAGES)
        const { cnpjDetectado, empresa, multiplosCadastrados } = matchEmpresaPeloPdf(texto, emp)
        const linhasPgdas = parsePgdasTabelaDoTexto(texto)

        setArquivos((prev) =>
          prev.map((a) =>
            a.id === item.id
              ? {
                  ...a,
                  status: 'ok' as const,
                  cnpjDetectado,
                  empresa,
                  multiplosCadastrados,
                  linhasPgdas,
                  gravacao: undefined,
                }
              : a,
          ),
        )
      } catch (e) {
        setArquivos((prev) =>
          prev.map((a) =>
            a.id === item.id
              ? {
                  ...a,
                  status: 'erro' as const,
                  mensagemErro: e instanceof Error ? e.message : 'Falha ao ler o PDF.',
                }
              : a,
          ),
        )
      }
    }

    setProcessando(false)
  }, [])

  const onFilesInput = (list: FileList | null) => {
    if (!list?.length) return
    void processarLista([...list])
  }

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setArrastando(false)
    onFilesInput(e.dataTransfer.files)
  }

  const limparLista = () => setArquivos([])

  const podeSalvarArquivo = (a: ArquivoAnalisado) =>
    a.status === 'ok' &&
    a.empresa != null &&
    (a.linhasPgdas?.length ?? 0) > 0 &&
    !a.gravacao?.concluida

  const salvarUm = (id: string) => {
    setArquivos((prev) => {
      const next = [...prev]
      const idx = next.findIndex((x) => x.id === id)
      const a = next[idx]
      if (!a || !podeSalvarArquivo(a) || !a.empresa || !a.linhasPgdas?.length) return prev
      const { inseridos, atualizados } = salvarPgdasLancamentosEmpresa(a.empresa.id, a.linhasPgdas)
      next[idx] = {
        ...a,
        gravacao: { concluida: true, inseridos, atualizados },
      }
      return next
    })
  }

  const salvarTodos = () => {
    setArquivos((prev) => {
      const next = [...prev]
      for (let idx = 0; idx < next.length; idx++) {
        const a = next[idx]!
        if (!podeSalvarArquivo(a) || !a.empresa || !a.linhasPgdas?.length) continue
        const { inseridos, atualizados } = salvarPgdasLancamentosEmpresa(a.empresa.id, a.linhasPgdas)
        next[idx] = { ...a, gravacao: { concluida: true, inseridos, atualizados } }
      }
      return next
    })
  }

  const algumSalvavel = arquivos.some(podeSalvarArquivo)
  const algumSemEmpresa = arquivos.some((a) => a.status === 'ok' && !a.empresa)

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col items-center justify-start bg-gradient-to-b from-sky-50 via-white to-[#eef1f6] py-6 sm:py-10">
      <div
        className={`w-full rounded-2xl border border-sky-200/80 bg-white px-6 py-8 shadow-lg shadow-sky-900/5 sm:px-10 sm:py-10 ${
          arquivos.length > 0 ? 'max-w-5xl' : 'max-w-xl'
        }`}
      >
        <div className="flex flex-col items-center text-center">
          <div
            className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500 shadow-sm ring-2 ring-sky-200"
            aria-hidden
          >
            <Moon className="h-6 w-6 text-amber-200" strokeWidth={2} />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-sky-500 sm:text-2xl">
            Importar Lançamentos — PGDAS-D
          </h1>
          <p className="mt-2 max-w-xl text-sm text-slate-600">
            Envie um ou vários PDFs do extrato PGDAS-D. Após a leitura, confira na tela o CNPJ, a empresa e a
            prévia dos lançamentos (receita bruta e folha). Use <strong>Salvar</strong> em cada arquivo ou{' '}
            <strong>Salvar todos</strong> de uma vez.
          </p>
        </div>

        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="sr-only"
          onChange={(e) => {
            onFilesInput(e.target.files)
            e.target.value = ''
          }}
        />

        <button
          type="button"
          disabled={processando}
          onClick={() => inputRef.current?.click()}
          onDragEnter={(e) => {
            e.preventDefault()
            setArrastando(true)
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setArrastando(true)
          }}
          onDragLeave={(e) => {
            e.preventDefault()
            if (e.currentTarget.contains(e.relatedTarget as Node)) return
            setArrastando(false)
          }}
          onDrop={onDrop}
          className={[
            'mt-8 flex w-full flex-col items-center rounded-xl border-2 border-dashed px-4 py-10 transition-colors',
            processando ? 'cursor-wait opacity-80' : 'cursor-pointer hover:bg-sky-50/50',
            arrastando ? 'border-sky-500 bg-sky-50' : 'border-sky-400 text-sky-600',
          ].join(' ')}
        >
          <Puzzle className="mb-3 h-9 w-9 text-emerald-600" strokeWidth={1.5} aria-hidden />
          <span className="text-base font-semibold text-sky-600">
            Arraste os arquivos PDF aqui ou clique para selecionar
          </span>
          <span className="mt-2 flex items-center gap-1.5 text-sm text-sky-700/90">
            <Upload className="h-4 w-4 shrink-0" aria-hidden />
            Formatos aceitos: .pdf (extrato PGDAS-D) — vários arquivos de uma vez
          </span>
        </button>

        {processando ? (
          <p className="mt-4 text-center text-sm text-slate-600">Lendo PDFs, CNPJ e tabela de competências…</p>
        ) : null}

        {arquivos.length > 0 ? (
          <div className="mt-8 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
                Arquivos na fila ({arquivos.length})
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!algumSalvavel || processando}
                  onClick={salvarTodos}
                  className="rounded-lg bg-gradient-to-r from-sky-500 to-ca-primary px-5 py-2.5 text-sm font-bold uppercase tracking-wide text-white shadow-md transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Salvar todos
                </button>
                <button
                  type="button"
                  onClick={limparLista}
                  className="text-sm font-medium text-ca-primary hover:underline"
                >
                  Limpar lista
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-ca-border bg-surface-muted">
              <table className="w-full min-w-[520px] text-left text-sm">
                <thead>
                  <tr className="border-b border-ca-border bg-white text-xs font-semibold uppercase text-slate-600">
                    <th className="px-3 py-2">Arquivo</th>
                    <th className="hidden px-3 py-2 md:table-cell">CNPJ</th>
                    <th className="px-3 py-2">Empresa</th>
                    <th className="px-3 py-2">Linhas</th>
                    <th className="px-3 py-2">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {arquivos.map((a) => (
                    <tr key={a.id} className="border-b border-ca-border/80 bg-white last:border-0">
                      <td className="max-w-[160px] truncate px-3 py-2.5 font-medium text-slate-800" title={a.nome}>
                        {a.nome}
                        <div className="text-xs font-normal text-slate-500">{formatBytes(a.tamanhoBytes)}</div>
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-2.5 text-slate-700 md:table-cell">
                        {a.status === 'lendo' || a.status === 'pendente'
                          ? '…'
                          : a.cnpjDetectado
                            ? formatCnpjInput(a.cnpjDetectado)
                            : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-800">
                        {a.status === 'lendo' || a.status === 'pendente' ? (
                          <span className="text-slate-500">…</span>
                        ) : a.status === 'erro' ? (
                          <span className="text-red-700">—</span>
                        ) : a.empresa ? (
                          <span className="font-medium">{a.empresa.razaoSocial}</span>
                        ) : a.cnpjDetectado ? (
                          <span className="text-amber-800">Não cadastrado</span>
                        ) : (
                          <span className="text-amber-800">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-slate-700">
                        {a.status === 'ok' ? (a.linhasPgdas?.length ?? 0) : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        {a.status === 'pendente' || a.status === 'lendo' ? (
                          <span className="text-xs text-slate-500">Processando</span>
                        ) : a.status === 'erro' ? (
                          <span className="text-xs text-red-700" title={a.mensagemErro}>
                            Erro
                          </span>
                        ) : a.gravacao?.concluida ? (
                          <span className="text-xs font-medium text-emerald-700">Salvo</span>
                        ) : (
                          <span className="text-xs text-slate-600">Prévia</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {arquivos.some((a) => a.multiplosCadastrados) ? (
              <p className="text-xs text-slate-600">
                Quando há mais de um CNPJ cadastrado no PDF, usamos o que aparece primeiro no texto (em geral o
                declarante).
              </p>
            ) : null}

            {arquivos
              .filter((a) => a.status === 'ok')
              .map((a) => (
                <PreviewImportacaoCard
                  key={a.id}
                  arquivo={a}
                  podeSalvar={podeSalvarArquivo(a)}
                  onSalvar={() => salvarUm(a.id)}
                  fmtBrl={fmtBrl}
                />
              ))}

            {algumSemEmpresa && arquivos.some((a) => a.status === 'ok') ? (
              <p className="text-xs text-slate-600">
                <strong>Nome: Não encontrado</strong> indica CNPJ ainda sem cadastro — inclua a empresa em{' '}
                <strong>Cadastros → Empresas</strong> antes de salvar. PDFs escaneados podem não ter texto
                extraível; prefira o PDF gerado pelo PGDAS-D.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
}

function PreviewImportacaoCard({
  arquivo,
  podeSalvar,
  onSalvar,
  fmtBrl,
}: {
  arquivo: ArquivoAnalisado
  podeSalvar: boolean
  onSalvar: () => void
  fmtBrl: (n: number) => string
}) {
  const a = arquivo
  const linhas = a.linhasPgdas ?? []
  const tot = totaisPgdasLinhas(linhas)
  const nomeExibicao =
    a.empresa?.razaoSocial ?? (a.cnpjDetectado ? 'Não encontrado' : '—')
  const processadoOk = a.status === 'ok' && !a.mensagemErro

  return (
    <section className="rounded-xl border border-sky-200/90 bg-sky-50/30 p-4 sm:p-6">
      <h3 className="border-b border-sky-200 pb-2 text-center text-base font-bold text-sky-600 sm:text-lg">
        {a.nome}
      </h3>

      {processadoOk ? (
        <div className="mt-4 rounded-lg border border-dashed border-sky-400 bg-white/90 px-4 py-3 sm:px-5">
          <div className="flex items-start gap-2 text-emerald-700">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            <p className="text-sm font-semibold">Arquivo processado com sucesso!</p>
          </div>
          <dl className="mt-3 grid gap-1 text-sm text-slate-800 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase text-slate-500">CNPJ</dt>
              <dd className="font-mono text-base">
                {a.cnpjDetectado ? formatCnpjInput(a.cnpjDetectado) : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-slate-500">Nome</dt>
              <dd className={a.empresa ? 'font-medium' : 'text-amber-900'}>{nomeExibicao}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            Receitas Brutas e Folha (últimos 13 meses) — Antes de importar, cadastre a empresa se o nome aparecer
            como «Não encontrado». O total da folha será gravado na coluna de folha do mês anterior (CPP / folha no
            motor de apuração na próxima etapa).
          </p>
        </div>
      ) : null}

      {linhas.length > 0 ? (
        <div className="mt-4 overflow-hidden rounded-lg border border-ca-border bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-ca-border bg-slate-50 text-left text-xs font-semibold uppercase text-slate-600">
                <th className="px-3 py-2">Período</th>
                <th className="px-3 py-2 text-right">Receita bruta</th>
                <th className="px-3 py-2 text-right">Folha mês anterior</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((row) => (
                <tr key={row.periodo} className="border-b border-ca-border/70 last:border-0">
                  <td className="px-3 py-2 font-mono text-slate-800">{row.periodo}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-800">{fmtBrl(row.receitaBruta)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                    {fmtBrl(row.folhaMesAnterior)}
                  </td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <td className="px-3 py-2.5 text-slate-900">Total</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-900">{fmtBrl(tot.receita)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums text-slate-900">{fmtBrl(tot.folha)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : processadoOk ? (
        <p className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Não foi possível montar a tabela de competências a partir do texto do PDF (layout ou PDF sem camada de
          texto). O CNPJ acima pode ainda ter sido detectado.
        </p>
      ) : null}

      <div className="mt-4 flex flex-col gap-3">
        <button
          type="button"
          disabled={!podeSalvar}
          onClick={onSalvar}
          className="w-full rounded-lg bg-gradient-to-r from-sky-500 to-ca-primary px-6 py-3 text-sm font-bold uppercase tracking-wide text-white shadow-md transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40 sm:max-w-xs"
        >
          Salvar
        </button>
        {!a.empresa && linhas.length > 0 ? (
          <p className="text-xs text-amber-900">Cadastre a empresa para habilitar Salvar.</p>
        ) : null}
        {a.gravacao?.concluida ? <ResumoGravacao g={a.gravacao} /> : null}
      </div>
    </section>
  )
}

function ResumoGravacao({ g }: { g: GravacaoResumo }) {
  return (
    <div className="flex flex-col gap-1 text-sm sm:items-end">
      <div className="flex items-center gap-2 font-semibold text-emerald-700">
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
        Importação concluída
      </div>
      <p className="text-slate-700">
        Inseridos: <strong>{g.inseridos}</strong>
        {' · '}
        Atualizados: <strong>{g.atualizados}</strong>
      </p>
    </div>
  )
}
