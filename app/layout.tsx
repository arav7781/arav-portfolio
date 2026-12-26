import type React from "react"
import type { Metadata } from "next"
import { Bricolage_Grotesque, Geist_Mono, Instrument_Sans } from "next/font/google"
import "./globals.css"
import "./site.css"
import "./crew.css"
import "./hero.css"
import "./christmas.css"
import { ThemeProvider } from "@/components/theme-provider"
import CrewLayer from "@/components/site/crew/crew-layer"
import { IssuerLogos } from "@/components/site/issuer-logos"
import Snow from "@/components/snow/snow"
import { AppProvider } from "@/components/providers"
import { season } from "@/content/site"

// One type system, in sentence case: Bricolage Grotesque for display, Instrument Sans for reading, Geist Mono
// for code and figures. The variable names are the ones the older components already read, so they take
// the new type too.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" })
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" })
const gauge = Geist_Mono({ subsets: ["latin"], variable: "--font-gauge", display: "swap" })

export const metadata: Metadata = {
  title: "Arav Saxena · Backend and AI engineer",
  description:
    "Arav Saxena is a backend and AI engineer in Pune, India. He builds Java microservices, Kafka pipelines and governed AI agents.",
  icons: { icon: "/github-avatar.jpg", apple: "/github-avatar.jpg" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" data-season={season ?? undefined} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body className={`${display.variable} ${body.variable} ${gauge.variable}`}>
        {/* Light is the default. The toggle in the menu switches to dark, and the choice is remembered. */}
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <AppProvider>
            <Snow />
            {children}
            <IssuerLogos />
            <CrewLayer />
          </AppProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
