import { PlaceholderPage } from './PlaceholderPage'

export function SerproDasPage() {
  return (
    <PlaceholderPage
      eyebrow="Integração"
      title="Serpro · transmissão do DAS"
      description="Adaptador para o ecossistema Serpro (Integra Contador): OAuth, idempotência, status de lote e armazenamento de guias/recibos."
      bullets={[
        'Segredos em cofre (vault) — sem chave em repositório',
        'Classificação de erros: rede, auth, negócio e duplicidade',
        'Homologação obrigatória antes do ambiente produtivo',
      ]}
    />
  )
}
