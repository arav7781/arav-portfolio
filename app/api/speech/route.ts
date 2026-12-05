import { type NextRequest, NextResponse } from "next/server"
import Groq from "groq-sdk"

// Created on first use, so a missing GROQ_API_KEY fails a request instead of the build (as in /api/chat)
let groq: Groq | null = null
const client = () => (groq ??= new Groq({ apiKey: process.env.GROQ_API_KEY }))

export async function POST(request: NextRequest) {
  try {
    const { text } = await request.json()

    if (!text) {
      return NextResponse.json({ error: "No text provided" }, { status: 400 })
    }

    // Call Groq API for text-to-speech using PlayAI TTS
    const response = await client().audio.speech.create({
      model: "playai-tts", // Groq's PlayAI TTS model
      voice: "Basil-PlayAI", // You can customize this to be "Arav's voice"
      input: text,
      response_format: "wav",

    })

    // Get the audio data as an ArrayBuffer
    const audioData = await response.arrayBuffer()

    // Return the audio data
    return new NextResponse(audioData, {
      headers: {
        "Content-Type": "audio/wav",
      },
    })
  } catch (error) {
    console.error("Error generating speech:", error)
    return NextResponse.json({ error: "Failed to generate speech" }, { status: 500 })
  }
}
