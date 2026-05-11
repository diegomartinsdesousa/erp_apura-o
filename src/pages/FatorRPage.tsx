import { PlaceholderPage } from './PlaceholderPage'

export function FatorRPage() {
  return (
    <PlaceholderPage
      eyebrow="Apuração"
      title="Fator R e folha"
      description="Lançamento da folha do mês anterior, registro de CPP e cálculo parametrizado conforme tabelas de vigência da LC 123."
      bullets={[
        'Entrada guiada por competência com auditoria de alterações',
        'Motor de domínio isolado (testes unitários por vigência legal)',
        'Relatório comparativo: estimativa interna × PGDAS oficial',
      ]}
    />
  )
}
