type Props = {
  eyebrow: string
  title: string
  description: string
  bullets: readonly string[]
}

export function PlaceholderPage({ eyebrow, title, description, bullets }: Props) {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="rounded-md border border-ca-border bg-white p-6 shadow-sm sm:p-8">
        <p className="text-base font-semibold text-ca-primary">{eyebrow}</p>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">{title}</h2>
        <p className="mt-3 text-pretty text-base leading-relaxed text-ink-muted">{description}</p>
        <ul className="mt-5 space-y-2.5 text-base text-ink">
          {bullets.map((b) => (
            <li key={b} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ca-primary" aria-hidden />
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
