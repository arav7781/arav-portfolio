import Link from "next/link"
import { ArrowUpRight, Award, BookOpen, FileText, Github, Linkedin, Mail, Network, ScrollText } from "lucide-react"
import SnowCap from "@/components/snow/snow-cap"
import { contact, experience, links, more, research, skills } from "@/content/site"

function Head({ title, lede }: { title: string; lede?: string }) {
  return (
    <header className="p-head">
      <h2 className="p-h2">{title}</h2>
      {lede ? <p className="p-lede">{lede}</p> : null}
    </header>
  )
}

export function More() {
  return (
    <section id="more" className="p-section p-section-tight">
      <div className="p-wrap">
        <Head title={more.title} />
        <ul className="p-rows">
          {more.items.map((m) => (
            <li key={m.name} className="p-row" data-line={m.line}>
              <h3 className="p-card-title">
                <span className="p-dot" aria-hidden />
                {m.name}
              </h3>
              <p className="p-body-sm">{m.text}</p>
              <div className="p-card-links">
                {m.links.map((l) => (
                  <a key={l.href} href={l.href} target="_blank" rel="noreferrer">
                    {l.label} <ArrowUpRight size={13} aria-hidden />
                  </a>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Experience() {
  return (
    <section id="experience" className="p-section">
      <div className="p-wrap">
        <Head title={experience.title} />
        <ol className="p-timeline">
          {experience.items.map((e, i) => (
            <li key={e.org} className="p-job" data-line={e.line}>
              <div className="p-job-when">
                <span className="p-job-period">{e.period}</span>
              </div>
              <div className="p-job-rail" aria-hidden>
                <span />
              </div>
              <div className="p-card p-job-card">
                <h3 className="p-card-title">
                  {e.role} · <span className="p-line-text">{e.org}</span>
                </h3>
                {e.lead ? <p className="p-body-sm p-job-lead">{e.lead}</p> : null}
                {e.parts.length ? (
                  <div className={e.parts.length > 1 ? "p-job-parts is-two" : "p-job-parts"}>
                    {e.parts.map((part) => (
                      <div key={part.name || e.org} className="p-job-part">
                        {part.name ? <p className="p-kicker">{part.name}</p> : null}
                        <p className="p-body-sm">{part.text}</p>
                        <ul className="p-tags p-tags-sm" aria-label="Built with">
                          {part.stack.map((t) => (
                            <li key={t}>{t}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ) : null}
                <SnowCap seed={21 + i} />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export function Research() {
  return (
    <section id="research" className="p-section">
      <div className="p-wrap">
        <Head title={research.title} />
        <div className="p-research">
          <a className="p-card p-paper" data-line="research" href={research.paper.href} target="_blank" rel="noreferrer">
            <span className="p-paper-icon" aria-hidden>
              <BookOpen size={20} />
            </span>
            <p className="p-kicker">{research.paper.venue}</p>
            <h3 className="p-paper-title">{research.paper.title}</h3>
            <span className="p-paper-go">
              Read the paper <ArrowUpRight size={14} aria-hidden />
            </span>
            <SnowCap seed={31} />
          </a>

          <div className="p-card p-patents" data-line="agents">
            <p className="p-kicker">
              <ScrollText size={14} aria-hidden /> Published patents · Indian Patent Office
            </p>
            <ol>
              {research.patents.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ol>
            <SnowCap seed={32} />
          </div>

          <div className="p-awards">
            {research.awards.map((a, i) => (
              <div key={a.title} className="p-card p-award" data-line="data">
                <Award size={18} aria-hidden className="p-line-text" />
                <div>
                  <h3 className="p-card-title">{a.title}</h3>
                  <p className="p-body-sm">{a.text}</p>
                </div>
                <SnowCap deep={11} seed={33 + i} />
              </div>
            ))}
          </div>

          <div className="p-card p-certs">
            <p className="p-kicker">
              <FileText size={14} aria-hidden /> Certifications
            </p>
            <ul>
              {research.certs.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <SnowCap deep={11} seed={37} />
          </div>
        </div>
      </div>
    </section>
  )
}

export function Skills() {
  return (
    <section id="skills" className="p-section">
      <div className="p-wrap">
        <Head title={skills.title} />
        <ul className="p-rows">
          {skills.groups.map((g) => (
            <li key={g.name} className="p-row p-row-2" data-line={g.line}>
              <h3 className="p-card-title">
                <span className="p-dot" aria-hidden />
                {g.name}
              </h3>
              <ul className="p-tags">
                {g.items.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Contact() {
  return (
    <section id="contact" className="p-contact">
      <div className="p-wrap">
        <div className="p-contact-card">
          <div className="p-contact-copy">
            <h2 className="p-h2">{contact.title}</h2>
            <p className="p-lede">{contact.text}</p>
            <div className="p-hero-ctas">
              <a className="p-btn p-btn-primary" href={links.email}>
                <Mail size={16} aria-hidden /> aravsaxena884@gmail.com
              </a>
              <a className="p-btn" href={links.resume} target="_blank" rel="noreferrer">
                Download résumé
              </a>
            </div>
            <ul className="p-contact-links">
              <li>
                <a href={links.github} target="_blank" rel="noreferrer">
                  <Github size={16} aria-hidden /> GitHub <ArrowUpRight size={13} aria-hidden />
                </a>
              </li>
              <li>
                <a href={links.linkedin} target="_blank" rel="noreferrer">
                  <Linkedin size={16} aria-hidden /> LinkedIn <ArrowUpRight size={13} aria-hidden />
                </a>
              </li>
              <li>
                <a href={links.leetcode} target="_blank" rel="noreferrer">
                  <FileText size={16} aria-hidden /> LeetCode <ArrowUpRight size={13} aria-hidden />
                </a>
              </li>
              <li>
                <Link href="/graph">
                  <Network size={16} aria-hidden /> {contact.graph}
                </Link>
              </li>
            </ul>
          </div>
          {/* my avatar walks in here at the end of the page and waves */}
          <div className="p-closing-slot" data-avatar="closing" aria-hidden />
          <SnowCap deep={22} seed={41} />
        </div>
      </div>
    </section>
  )
}

export function Foot() {
  return (
    <footer className="p-footer">
      <div className="p-wrap p-foot">
        <span>{contact.education}</span>
        <span>{contact.chat}</span>
      </div>
    </footer>
  )
}
