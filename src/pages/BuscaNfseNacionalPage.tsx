import { ExternalLink, FileKey2, Info, ListOrdered, Loader2, Save, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { loadBuscaNfseConfig, saveBuscaNfseConfig } from '../data/buscaNfseConfigStorage'
import {
  encryptPkcs12ForInfosimples,
  encryptSecretForInfosimples,
  fileToBase64,
  parseEmitidasResponse,
  postNfseDetalhes,
  postNfseEmitidas,
} from '../lib/infosimplesNfseDetalhes'
import { cnpjDigits, formatCnpjInput } from '../lib/cnpj'
import { formatCpfInput } from '../lib/cpfCnpj'
import type { InfosimplesNfseDetalhesResponse } from '../types/infosimplesNfseDetalhes'
import type { InfosimplesNfseEmitidasResponse, NfseEmitidaRow } from '../types/infosimplesNfseEmitidas'

type AuthMode = 'login' | 'cert'
type ConsultaTipo = 'emitidas' | 'detalhes'

function onlyDigits(s: string): string {
  return s.replace(/\D/g, '')
}

function normalizeChave(s: string): string {
  return s.replace(/\s/g, '').trim()
}

function getInitialBuscaNfseState() {
  const s = loadBuscaNfseConfig()
  const envToken = (import.meta.env.VITE_INFOSIMPLES_TOKEN as string | undefined)?.trim() ?? ''
  const envCrypto = (import.meta.env.VITE_INFOSIMPLES_CRYPTO_KEY as string | undefined)?.trim() ?? ''
  const consultaTipo: ConsultaTipo = s.consultaTipo === 'detalhes' ? 'detalhes' : 'emitidas'
  const cnpjRaw = s.loginCnpj?.trim()
  const cpfRaw = s.loginCpf?.trim()
  return {
    consultaTipo,
    token: s.token?.trim() || envToken,
    chave: s.chave?.trim() ?? '',
    pagina: s.pagina?.replace(/\D/g, '').slice(0, 6) || '1',
    authMode: (s.authMode === 'cert' ? 'cert' : 'login') as AuthMode,
    loginCnpj: cnpjRaw ? formatCnpjInput(cnpjDigits(cnpjRaw)) : '',
    loginCpf: cpfRaw ? formatCpfInput(onlyDigits(cpfRaw)) : '',
    loginSenha: s.loginSenha ?? '',
    cryptoKey: s.cryptoKey?.trim() || envCrypto,
    timeoutSec: s.timeoutSec?.replace(/\D/g, '').slice(0, 4) || '300',
  }
}

export function BuscaNfseNacionalPage() {
  const [init] = useState(() => getInitialBuscaNfseState())

  const [consultaTipo, setConsultaTipo] = useState<ConsultaTipo>(init.consultaTipo)
  const [token, setToken] = useState(init.token)
  const [chave, setChave] = useState(init.chave)
  const [pagina, setPagina] = useState(init.pagina)
  const [authMode, setAuthMode] = useState<AuthMode>(init.authMode)
  const [loginCnpj, setLoginCnpj] = useState(init.loginCnpj)
  const [loginCpf, setLoginCpf] = useState(init.loginCpf)
  const [loginSenha, setLoginSenha] = useState(init.loginSenha)
  const [cryptoKey, setCryptoKey] = useState(init.cryptoKey)
  const [certFile, setCertFile] = useState<File | null>(null)
  const [certSenha, setCertSenha] = useState('')
  const [timeoutSec, setTimeoutSec] = useState(init.timeoutSec)
  const [loading, setLoading] = useState(false)
  const [resultDetalhes, setResultDetalhes] = useState<InfosimplesNfseDetalhesResponse | null>(null)
  const [resultEmitidas, setResultEmitidas] = useState<InfosimplesNfseEmitidasResponse | null>(null)
  const [clientError, setClientError] = useState<string | null>(null)
  const [configMsg, setConfigMsg] = useState<string | null>(null)

  const portalEmitidasUrl = 'https://www.nfse.gov.br/EmissorNacional/Notas/Emitidas'

  const cnpjDigits = useMemo(() => onlyDigits(loginCnpj), [loginCnpj])
  const cpfDigits = useMemo(() => onlyDigits(loginCpf), [loginCpf])

  const applyAuth = async (body: Record<string, string>) => {
    if (authMode === 'login') {
      if (cpfDigits.length > 0 && cpfDigits.length < 11) {
        throw new Error('CPF do login incompleto ou use CNPJ.')
      }
      if (cnpjDigits.length > 0 && cnpjDigits.length < 14) {
        throw new Error('CNPJ do login incompleto ou use CPF.')
      }
      if (!cpfDigits && !cnpjDigits) {
        throw new Error('Informe CPF ou CNPJ do perfil no Portal de Gestão NFS-e.')
      }
      if (cpfDigits && cnpjDigits) {
        throw new Error('Preencha apenas CPF ou CNPJ do login, não os dois.')
      }
      if (!loginSenha.trim()) {
        throw new Error('Informe a senha do perfil no portal.')
      }
      if (cpfDigits) body.login_cpf = cpfDigits
      if (cnpjDigits) body.login_cnpj = cnpjDigits
      body.login_senha = loginSenha
    } else {
      const ck = cryptoKey.trim()
      if (!ck) {
        throw new Error('Para certificado A1, informe a chave de criptografia InfoSimples (mesma usada no encrypt).')
      }
      if (!certFile) {
        throw new Error('Selecione o arquivo .pfx ou .p12 do certificado A1.')
      }
      if (!certSenha.trim()) {
        throw new Error('Informe a senha do certificado A1.')
      }
      const b64 = await fileToBase64(certFile)
      body.pkcs12_cert = await encryptPkcs12ForInfosimples(b64, ck)
      body.pkcs12_pass = await encryptSecretForInfosimples(certSenha, ck)
    }
  }

  const salvarConfiguracoes = () => {
    saveBuscaNfseConfig({
      token: token.trim(),
      cryptoKey: cryptoKey.trim(),
      timeoutSec: timeoutSec.trim(),
      pagina: pagina.trim(),
      consultaTipo,
      authMode,
      loginCnpj,
      loginCpf,
      loginSenha,
      chave: chave.trim(),
    })
    setConfigMsg('Configurações salvas neste navegador (localStorage).')
    setClientError(null)
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setClientError(null)
    setConfigMsg(null)
    setResultDetalhes(null)
    setResultEmitidas(null)

    const t = token.trim()
    if (!t) {
      setClientError('Informe o token da API InfoSimples.')
      return
    }

    const body: Record<string, string> = {
      token: t,
      timeout: timeoutSec.trim() || '300',
    }

    try {
      if (consultaTipo === 'detalhes') {
        const ch = normalizeChave(chave)
        if (ch.length < 11 || ch.length > 55) {
          setClientError('Informe a chave de acesso da NFS-e (tamanho inválido).')
          return
        }
        body.chave = ch
        await applyAuth(body)
        setLoading(true)
        const res = await postNfseDetalhes(body)
        setResultDetalhes(res)
      } else {
        const p = pagina.trim().replace(/\D/g, '') || '1'
        body.pagina = p
        await applyAuth(body)
        setLoading(true)
        const res = await postNfseEmitidas(body)
        setResultEmitidas(res)
      }
    } catch (err) {
      setClientError(err instanceof Error ? err.message : 'Falha na requisição.')
    } finally {
      setLoading(false)
    }
  }

  const primeiroDetalhe = resultDetalhes?.data?.[0]
  const detalhesNota = primeiroDetalhe?.detalhes_nota
  const { notas: notasEmitidas, totalPaginas, totalRegistros } = resultEmitidas
    ? parseEmitidasResponse(resultEmitidas)
    : { notas: [] as NfseEmitidaRow[], totalPaginas: undefined, totalRegistros: undefined }

  const irDetalhesComChave = (chaveAcesso: string) => {
    setConsultaTipo('detalhes')
    setChave(chaveAcesso.replace(/\s/g, ''))
    setResultDetalhes(null)
    setResultEmitidas(null)
    setClientError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="rounded-md border border-sky-200/80 bg-sky-50/70 p-5">
        <div className="flex gap-3">
          <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-800" aria-hidden />
          <div className="min-w-0 space-y-2 text-base leading-relaxed text-slate-800">
            <p>
              A InfoSimples expõe duas consultas ao Portal de Gestão NFS-e:{' '}
              <strong>Notas emitidas</strong> (lista por login, sem chave) e <strong>Detalhes</strong> (DANFS-e e XML
              por chave de acesso).
            </p>
            <p>
              Se você <strong>não tem a chave</strong>, use <strong>Listar notas emitidas</strong> com CPF/CNPJ e senha
              (ou certificado). A resposta traz a <strong>chave de cada nota</strong>; depois você pode abrir a aba
              Detalhes para baixar XML/DANFS-e.
            </p>
            <p>
              <a
                href={portalEmitidasUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-ca-primary hover:underline"
              >
                Portal — Notas emitidas
                <ExternalLink className="h-4 w-4" aria-hidden />
              </a>
            </p>
            <p className="text-sm text-slate-700">
              Em desenvolvimento local, o Vite encaminha <code className="rounded bg-white/80 px-1">/api/infosimples</code>{' '}
              para a API (evita CORS). Em produção, use um backend ou defina{' '}
              <code className="rounded bg-white/80 px-1">VITE_INFOSIMPLES_API_BASE</code>. Não publique token em
              repositório público.
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="space-y-6 rounded-md border border-ca-border bg-white p-6 shadow-sm sm:p-8"
        noValidate
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-ink">Busca NFSe (InfoSimples)</h1>
            <p className="mt-1 text-base text-ink-muted">
              {consultaTipo === 'emitidas' ? (
                <>
                  POST{' '}
                  <span className="font-mono text-sm">/api/v2/consultas/receita-federal/nfse-emitidas</span>
                </>
              ) : (
                <>
                  POST{' '}
                  <span className="font-mono text-sm">/api/v2/consultas/receita-federal/nfse-detalhes</span>
                </>
              )}
            </p>
          </div>
          <div
            className="inline-flex rounded-lg border border-ca-border bg-surface-muted p-1"
            role="tablist"
            aria-label="Tipo de consulta"
          >
            <button
              type="button"
              role="tab"
              aria-selected={consultaTipo === 'emitidas'}
              onClick={() => {
                setConsultaTipo('emitidas')
                setClientError(null)
                setConfigMsg(null)
                setResultDetalhes(null)
                setResultEmitidas(null)
              }}
              className={`rounded-md px-4 py-2.5 text-sm font-semibold transition sm:text-base ${
                consultaTipo === 'emitidas'
                  ? 'bg-white text-ca-primary shadow-sm ring-1 ring-ca-primary/20'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <ListOrdered className="h-4 w-4 shrink-0" aria-hidden />
                Listar emitidas
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={consultaTipo === 'detalhes'}
              onClick={() => {
                setConsultaTipo('detalhes')
                setClientError(null)
                setConfigMsg(null)
                setResultDetalhes(null)
                setResultEmitidas(null)
              }}
              className={`rounded-md px-4 py-2.5 text-sm font-semibold transition sm:text-base ${
                consultaTipo === 'detalhes'
                  ? 'bg-white text-ca-primary shadow-sm ring-1 ring-ca-primary/20'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <Search className="h-4 w-4 shrink-0" aria-hidden />
                Detalhes por chave
              </span>
            </button>
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="nfse-token" className="block text-sm font-semibold text-slate-800">
              Token da API InfoSimples *
            </label>
            <input
              id="nfse-token"
              type="password"
              autoComplete="off"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Ou defina VITE_INFOSIMPLES_TOKEN no .env"
              className="mt-2 w-full rounded-md border border-ca-border bg-white px-4 py-3 font-mono text-sm text-slate-900 outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
            />
          </div>

          {consultaTipo === 'detalhes' ? (
            <div className="sm:col-span-2">
              <label htmlFor="nfse-chave" className="block text-sm font-semibold text-slate-800">
                Chave de acesso da NFS-e *
              </label>
              <input
                id="nfse-chave"
                type="text"
                autoComplete="off"
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                placeholder="Cole a chave (ou use «Listar emitidas» e o botão na tabela)"
                className="mt-2 w-full rounded-md border border-ca-border bg-white px-4 py-3 font-mono text-sm text-slate-900 outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="nfse-pagina" className="block text-sm font-semibold text-slate-800">
                Página *
              </label>
              <p className="mt-0.5 text-sm text-ink-muted">Paginação da lista no portal (comece em 1).</p>
              <input
                id="nfse-pagina"
                type="text"
                inputMode="numeric"
                value={pagina}
                onChange={(e) => setPagina(e.target.value.replace(/\D/g, '').slice(0, 6) || '1')}
                className="mt-2 w-full max-w-[140px] rounded-md border border-ca-border bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
              />
            </div>
          )}

          <div>
            <label htmlFor="nfse-timeout" className="block text-sm font-semibold text-slate-800">
              Timeout (segundos)
            </label>
            <input
              id="nfse-timeout"
              type="text"
              inputMode="numeric"
              value={timeoutSec}
              onChange={(e) => setTimeoutSec(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="mt-2 w-full max-w-[140px] rounded-md border border-ca-border bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
            />
          </div>
        </div>

        <fieldset className="space-y-3 border-0 p-0">
          <legend className="text-base font-semibold text-slate-800">Autenticação no portal</legend>
          <div className="flex flex-wrap gap-6">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-base">
              <input
                type="radio"
                name="auth"
                checked={authMode === 'login'}
                onChange={() => setAuthMode('login')}
                className="text-ca-primary"
              />
              CPF/CNPJ e senha do Portal de Gestão NFS-e
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-base">
              <input
                type="radio"
                name="auth"
                checked={authMode === 'cert'}
                onChange={() => setAuthMode('cert')}
                className="text-ca-primary"
              />
              Certificado digital A1 (.pfx / .p12)
            </label>
          </div>

          {authMode === 'login' ? (
            <div className="mt-4 grid gap-4 rounded-md border border-ca-border bg-surface-muted p-4 sm:grid-cols-2">
              <div>
                <label htmlFor="login-cnpj" className="block text-sm font-semibold text-slate-800">
                  CNPJ do perfil (opcional se usar CPF)
                </label>
                <input
                  id="login-cnpj"
                  type="text"
                  inputMode="numeric"
                  value={loginCnpj}
                  onChange={(e) => {
                    setLoginCnpj(formatCnpjInput(e.target.value))
                    if (e.target.value) setLoginCpf('')
                  }}
                  placeholder="00.000.000/0000-00"
                  className="mt-2 w-full rounded-md border border-ca-border bg-white px-4 py-3 text-base tabular-nums outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
                />
              </div>
              <div>
                <label htmlFor="login-cpf" className="block text-sm font-semibold text-slate-800">
                  CPF do perfil (opcional se usar CNPJ)
                </label>
                <input
                  id="login-cpf"
                  type="text"
                  inputMode="numeric"
                  value={loginCpf}
                  onChange={(e) => {
                    setLoginCpf(formatCpfInput(e.target.value))
                    if (e.target.value) setLoginCnpj('')
                  }}
                  placeholder="000.000.000-00"
                  className="mt-2 w-full rounded-md border border-ca-border bg-white px-4 py-3 text-base tabular-nums outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="login-senha" className="block text-sm font-semibold text-slate-800">
                  Senha do perfil no portal
                </label>
                <input
                  id="login-senha"
                  type="password"
                  autoComplete="off"
                  value={loginSenha}
                  onChange={(e) => setLoginSenha(e.target.value)}
                  className="mt-2 w-full max-w-md rounded-md border border-ca-border bg-white px-4 py-3 text-base outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
                />
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4 rounded-md border border-ca-border bg-surface-muted p-4">
              <div>
                <label htmlFor="crypto-key" className="block text-sm font-semibold text-slate-800">
                  Chave de criptografia InfoSimples *
                </label>
                <p className="mt-0.5 text-sm text-ink-muted">
                  Mesma chave usada em <code className="rounded bg-white px-1">encrypt(..., chave)</code> da documentação.
                </p>
                <input
                  id="crypto-key"
                  type="password"
                  autoComplete="off"
                  value={cryptoKey}
                  onChange={(e) => setCryptoKey(e.target.value)}
                  placeholder="Ou VITE_INFOSIMPLES_CRYPTO_KEY no .env"
                  className="mt-2 w-full rounded-md border border-ca-border bg-white px-4 py-3 font-mono text-sm outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
                />
              </div>
              <div>
                <span className="block text-sm font-semibold text-slate-800">Certificado A1</span>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-ca-border bg-white px-5 py-3 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50">
                    <FileKey2 className="mr-2 h-5 w-5 text-ca-primary" aria-hidden />
                    {certFile ? 'Trocar arquivo' : 'Selecionar .pfx / .p12'}
                    <input
                      type="file"
                      accept=".pfx,.p12,application/x-pkcs12"
                      className="sr-only"
                      onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                  {certFile ? (
                    <span className="truncate text-base text-slate-600" title={certFile.name}>
                      {certFile.name}
                    </span>
                  ) : null}
                </div>
              </div>
              <div>
                <label htmlFor="cert-pass" className="block text-sm font-semibold text-slate-800">
                  Senha do certificado A1
                </label>
                <input
                  id="cert-pass"
                  type="password"
                  autoComplete="new-password"
                  value={certSenha}
                  onChange={(e) => setCertSenha(e.target.value)}
                  className="mt-2 w-full max-w-md rounded-md border border-ca-border bg-white px-4 py-3 text-base outline-none focus:border-ca-primary/50 focus:ring-2 focus:ring-ca-primary/20"
                />
              </div>
            </div>
          )}
        </fieldset>

        {clientError ? (
          <p className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-base font-medium text-red-800" role="alert">
            {clientError}
          </p>
        ) : null}

        {configMsg ? (
          <p className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-base font-medium text-emerald-900" role="status">
            {configMsg}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 border-t border-ca-border pt-6">
          <button
            type="button"
            onClick={salvarConfiguracoes}
            className="inline-flex h-12 items-center gap-2 rounded-md border border-ca-border bg-white px-6 text-base font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
          >
            <Save className="h-5 w-5" aria-hidden />
            Salvar configurações
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-12 items-center gap-2 rounded-md bg-ca-primary px-6 text-base font-semibold text-white shadow-sm hover:bg-ca-primary-hover disabled:opacity-60"
          >
          {loading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : null}
          {consultaTipo === 'emitidas' ? (
            <>
              <ListOrdered className="h-5 w-5" aria-hidden />
              Listar notas emitidas
            </>
          ) : (
            <>
              <Search className="h-5 w-5" aria-hidden />
              Consultar detalhes (XML / DANFS-e)
            </>
          )}
          </button>
        </div>
        <p className="text-sm text-ink-muted">
          O botão <strong>Salvar configurações</strong> grava token, chave de criptografia, timeout, página, tipo de
          consulta, modo de autenticação e dados de login do portal neste navegador. O arquivo do certificado A1 não é
          armazenado. Em produção prefira backend ou cofre para segredos.
        </p>
      </form>

      {resultEmitidas ? (
        <div className="space-y-4 rounded-md border border-ca-border bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-semibold text-ink">Notas emitidas — resposta</h2>
          <p className="text-base">
            <span className="font-semibold">Código:</span> {resultEmitidas.code}
            {resultEmitidas.code_message ? ` — ${resultEmitidas.code_message}` : ''}
          </p>
          {resultEmitidas.errors && resultEmitidas.errors.length > 0 ? (
            <ul className="list-inside list-disc text-base text-red-800">
              {resultEmitidas.errors.map((er) => (
                <li key={er}>{er}</li>
              ))}
            </ul>
          ) : null}
          {resultEmitidas.header ? (
            <div className="rounded-md bg-slate-50 p-4 text-sm text-slate-700">
              <p>
                <span className="font-semibold">Serviço:</span> {String(resultEmitidas.header.service ?? '—')}
              </p>
            </div>
          ) : null}
          {(totalPaginas != null || totalRegistros != null) && (
            <p className="text-base text-ink-muted">
              {totalRegistros != null ? (
                <>
                  <span className="font-semibold text-ink">Total de registros:</span> {String(totalRegistros)}
                </>
              ) : null}
              {totalPaginas != null ? (
                <>
                  {totalRegistros != null ? ' · ' : null}
                  <span className="font-semibold text-ink">Páginas:</span> {String(totalPaginas)}
                </>
              ) : null}
            </p>
          )}
          {resultEmitidas.code === 200 && notasEmitidas.length > 0 ? (
            <div className="overflow-x-auto rounded-md border border-ca-border">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-ca-border bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="px-3 py-3">Chave</th>
                    <th className="px-3 py-3">Competência</th>
                    <th className="px-3 py-3">Emissão</th>
                    <th className="px-3 py-3">Nome</th>
                    <th className="px-3 py-3">Valor</th>
                    <th className="px-3 py-3">Situação</th>
                    <th className="px-3 py-3 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {notasEmitidas.map((row, idx) => (
                    <tr key={row.chave_acesso ?? String(idx)} className="border-b border-ca-border last:border-0">
                      <td className="max-w-[200px] px-3 py-2 font-mono text-xs break-all text-slate-800">
                        {row.chave_acesso ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-700">{row.competencia ?? '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-700">{row.data_emissao ?? '—'}</td>
                      <td className="max-w-[220px] truncate px-3 py-2 text-slate-800" title={row.nome}>
                        {row.nome ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-700">{row.preco_servico ?? '—'}</td>
                      <td className="px-3 py-2 text-slate-700">{row.situacao ?? '—'}</td>
                      <td className="px-3 py-2 text-right">
                        {row.chave_acesso ? (
                          <button
                            type="button"
                            onClick={() => irDetalhesComChave(row.chave_acesso!)}
                            className="text-sm font-semibold text-ca-primary hover:underline"
                          >
                            Detalhes
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : resultEmitidas.code === 200 ? (
            <p className="text-base text-ink-muted">Nenhuma nota retornada nesta página.</p>
          ) : null}
          {resultEmitidas.code >= 600 && resultEmitidas.code <= 799 ? (
            <p className="text-base text-amber-900">
              Código na faixa 600–799: verifique credenciais e parâmetros conforme a documentação InfoSimples.
            </p>
          ) : null}
          <details className="rounded-md border border-ca-border bg-slate-50 p-3">
            <summary className="cursor-pointer text-base font-medium text-slate-800">JSON bruto (emitidas)</summary>
            <pre className="mt-3 max-h-64 overflow-auto text-xs leading-relaxed text-slate-800">
              {JSON.stringify(resultEmitidas, null, 2)}
            </pre>
          </details>
        </div>
      ) : null}

      {resultDetalhes ? (
        <div className="space-y-4 rounded-md border border-ca-border bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-xl font-semibold text-ink">Detalhes — resposta da API</h2>
          <p className="text-base">
            <span className="font-semibold">Código:</span> {resultDetalhes.code}
            {resultDetalhes.code_message ? ` — ${resultDetalhes.code_message}` : ''}
          </p>

          {resultDetalhes.errors && resultDetalhes.errors.length > 0 ? (
            <ul className="list-inside list-disc text-base text-red-800">
              {resultDetalhes.errors.map((er) => (
                <li key={er}>{er}</li>
              ))}
            </ul>
          ) : null}

          {resultDetalhes.header ? (
            <div className="rounded-md bg-slate-50 p-4 text-sm text-slate-700">
              <p>
                <span className="font-semibold">Serviço:</span> {resultDetalhes.header.service ?? '—'}
              </p>
              {resultDetalhes.header.elapsed_time_in_milliseconds != null ? (
                <p>
                  <span className="font-semibold">Tempo:</span> {resultDetalhes.header.elapsed_time_in_milliseconds} ms
                </p>
              ) : null}
              {resultDetalhes.header.billable != null ? (
                <p>
                  <span className="font-semibold">Cobrável:</span> {resultDetalhes.header.billable ? 'sim' : 'não'}
                  {resultDetalhes.header.price != null ? ` (${resultDetalhes.header.price})` : ''}
                </p>
              ) : null}
            </div>
          ) : null}

          {resultDetalhes.code === 200 && primeiroDetalhe ? (
            <div className="space-y-4 border-t border-ca-border pt-5">
              <h3 className="text-lg font-semibold text-ink">Documento</h3>
              <div className="flex flex-wrap gap-3">
                {primeiroDetalhe.danfse_url ? (
                  <a
                    href={primeiroDetalhe.danfse_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-ca-border bg-white px-4 py-2 text-base font-medium text-ca-primary shadow-sm hover:bg-slate-50"
                  >
                    DANFS-e
                    <ExternalLink className="h-4 w-4" aria-hidden />
                  </a>
                ) : null}
                {primeiroDetalhe.xml_url ? (
                  <a
                    href={primeiroDetalhe.xml_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-ca-border bg-white px-4 py-2 text-base font-medium text-ca-primary shadow-sm hover:bg-slate-50"
                  >
                    XML
                    <ExternalLink className="h-4 w-4" aria-hidden />
                  </a>
                ) : null}
                {primeiroDetalhe.site_receipt ? (
                  <a
                    href={primeiroDetalhe.site_receipt}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-ca-border bg-white px-4 py-2 text-base font-medium text-slate-700 shadow-sm hover:bg-slate-50"
                  >
                    Recibo (site)
                    <ExternalLink className="h-4 w-4" aria-hidden />
                  </a>
                ) : null}
              </div>

              {detalhesNota && Object.keys(detalhesNota).length > 0 ? (
                <dl className="grid max-h-[480px] gap-x-4 gap-y-2 overflow-y-auto rounded-md border border-ca-border bg-surface-muted p-4 text-sm sm:grid-cols-2">
                  {Object.entries(detalhesNota).map(([k, v]) => (
                    <div key={k} className="min-w-0 sm:col-span-1">
                      <dt className="font-semibold text-slate-600">{k}</dt>
                      <dd className="mt-0.5 break-words text-slate-900">{v === null || v === undefined ? '—' : String(v)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-base text-ink-muted">Nenhum bloco detalhes_nota retornado.</p>
              )}
            </div>
          ) : null}

          {resultDetalhes.code >= 600 && resultDetalhes.code <= 799 ? (
            <p className="text-base text-amber-900">
              Código na faixa 600–799: consulta processada sem sucesso de negócio. Verifique credenciais, chave e mensagens
              acima.
            </p>
          ) : null}

          <details className="rounded-md border border-ca-border bg-slate-50 p-3">
            <summary className="cursor-pointer text-base font-medium text-slate-800">JSON bruto (detalhes)</summary>
            <pre className="mt-3 max-h-64 overflow-auto text-xs leading-relaxed text-slate-800">
              {JSON.stringify(resultDetalhes, null, 2)}
            </pre>
          </details>
        </div>
      ) : null}
    </div>
  )
}
