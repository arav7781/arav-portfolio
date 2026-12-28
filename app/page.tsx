import Nav from "@/components/site/nav"
import Hero, { HeroSky } from "@/components/site/hero"
import Work from "@/components/site/work"
import AvatarStage from "@/components/site/avatar-stage"
import { Certifications, Contact, Experience, Foot, More, Research, Skills } from "@/components/site/sections"

export default function Home() {
  return (
    <div className="p-site p-home">
      <HeroSky />
      <Nav />
      {/* a little 3D me, who walks down the page beside the reader */}
      <AvatarStage />
      <main>
        <Hero />
        <Work />
        <More />
        <Experience />
        <Research />
        <Certifications />
        <Skills />
        <Contact />
      </main>
      <Foot />
    </div>
  )
}
