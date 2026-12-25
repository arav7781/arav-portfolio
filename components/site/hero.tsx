import { Github, Linkedin, Mail } from "lucide-react"
import SnowScene from "@/components/hero/snow-scene"
import SnowCap from "@/components/snow/snow-cap"
import { hero, links, season } from "@/content/site"

/** The sky over the hero, and the ground under it. It is outside <main>, behind the snow that falls over the whole page. */
export function HeroSky() {
  return <div className="hg-sky" aria-hidden />
}

/** My name in the snow, a few words, a tractor, and my Bullet with me beside it. The stylesheet lays it out (app/hero.css). */
export default function Hero() {
  return (
    <section id="home" className="hg">
      <h1 className="hg-h1" aria-label={`${hero.hi} ${hero.first} ${hero.last}`}>
        <span className="hg-hi">{hero.hi} </span>
        <span className="hg-name">
          <span className="hg-first">{hero.first}</span> <span className="hg-last">{hero.last}</span>
        </span>
      </h1>
      <div className="hg-low">
        <div className="hg-words">
          <p className="hg-role">{hero.eyebrow}</p>
          <p className="hg-line">{hero.line}</p>
          <div className="hg-acts">
            <div className="hg-row">
              <a className="hg-key is-main" href="#work">
                See my work
                <SnowCap deep={9} seed={51} />
              </a>
              <a className="hg-key" href={links.resume} target="_blank" rel="noreferrer">
                Download résumé
                <SnowCap deep={9} seed={52} />
              </a>
            </div>
            <div className="hg-row">
              <a className="hg-key is-icon" href={links.github} target="_blank" rel="noreferrer" aria-label="GitHub">
                <Github size={20} />
                <SnowCap deep={8} seed={53} />
              </a>
              <a className="hg-key is-icon" href={links.linkedin} target="_blank" rel="noreferrer" aria-label="LinkedIn">
                <Linkedin size={20} />
                <SnowCap deep={8} seed={54} />
              </a>
              <a className="hg-key is-icon" href={links.email} aria-label="Email">
                <Mail size={20} />
                <SnowCap deep={8} seed={55} />
              </a>
            </div>
          </div>
          {season === "christmas" ? <p className="hg-aside">{hero.aside}</p> : null}
        </div>
        <SnowScene labels={hero.kick} />
      </div>
    </section>
  )
}
