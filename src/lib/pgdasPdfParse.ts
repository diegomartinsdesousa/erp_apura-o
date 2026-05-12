/** Linha típica do extrato PGDAS-D (últimos 13 meses). */
export type PgdasMesLinha = {
  periodo: string
  receitaBruta: number
  folhaMesAnterior: number
}

const MONEY_RE = /(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}/g

export function parseValorBrasileiro(s: string): number {
  const t = s.trim().replace(/\./g, '').replace(',', '.')
  const n = parseFloat(t)
  return Number.isFinite(n) ? n : 0
}

function valoresMonetariosProximos(texto: string, start: number, janela: number): number[] {
  const slice = texto.slice(start, start + janela)
  const out: number[] = []
  let m: RegExpExecArray | null
  const re = new RegExp(MONEY_RE.source, 'g')
  re.lastIndex = 0
  const s = slice
  while ((m = re.exec(s)) !== null) {
    out.push(parseValorBrasileiro(m[0]))
    if (out.length >= 4) break
  }
  return out
}

/**
 * Tenta extrair competências e valores (receita bruta + folha mês anterior) do texto do PDF.
 * Heurística: períodos `AAAA-MM` ou `MM/AAAA` seguidos dos primeiros valores monetários na mesma região.
 */
export function parsePgdasTabelaDoTexto(texto: string): PgdasMesLinha[] {
  const norm = texto.replace(/\s+/g, ' ')
  type Acc = {
    periodo: string
    y: number
    m: number
    receitaBruta: number
    folhaMesAnterior: number
    pos: number
  }
  const byKey = new Map<string, Acc>()

  const push = (y: number, mon: number, indexNoTexto: number) => {
    if (mon < 1 || mon > 12 || y < 2000 || y > 2100) return
    const periodo = `${y}-${String(mon).padStart(2, '0')}`
    const vals = valoresMonetariosProximos(norm, indexNoTexto, 420)
    if (vals.length === 0) return
    const receitaBruta = vals[0] ?? 0
    const folhaMesAnterior = vals[1] ?? 0
    const prev = byKey.get(periodo)
    if (!prev || indexNoTexto < prev.pos) {
      byKey.set(periodo, {
        periodo,
        y,
        m: mon,
        receitaBruta,
        folhaMesAnterior,
        pos: indexNoTexto,
      })
    }
  }

  const reIso = /(20\d{2})-(\d{2})/g
  let m: RegExpExecArray | null
  while ((m = reIso.exec(norm)) !== null) {
    push(parseInt(m[1], 10), parseInt(m[2], 10), m.index + m[0].length)
  }

  const reBr = /\b(\d{2})\/(20\d{2})\b/g
  while ((m = reBr.exec(norm)) !== null) {
    const mon = parseInt(m[1], 10)
    const y = parseInt(m[2], 10)
    const key = `${y}-${String(mon).padStart(2, '0')}`
    if (byKey.has(key)) continue
    push(y, mon, m.index + m[0].length)
  }

  return [...byKey.values()]
    .sort((a, b) => b.y * 12 + b.m - (a.y * 12 + a.m))
    .slice(0, 13)
    .map(({ periodo, receitaBruta, folhaMesAnterior }) => ({
      periodo,
      receitaBruta,
      folhaMesAnterior,
    }))
}

export function totaisPgdasLinhas(linhas: PgdasMesLinha[]): { receita: number; folha: number } {
  return linhas.reduce(
    (z, r) => ({
      receita: z.receita + r.receitaBruta,
      folha: z.folha + r.folhaMesAnterior,
    }),
    { receita: 0, folha: 0 },
  )
}
