import { PlaceholderPage } from './PlaceholderPage'

export function PgdasPage() {
  return (
    <PlaceholderPage
      eyebrow="Declarações"
      title="Importação PGDAS"
      description="Upload do arquivo PGDAS-D para extrair receita bruta, anexos e alimentar o motor de apuração e Fator R."
      bullets={[
        'Parse validado contra o layout oficial da competência',
        'Atualização de snapshots de receita e histórico importado',
        'Conciliação automática com totais agregados da NFS-e',
      ]}
    />
  )
}
