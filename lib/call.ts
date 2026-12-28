// What SAITAMA says word for word the same in every call (components/site/crew/use-talk.ts). The live voice speaks these
// once, and from then on they are kept (app/api/speech/route.ts): they cost nothing of what all visitors have to share.

export const CALL_LINES = {
  hello: "Hi, I'm SAITAMA, Arav's AI agent. What would you like to know about his work?",
  // while its crew looks things up
  crew: "Let me ask my crew.",
  moment: "Sure, one moment.",
  look: "Okay, let me look that up.",
  check: "Good question. Let me check.",
  records: "Hm, let me see what we have on that.",
  // when there is nothing to look up
  lost: "Sorry, I didn't catch that. Could you say it again?",
  thanks: "You're welcome. What else would you like to know?",
  nothing: "I haven't told you anything yet. Ask me something first.",
  nowhere: "There is nothing to see on the page for that one.",
  failed: "I couldn't reach my crew just now. Please ask me again in a moment.",
  there: "Are you still there?",
  bye: "Thanks for talking to me. Goodbye!",
} as const
export type CallLine = keyof typeof CALL_LINES
export const isCallLine = (id: unknown): id is CallLine => typeof id === "string" && Object.hasOwn(CALL_LINES, id)
/** What it says while it waits for its crew, in turns. */
export const FILLERS: CallLine[] = ["crew", "moment", "look", "check", "records"]

/** Something to say, for whoever does not know what. */
export const TOPICS_SPOKEN = ["How has he used Kafka?", "What did he build at Bajaj?", "Which certificates does he have?", "Show me round the page."]
