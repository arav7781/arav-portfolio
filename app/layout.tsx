import type React from "react"
import type { Metadata } from "next"
import { Bricolage_Grotesque, Geist_Mono, Instrument_Sans } from "next/font/google"
import "./globals.css"
import "./site.css"
import { ThemeProvider } from "@/components/theme-provider"
import ChatAssistant from "@/components/chat-assistant"
import { AppProvider } from "@/components/providers"

// One type system, in sentence case: Bricolage Grotesque for display, Instrument Sans for reading, Geist Mono
// for code and figures. The variable names are the ones the older components already read, so they take
// the new type too.
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-display", display: "swap" })
const body = Instrument_Sans({ subsets: ["latin"], variable: "--font-body", display: "swap" })
const gauge = Geist_Mono({ subsets: ["latin"], variable: "--font-gauge", display: "swap" })

export const metadata: Metadata = {
  title: "Arav Saxena · Backend and AI engineer",
  description:
    "Arav Saxena builds Java microservices, Kafka pipelines and governed AI agents. Former SDE intern at Bajaj Finserv Health, final-year B.Tech CSE (AI/ML) at SIT Pune, first author in Elsevier's MethodsX.",
  icons: { icon: "/github-avatar.jpg", apple: "/github-avatar.jpg" },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${display.variable} ${body.variable} ${gauge.variable}`}>
        {/* Light is the default. The toggle in the menu switches to dark, and the choice is remembered. */}
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <AppProvider>
            {children}
            <ChatAssistant />
          </AppProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
