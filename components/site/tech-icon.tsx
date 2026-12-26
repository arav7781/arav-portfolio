import {
  ArrowLeftRight,
  BadgeCheck,
  BookOpenText,
  ChartNoAxesCombined,
  CodeXml,
  Database,
  FileSpreadsheet,
  FileText,
  Layers,
  Link2,
  MapPin,
  MessageCircleQuestion,
  MessageSquareText,
  PenLine,
  Scissors,
  ScrollText,
  Search,
  ShieldCheck,
  Sparkles,
  Undo2,
  Wrench,
  type LucideIcon,
} from "lucide-react"
import { LOGOS } from "./tech-logos"

/** A plain line glyph, for a part that is not a product with a mark of its own. */
const GLYPHS: Record<string, LucideIcon> = {
  arrows: ArrowLeftRight,
  book: BookOpenText,
  chart: ChartNoAxesCombined,
  check: BadgeCheck,
  code: CodeXml,
  database: Database,
  file: FileText,
  layers: Layers,
  link: Link2,
  message: MessageSquareText,
  pen: PenLine,
  pin: MapPin,
  question: MessageCircleQuestion,
  scissors: Scissors,
  scroll: ScrollText,
  search: Search,
  sheet: FileSpreadsheet,
  shield: ShieldCheck,
  sparkles: Sparkles,
  undo: Undo2,
  wrench: Wrench,
}

/**
 * The icon of a part, drawn in SVG at (x, y) and `size` across, in whatever space it is put in: a tech's
 * own logo where it has one, else a line glyph. Nothing is drawn for a name it does not know.
 */
export function TechIcon({ name, x, y, size, className }: { name?: string; x: number; y: number; size: number; className?: string }) {
  if (!name) return null
  const logo = (LOGOS as Record<string, { title: string; path: string }>)[name]
  if (logo) {
    return (
      <g className={`tech-icon is-logo ${className ?? ""}`} transform={`translate(${x} ${y}) scale(${size / 24})`}>
        <title>{logo.title}</title>
        <path d={logo.path} />
      </g>
    )
  }
  const Glyph = GLYPHS[name]
  if (!Glyph) return null
  return <Glyph className={`tech-icon is-glyph ${className ?? ""}`} x={x} y={y} width={size} height={size} strokeWidth={1.8} aria-hidden />
}

export const hasIcon = (name?: string) => !!name && (name in LOGOS || name in GLYPHS)
