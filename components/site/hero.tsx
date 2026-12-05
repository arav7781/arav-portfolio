import { ArrowRight, Github, Linkedin, Mail } from "lucide-react"
import { hero, links } from "@/content/site"
import HeroStacks from "./hero-stacks"

export default function Hero() {
  return (
    <section id="home" className="p-hero">
      <div className="p-hero-in">
        <div className="p-hero-copy">
          <p className="p-eyebrow">{hero.eyebrow}</p>
          <h1 className="p-hero-title">
            {hero.title.map((part, i) =>
              "accent" in part && part.accent ? (
                <span key={i} className="p-accent">
                  {part.text}
                </span>
              ) : (
                <span key={i}>{part.text}</span>
              ),
            )}
          </h1>
          <p className="p-hero-lede">{hero.lede}</p>
          <div className="p-hero-ctas">
            <a className="p-btn p-btn-primary" href="#work">
              See my work <ArrowRight size={16} aria-hidden />
            </a>
            <a className="p-btn" href={links.resume} target="_blank" rel="noreferrer">
              Download résumé
            </a>
            <span className="p-hero-socials">
              <a className="p-icon-btn" href={links.github} target="_blank" rel="noreferrer" aria-label="GitHub">
                <Github size={18} />
              </a>
              <a className="p-icon-btn" href={links.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                <Linkedin size={18} />
              </a>
              <a className="p-icon-btn" href={links.email} aria-label="Email">
                <Mail size={18} />
              </a>
            </span>
          </div>
        </div>
        <div className="p-hero-stage">
          <HeroStacks />
        </div>

        {/* the ground my avatar walks in on, and its place on it (components/site/avatar-stage.tsx) */}
        <div className="p-hero-ground" aria-hidden>
          <div className="p-hero-slot" data-avatar="hero" />
        </div>
      </div>
    </section>
  )
}
