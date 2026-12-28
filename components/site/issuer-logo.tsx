import type { IssuerId } from "@/content/site"

/** The marks fill their boxes differently: how large each is drawn, so that they look the same size side by side. */
const SIZE: Record<IssuerId, number> = { openai: 1, anthropic: 1.02, oracle: 1.14, microsoft: 0.86, stanford: 1.12, udemy: 1.02, nutanix: 1.04, activeloop: 1.08 }

/** One logo, about `size` pixels across. (They are drawn in issuer-logos.tsx.) */
export function IssuerLogo({ id, size }: { id: IssuerId; size: number }) {
  const s = Math.round(size * SIZE[id])
  return (
    <svg className="issuer-logo" width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden>
      <use href={`#issuer-${id}`} width={s} height={s} />
    </svg>
  )
}
