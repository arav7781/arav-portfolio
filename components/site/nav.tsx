"use client"

import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { useEffect, useState } from "react"
import { BookOpenText, BriefcaseBusiness, Boxes, FileText, Menu, Moon, Network, Sun, Wrench, X, type LucideIcon } from "lucide-react"
import SnowCap from "@/components/snow/snow-cap"
import SnowToggle from "@/components/snow/snow-toggle"
import { links, nav } from "@/content/site"
import AskButton from "./crew/ask-button"

/** The icon on each item of the menu. */
const ICONS: Record<string, LucideIcon> = { work: Boxes, experience: BriefcaseBusiness, research: BookOpenText, skills: Wrench, graph: Network }

/** Light or dark. It renders nothing until mounted, because the server cannot know which theme was chosen. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const dark = mounted && resolvedTheme === "dark"
  return (
    <button
      type="button"
      className="p-icon-btn"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Light mode" : "Dark mode"}
    >
      {mounted ? dark ? <Sun size={18} /> : <Moon size={18} /> : <span style={{ width: 18, height: 18 }} />}
    </button>
  )
}

export default function Nav() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // the menu closes when a link in it is followed
  useEffect(() => setOpen(false), [pathname])

  return (
    <header className={`p-nav ${scrolled ? "is-scrolled" : ""}`}>
      <div className="p-nav-in">
        <Link href="/" className="p-brand" aria-label="Arav Saxena, home">
          <Image className="p-mark" src="/github-avatar.jpg" alt="" width={34} height={34} priority />
          <span className="p-brand-name">Arav Saxena</span>
        </Link>

        <nav className="p-nav-links" aria-label="Main">
          {nav.map((item) => {
            const Icon = ICONS[item.icon]
            return (
              <Link key={item.href} href={item.href} className={pathname === item.href ? "is-here" : undefined}>
                {Icon ? <Icon size={16} strokeWidth={1.9} aria-hidden /> : null}
                {item.label}
              </Link>
            )
          })}
        </nav>

        <div className="p-nav-end">
          <AskButton />
          <SnowToggle />
          <ThemeToggle />
          <a className="p-btn p-btn-primary p-btn-sm p-nav-cta" href={links.resume} target="_blank" rel="noreferrer">
            Résumé
          </a>
          <button type="button" className="p-icon-btn p-nav-menu" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close the menu" : "Open the menu"}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
        <SnowCap deep={10} seed={2} />
      </div>

      {open ? (
        <nav className="p-nav-sheet" aria-label="Main">
          {nav.map((item) => {
            const Icon = ICONS[item.icon]
            return (
              <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
                {Icon ? <Icon size={18} strokeWidth={1.9} aria-hidden /> : null}
                {item.label}
              </Link>
            )
          })}
          <a href={links.resume} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
            <FileText size={18} strokeWidth={1.9} aria-hidden />
            Résumé
          </a>
        </nav>
      ) : null}
    </header>
  )
}
