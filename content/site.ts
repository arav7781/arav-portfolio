// The words on the home page, in one place. Facts come from content/corpus.ts (the source of truth the chat
// and the graph also read) and from the projects' own READMEs; nothing here is a number either of those
// does not state. Every link points at something that exists.

export type LineKey = "streams" | "agents" | "data" | "research"

/** What the site is dressed for: "christmas" brings the snow and my avatar's winter clothes; null puts them all away. */
export const season: "christmas" | null = "christmas"

export const links = {
  github: "https://github.com/arav7781",
  linkedin: "https://linkedin.com/in/arav-saxena-a081a428a",
  leetcode: "https://leetcode.com/u/arav_7782",
  email: "mailto:aravsaxena884@gmail.com",
  resume: "/resume.pdf",
}

// each item carries its icon, as each part of an architecture carries its logo (components/site/nav.tsx)
export const nav = [
  { label: "Work", href: "/#work", icon: "work" },
  { label: "Experience", href: "/#experience", icon: "experience" },
  { label: "Research", href: "/#research", icon: "research" },
  { label: "Skills", href: "/#skills", icon: "skills" },
  { label: "Knowledge graph", href: "/graph", icon: "graph" },
]

export const hero = {
  hi: "Hi, I'm",
  first: "Arav",
  last: "Saxena",
  eyebrow: "Backend and AI engineer · Pune, India",
  line: "I build Java microservices, Kafka pipelines and governed AI agents.",
  // only when it snows
  aside: "It never snows in Pune, so I wrote some.",
  // the button that the Bullet is
  kick: "Start the Bullet",
}

// After the hero: one line, and the figures that back it.
export const sprint = {
  title: ["Built, published", "and patented."],
  items: [
    { value: 2, label: "published Indian patents", tone: "forest" },
    { value: 1, label: "first-author paper, Elsevier MethodsX", tone: "terracotta" },
    { value: 340, unit: "+", label: "LeetCode problems solved", tone: "ocean" },
    { value: 2, label: "hackathon podiums", tone: "gold" },
  ],
}

// ---------- the architecture diagrams ----------
// A diagram is laid out on a grid lying on the ground: a column runs down to the right, a row down to the
// left. A node is a box on a cell; an edge is a wire on the ground from one box to another, along the
// column first unless `yx` says to go along the row first, through `via` when it has to go round.
export type NodeKind = "core" | "plain" | "store" | "source" | "bus"
export type DiagramNode = {
  id: string
  label: string
  /** the tech's logo, or a plain glyph where there is no brand to show (components/site/tech-icon.tsx) */
  icon?: string
  sub?: string
  at: [number, number]
  kind?: NodeKind
  /** a bus can run across several cells: [columns, rows] */
  span?: [number, number]
  note: string
}
export type DiagramEdge = { from: string; to: string; yx?: boolean; via?: [number, number][]; loop?: boolean }
export type Diagram = { title: string; nodes: DiagramNode[]; edges: DiagramEdge[] }

export type Project = {
  id: string
  line: LineKey
  name: string
  kind: string
  period: string
  tagline: string
  summary: string
  stats: { value: string; label: string }[]
  stack: string[]
  links: { label: string; href: string }[]
  diagram: Diagram
}

export const work = {
  title: "Selected work, drawn the way it runs",
  lede: "Each one is drawn from its code: what comes in, what happens to it, and what comes out. Point at a part to see what it does.",
}

export const projects: Project[] = [
  {
    id: "freight",
    line: "streams",
    name: "Global Freight",
    kind: "Event-driven microservices, outbox pattern",
    period: "2024 – 2025",
    tagline: "Booking, billing and tracking on Kafka, consistent through failures.",
    summary:
      "Spring Boot microservices for booking, billing and tracking that process 50,000+ shipment events through Kafka under Avro contracts. A transactional outbox saves each change and the event it causes in one local transaction, so an event is never lost or published without its change. CQRS, event sourcing and saga compensations keep the services consistent when a step fails part-way.",
    stats: [
      { value: "50k+", label: "shipment events through Kafka" },
      { value: "40%", label: "lower API latency, with caching" },
    ],
    stack: ["Java", "Spring Boot", "Kafka", "Kafka Streams", "Avro", "MongoDB", "React", "JWT", "JUnit", "Docker"],
    links: [],
    diagram: {
      title:
        "Global Freight, the transactional outbox pattern: the booking service saves each change and its event to an outbox in one transaction, a relay publishes the outbox to Kafka, and billing, tracking, the saga and the read models consume it.",
      nodes: [
        { id: "web", label: "React app", icon: "react", sub: "shippers, carriers", at: [0, 0], kind: "source", note: "Shippers book loads and everyone tracks the shipment." },
        { id: "gw", label: "Gateway", icon: "jsonwebtokens", sub: "JWT", at: [1, 0], kind: "plain", note: "One way in. Every REST endpoint is JWT-secured." },
        { id: "booking", label: "Booking", icon: "springboot", sub: "Spring Boot", at: [2, 0], kind: "core", note: "Takes a booking and saves it together with the event it causes, in one local transaction." },
        { id: "outbox", label: "Outbox", icon: "database", sub: "same transaction", at: [2, 1], kind: "store", note: "The event is a row in the same database as the booking, so both are saved or neither is: no event without its change, no change without its event." },
        { id: "relay", label: "Relay", icon: "arrows", sub: "outbox to Kafka", at: [2, 2], kind: "core", note: "Reads new outbox rows and publishes them to Kafka, at least once; consumers drop a repeat by its event id." },
        { id: "kafka", label: "Kafka", icon: "apachekafka", sub: "Avro contracts", at: [3, 0], span: [1, 4], kind: "bus", note: "50k+ shipment events, every one checked against an Avro contract." },
        { id: "billing", label: "Billing", icon: "springboot", sub: "Spring Boot", at: [4, 0], kind: "core", note: "Bills a booking when its events arrive. A failed charge starts a compensation." },
        { id: "tracking", label: "Tracking", icon: "pin", sub: "Kafka Streams", at: [4, 1], kind: "core", note: "Kafka Streams turns position events into each shipment's live status." },
        { id: "saga", label: "Saga", icon: "undo", sub: "compensations", at: [4, 2], kind: "core", note: "Carries a booking across services, and undoes the steps already done when one fails part-way." },
        { id: "reads", label: "Read models", icon: "mongodb", sub: "CQRS, cached", at: [4, 3], kind: "store", note: "The CQRS read side: views built from the events answer every query, and caching cut API latency by 40%." },
      ],
      edges: [
        { from: "web", to: "gw" },
        { from: "gw", to: "booking" },
        { from: "booking", to: "outbox" },
        { from: "outbox", to: "relay" },
        { from: "relay", to: "kafka" },
        { from: "kafka", to: "billing" },
        { from: "kafka", to: "tracking" },
        { from: "kafka", to: "saga" },
        { from: "kafka", to: "reads" },
      ],
    },
  },
  {
    id: "legalrag",
    line: "agents",
    name: "LegalRAG",
    kind: "Retrieval and agents",
    period: "2025",
    tagline: "Questions answered from Indian court judgments.",
    summary:
      "Judgments are downloaded, chunked and stored once in Qdrant with a dense and a sparse vector each. A question is expanded with legal terms, searched both ways and fused, so exact section numbers and case names are not lost to semantic search. An agentic variant grades what it found and rewrites the question when it is off.",
    stats: [
      { value: "0.7 / 0.3", label: "dense and sparse weights in the fusion" },
      { value: "Patent", label: "published on the legal reasoning system" },
    ],
    stack: ["Python", "FastAPI", "Qdrant", "sentence-transformers", "scikit-learn", "LangGraph", "Next.js"],
    links: [
      { label: "Code", href: "https://github.com/arav7781/legalRAG" },
      { label: "Live site", href: "https://legal-search-case-files.vercel.app/" },
    ],
    diagram: {
      title: "LegalRAG: judgments are indexed along the top lane, questions are answered along the bottom one, and Qdrant joins the two.",
      nodes: [
        { id: "docs", label: "Judgments", icon: "file", sub: "PDF and DOCX", at: [0, 0], kind: "source", note: "Links to judgment files. A file already indexed is skipped by its hash." },
        { id: "chunk", label: "Chunk", icon: "scissors", sub: "1,000 characters", at: [1, 0], kind: "plain", note: "pdfplumber and docx2txt pull the text, cleaned and cut with a 100-character overlap." },
        { id: "embed", label: "Embed", icon: "huggingface", sub: "MiniLM + TF-IDF", at: [2, 0], kind: "core", note: "A dense vector for meaning and a sparse one over a legal vocabulary." },
        { id: "qdrant", label: "Qdrant", icon: "qdrant", sub: "named vectors", at: [2, 1], kind: "store", note: "One collection, both vectors on every chunk." },
        { id: "question", label: "Question", icon: "question", sub: "up to 20 a call", at: [0, 2], kind: "source", note: "Questions arrive with the documents, behind a bearer token." },
        { id: "expand", label: "Expand", icon: "sparkles", sub: "legal terms", at: [1, 2], kind: "plain", note: "The question is widened with the legal terms it implies." },
        { id: "search", label: "Hybrid search", icon: "search", sub: "RRF fusion", at: [2, 2], kind: "core", note: "Dense and sparse results merged by reciprocal rank fusion, 0.7 to 0.3." },
        { id: "grade", label: "Grade", icon: "langgraph", sub: "LangGraph", at: [3, 2], kind: "core", note: "Are the passages relevant? If not, the question is rewritten and searched again." },
        { id: "answer", label: "Answer", icon: "message", sub: "LLM", at: [4, 2], kind: "plain", note: "Written only from the passages that were found." },
      ],
      edges: [
        { from: "docs", to: "chunk" },
        { from: "chunk", to: "embed" },
        { from: "embed", to: "qdrant" },
        { from: "question", to: "expand" },
        { from: "expand", to: "search" },
        { from: "qdrant", to: "search" },
        { from: "search", to: "grade" },
        { from: "grade", to: "answer" },
        { from: "grade", to: "expand", via: [[3, 2.62], [1, 2.62]], loop: true },
      ],
    },
  },
  {
    id: "dao",
    line: "agents",
    name: "DAO",
    kind: "Multi-agent due diligence",
    period: "2026",
    tagline: "A startup's pitch deck in, an investor report out.",
    summary:
      "Founders submit a profile and a pitch deck. An analyst agent researches the market with web search and registry checks; a grader rejects research with no sources and sends the query back to be rewritten. Out comes an eleven-section investor report with a scorecard, as a PDF. FinScope, beside it, routes finance questions to five sub-agents.",
    stats: [
      { value: "< 80 s", label: "from submission to a scored report" },
      { value: "11", label: "sections in the investor report" },
    ],
    stack: ["Python", "FastAPI", "LangGraph", "Qdrant", "Docling", "Matplotlib", "Socket.IO", "Next.js"],
    links: [{ label: "Code", href: "https://github.com/arav7781/AURA3" }],
    diagram: {
      title: "DAO: the analyst agent works in a loop with its tools and a grader until the research is good enough, then writes the report.",
      nodes: [
        { id: "qdrant", label: "Qdrant", icon: "qdrant", sub: "Docling chunks", at: [2, -1], kind: "store", note: "The pitch deck, parsed by Docling and embedded for the agents to read." },
        { id: "portal", label: "Founder portal", icon: "nextdotjs", sub: "Next.js", at: [0, 0], kind: "source", note: "Profile, company number and pitch deck go in here." },
        { id: "api", label: "FastAPI", icon: "fastapi", sub: "live log", at: [1, 0], kind: "plain", note: "Starts the evaluation and streams each stage back over Socket.IO." },
        { id: "analyst", label: "Analyst", icon: "langgraph", sub: "LangGraph", at: [2, 0], kind: "core", note: "Decides what it still needs to know and calls tools to find it." },
        { id: "tools", label: "Tools", icon: "wrench", sub: "web, registry", at: [3, 0], kind: "plain", note: "Live web search and company-registry checks." },
        { id: "grade", label: "Grade", icon: "check", sub: "relevance", at: [3, 1], kind: "core", note: "Research with no sourced market size is rejected, not guessed at." },
        { id: "rewrite", label: "Rewrite", icon: "pen", sub: "at most twice", at: [2, 1], kind: "core", note: "Sharpens the query and hands it back to the analyst." },
        { id: "report", label: "Report", icon: "file", sub: "PDF + scorecard", at: [4, 1], kind: "plain", note: "Eleven sections, data gaps declared, the score labelled as AI judgement." },
      ],
      edges: [
        { from: "portal", to: "api" },
        { from: "api", to: "analyst" },
        { from: "qdrant", to: "analyst" },
        { from: "analyst", to: "tools" },
        { from: "tools", to: "grade" },
        { from: "grade", to: "report" },
        { from: "grade", to: "rewrite", loop: true },
        { from: "rewrite", to: "analyst", loop: true },
      ],
    },
  },
  {
    id: "delaylens",
    line: "data",
    name: "DelayLens",
    kind: "Big data and an agent",
    period: "2026",
    tagline: "Why 54.8% of deliveries were late, and what fixes it.",
    summary:
      "The DataCo supply-chain data is cleaned in Python, landed on HDFS and turned into delivery KPIs by 33 MapReduce jobs on YARN. The results are reconciled across engines to an exact match, loaded into MongoDB, and answered over by a LangGraph agent with nine tools that streams into an eight-page Next.js dashboard.",
    stats: [
      { value: "18.9%", label: "late, down from 54.8%, with revised promises" },
      { value: "33", label: "MapReduce jobs on YARN" },
      { value: "8 / 8", label: "copilot evaluation questions right" },
    ],
    stack: ["Python", "Hadoop", "HDFS", "YARN", "Java", "MongoDB", "FastAPI", "LangGraph", "Next.js"],
    links: [{ label: "Code", href: "https://github.com/arav7781/delaylens" }],
    diagram: {
      title: "DelayLens: raw orders go through cleaning, HDFS and MapReduce into MongoDB, where an agent answers questions for the dashboard.",
      nodes: [
        { id: "csv", label: "DataCo CSV", icon: "sheet", sub: "180,519 lines", at: [0, 0], kind: "source", note: "180,519 order lines, consolidated into 65,752 orders." },
        { id: "clean", label: "Clean", icon: "python", sub: "Python", at: [1, 0], kind: "plain", note: "Profiled and cleaned into HDFS-ready files." },
        { id: "hdfs", label: "HDFS", icon: "apachehadoop", sub: "raw zone", at: [2, 0], kind: "store", note: "The raw zone on a pseudo-distributed Hadoop 3.5 cluster." },
        { id: "mr", label: "MapReduce", icon: "layers", sub: "33 jobs on YARN", at: [3, 0], kind: "core", note: "Streaming and native Java jobs, with combiners, benchmarked from 0.25x to 16x data." },
        { id: "mongo", label: "MongoDB", icon: "mongodb", sub: "KPIs", at: [3, 1], kind: "store", note: "Order-level delivery KPIs, indexed for the queries the dashboard asks." },
        { id: "agent", label: "Copilot", icon: "langgraph", sub: "LangGraph, 9 tools", at: [2, 1], kind: "core", note: "Plans, calls tools, analyses. One tool runs a live Hadoop job." },
        { id: "dash", label: "Dashboard", icon: "nextdotjs", sub: "Next.js, SSE", at: [1, 1], kind: "plain", note: "Eight pages and a copilot drawer, answers streamed as they are written." },
      ],
      edges: [
        { from: "csv", to: "clean" },
        { from: "clean", to: "hdfs" },
        { from: "hdfs", to: "mr" },
        { from: "mr", to: "mongo" },
        { from: "mongo", to: "agent" },
        { from: "agent", to: "dash" },
      ],
    },
  },
  {
    id: "agcv",
    line: "research",
    name: "AgCV",
    kind: "Published research",
    period: "2025",
    tagline: "Computer vision pipelines from plain English.",
    summary:
      "Say what you want done to an image, and an agent writes the vision pipeline, runs it and shows the result. A LangGraph orchestrator retrieves the right building blocks with keyword and semantic search, generates the Python, and executes it in a REPL. Published in Elsevier's MethodsX in 2025, as first author.",
    stats: [
      { value: "MethodsX", label: "Elsevier, Scopus-indexed" },
      { value: "First", label: "author of the paper" },
    ],
    stack: ["Python", "LangGraph", "LangChain", "OpenCV", "Hybrid RAG"],
    links: [
      { label: "Paper", href: "https://www.sciencedirect.com/science/article/pii/S2215016124003498" },
      { label: "Code", href: "https://github.com/arav7781/AgCV" },
    ],
    diagram: {
      title: "AgCV: an instruction becomes code with the help of retrieved vision blocks, and the code runs to produce a result.",
      nodes: [
        { id: "rag", label: "Hybrid RAG", icon: "book", sub: "keyword + semantic", at: [1, 0], kind: "store", note: "Finds the vision blocks and examples that fit the request." },
        { id: "blocks", label: "Vision blocks", icon: "opencv", sub: "detect, segment", at: [3, 0], kind: "plain", note: "Detection, classification and segmentation, put together per task." },
        { id: "ask", label: "Instruction", icon: "message", sub: "plain English", at: [0, 1], kind: "source", note: "For example: make it grayscale, then find the edges." },
        { id: "orch", label: "Orchestrator", icon: "langgraph", sub: "LangGraph", at: [1, 1], kind: "core", note: "Coordinates retrieval, generation and execution." },
        { id: "code", label: "Write code", icon: "code", sub: "LLM", at: [2, 1], kind: "core", note: "Turns the request and the blocks into executable Python." },
        { id: "repl", label: "Run", icon: "python", sub: "Python REPL", at: [3, 1], kind: "plain", note: "Executes the generated pipeline." },
        { id: "viz", label: "Result", icon: "chart", sub: "live visuals", at: [4, 1], kind: "plain", note: "The processed image, shown as soon as it is ready." },
      ],
      edges: [
        { from: "ask", to: "orch" },
        { from: "rag", to: "orch" },
        { from: "orch", to: "code" },
        { from: "code", to: "repl" },
        { from: "blocks", to: "repl" },
        { from: "repl", to: "viz" },
      ],
    },
  },
  {
    id: "topology",
    line: "streams",
    name: "Topology Cartographer",
    kind: "Agent skill",
    period: "2026",
    tagline: "What talks to what, with a citation on every arrow.",
    summary:
      "An agent skill that reads a repository's message bindings, service calls and datastores, writes each connection down as one line citing the file and line it came from, and draws only the diagram the question needs. No runtime and nothing to install: the skill is Markdown, and the agent's own search and read tools do the work.",
    stats: [
      { value: "0", label: "runtime dependencies" },
      { value: "4", label: "agent hosts it runs in" },
    ],
    stack: ["Kafka", "RabbitMQ", "SQS", "NATS", "REST", "gRPC", "GraphQL", "draw.io", "Mermaid"],
    links: [{ label: "Code", href: "https://github.com/arav7781/service-topology" }],
    diagram: {
      title: "Topology Cartographer: a coding agent reads a repository's messaging, calls and datastores into cited edges, then draws the view that answers the question.",
      nodes: [
        { id: "msg", label: "Messaging", icon: "apachekafka", sub: "Kafka, SQS, NATS", at: [2, 0], kind: "plain", note: "Producer and consumer bindings, with their keys and groups." },
        { id: "repo", label: "Repository", icon: "git", sub: "source code", at: [0, 1], kind: "source", note: "Read in place. Nothing is run, nothing is changed." },
        { id: "agent", label: "Your agent", icon: "claude", sub: "Claude Code, Copilot", at: [1, 1], kind: "core", note: "The coding agent you already use, following the skill." },
        { id: "calls", label: "Calls", icon: "arrows", sub: "REST, gRPC", at: [2, 1], kind: "plain", note: "Synchronous calls from one service to another." },
        { id: "stores", label: "Datastores", icon: "database", sub: "who owns what", at: [2, 2], kind: "plain", note: "Which service reads and writes which store." },
        { id: "edges", label: "Cited edges", icon: "link", sub: "file and line", at: [3, 1], kind: "core", note: "Every connection is one line with the file and line it came from." },
        { id: "view", label: "Diagram", icon: "diagramsdotnet", sub: "draw.io, Mermaid", at: [4, 1], kind: "plain", note: "One view: a neighbourhood, a topic's lineage, a blast radius or a path." },
      ],
      edges: [
        { from: "repo", to: "agent" },
        { from: "agent", to: "msg", yx: true },
        { from: "agent", to: "calls" },
        { from: "agent", to: "stores", yx: true },
        { from: "msg", to: "edges" },
        { from: "calls", to: "edges" },
        { from: "stores", to: "edges" },
        { from: "edges", to: "view" },
      ],
    },
  },
]

export const more = {
  title: "More on GitHub",
  items: [
    { name: "AgentLatch", line: "agents" as LineKey, text: "Zero-dependency Python middleware for resilient agents: structured tool-error recovery, latency flamegraphs and a sandboxed harness.", links: [{ label: "PyPI", href: "https://pypi.org/project/agentlatch/" }, { label: "Code", href: "https://github.com/arav7781/AgentLatch" }] },
    { name: "TreadOps", line: "research" as LineKey, text: "Tyre casing inspection with benchmarked vision models, a governed MLOps release loop and a guarded LangGraph copilot.", links: [{ label: "Code", href: "https://github.com/arav7781/TREADOPS" }] },
    { name: "GurukulX", line: "agents" as LineKey, text: "A teaching assistant for educators: lesson plans, slides, worksheets and a voice tutor on Groq-hosted Llama.", links: [{ label: "Live", href: "https://gurukul-x.vercel.app" }, { label: "Code", href: "https://github.com/arav7781/GurukulX" }] },
    { name: "Data analyst agent", line: "data" as LineKey, text: "Upload a CSV and ask questions: a LangGraph agent with tools for exploration, Plotly charts and scikit-learn models.", links: [{ label: "Code", href: "https://github.com/arav7781/DataAnalystAgent" }] },
    { name: "BharatShot", line: "research" as LineKey, text: "Cricket batting analysis with pose estimation for posture, swing speed and injury risk, in a 3D front end.", links: [{ label: "Code", href: "https://github.com/arav7781/BharatShot" }] },
    { name: "Basic MCP servers", line: "streams" as LineKey, text: "A minimal Model Context Protocol example: a stdio server, a streamable-HTTP server and a LangGraph client.", links: [{ label: "Code", href: "https://github.com/arav7781/BasicMCPServers" }] },
  ],
}

export const experience = {
  title: "Experience",
  items: [
    {
      org: "Bajaj Finserv Health",
      role: "SDE intern",
      period: "Jul 2026 – Nov 2026",
      line: "streams" as LineKey,
      lead: "Shipped microservices, Kafka pipelines, workflow orchestration and a governed agent that posts a bug's root cause in 5 to 8 seconds.",
      parts: [
        {
          name: "ObserveRx, bots and observability",
          text: "Built ObserveRx, a governed assistant live in the Communication Bots & Campaign Portal: a supervisor and 7 specialists with 27 read-only tools explain failed messages in a 4.9 s median (down from 45.7 s in the first version), with masked PII, about $0.003 a run and 200 tests. Revamped TracerX logging so one trace id follows a request across 8 communication services, with 7 alerts that post bot errors to Teams within 15 minutes. Shipped Salesforce-integrated WhatsApp bots in NestJS and TypeScript, live since 5 Nov.",
          stack: ["Multi-agent supervisor", "PII masking", "TracerX", "NestJS", "TypeScript", "Salesforce"],
        },
        {
          name: "AI Cortex",
          text: "A Graph RAG platform that turns code repositories, work items, wikis and documents into one journey-isolated knowledge graph, with cross-repository retrieval by graph traversal, powering decoupled AI agents.",
          stack: ["Python", "FastAPI", "Neo4j", "pgvector", "Temporal", "tree-sitter", "Next.js"],
        },
      ],
    },
    {
      org: "Symbiosis Centre for Applied AI",
      role: "Research intern",
      period: "Jul 2025 – Jul 2026",
      line: "agents" as LineKey,
      parts: [
        {
          name: "",
          text: "SQL anomaly-detection dashboards for daily transaction discrepancies, legal document retrieval pipelines, and faster inference with llama.cpp quantization. False positives down 18%, search time down 35%, latency down 20%.",
          stack: ["Python", "PySpark", "SQL", "LangChain", "llama.cpp", "Docker"],
        },
      ],
    },
    {
      org: "C-DAC",
      role: "AI intern",
      period: "2025",
      line: "data" as LineKey,
      parts: [
        {
          name: "BlueBoxAI",
          text: "An analytics assistant that turns business questions into SQL, with 89% accuracy on complex, join-heavy queries.",
          stack: ["Python", "SQL", "LLMs"],
        },
      ],
    },
    {
      org: "Symbiosis Institute of Technology, Pune",
      role: "Final-year B.Tech CSE (AI/ML)",
      period: "2023 – 2027",
      line: "research" as LineKey,
      parts: [],
    },
  ],
}

export const research = {
  title: "Research, patents and awards",
  paper: {
    venue: "MethodsX · Elsevier · 2025",
    title: "AgCV: an agentic framework for automating computer vision applications",
    href: "https://www.sciencedirect.com/science/article/pii/S2215016124003498",
  },
  patents: [
    "A system and method for multimodal agentic AI-based context-aware legal reasoning and judicial decision support",
    "A system and method for multimodal AI-driven data processing with automated query execution",
  ],
  awards: [
    { title: "3rd place, AG Patil Hackathon", text: "A data-driven healthcare analytics system. ₹10,000 prize." },
    { title: "3rd place, Hack Your Path 6.0", text: "A multilingual voice agent system. ₹12,000 prize." },
    { title: "340+ LeetCode problems", text: "Mostly in Java. HackerRank SQL (Advanced)." },
  ],
}

export type IssuerId = "openai" | "anthropic" | "microsoft" | "stanford" | "udemy" | "nutanix" | "activeloop"

export type Certification = {
  name: string
  /** whose logo it has */
  issuer: IssuerId
  by: string
  /** what it was given for */
  skills?: string[]
  issued: string
  expires?: string
  /** its credential ID, as its issuer gives it */
  id: string
  /** where its issuer shows it, when the ID says where that is */
  href?: string
}

/** Who issued them, in the order they are listed in. */
export const issuers: Record<IssuerId, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  microsoft: "Microsoft",
  stanford: "Stanford Online",
  udemy: "Udemy",
  nutanix: "Nutanix",
  activeloop: "Activeloop",
}

export const certifications: { title: string; groups: { name: string; line: LineKey; items: Certification[] }[] } = {
  title: "Certifications",
  groups: [
    {
      name: "AI agents and language models",
      line: "agents",
      items: [
        { name: "Design and Build Agentic Systems", issuer: "openai", by: "OpenAI", skills: ["Multi-agent handoff", "Agent as a tool"], issued: "Dec 2026", expires: "Jun 2027", id: "204802666" },
        { name: "Claude Code 101", issuer: "anthropic", by: "Anthropic, Claude Academy", skills: ["Claude Code"], issued: "Dec 2026", id: "076fb5a67fee53521278137c3b58be47" },
        { name: "Claude with Amazon Bedrock", issuer: "anthropic", by: "Anthropic, Claude Academy", skills: ["Amazon Bedrock", "API integration", "Multi-turn conversation"], issued: "Dec 2026", id: "687a0a9a7cd40c3b1d1dfbb047c05123" },
        { name: "Introduction to evals", issuer: "anthropic", by: "Anthropic, Claude Academy", issued: "Dec 2026", id: "15599fda27bf1b3e6c6a62c8f6598313" },
        { name: "Agents and Workflow", issuer: "openai", by: "OpenAI", issued: "Jul 2026", id: "g04vbzv6i1" },
        { name: "Model Context Protocol: Advanced Topics", issuer: "anthropic", by: "Anthropic", issued: "Jul 2026", id: "9pxsnyutambs", href: "https://verify.skilljar.com/c/9pxsnyutambs" },
        { name: "RAG for production with LangChain and LlamaIndex", issuer: "activeloop", by: "Activeloop", skills: ["RAG agents", "RAG evaluation metrics"], issued: "Dec 2025", id: "jxniwv0vid" },
        {
          name: "Career essentials in generative AI",
          issuer: "microsoft",
          by: "Microsoft and LinkedIn",
          skills: ["Microsoft Copilot"],
          issued: "Dec 2025",
          id: "f8eff55c656b86cc49c663f4edf3073a29c78f5866d27355ae09439e7088287c",
          href: "https://www.linkedin.com/learning/certificates/f8eff55c656b86cc49c663f4edf3073a29c78f5866d27355ae09439e7088287c",
        },
      ],
    },
    {
      name: "Cloud",
      line: "streams",
      items: [
        {
          name: "Azure Kubernetes Service",
          issuer: "udemy",
          by: "Udemy",
          issued: "Aug 2026",
          id: "UC-195b3044-dc60-4688-9e6b-6c8f943f1efb",
          href: "https://www.udemy.com/certificate/UC-195b3044-dc60-4688-9e6b-6c8f943f1efb/",
        },
        {
          name: "Nutanix Certified Associate 6",
          issuer: "nutanix",
          by: "Nutanix",
          skills: ["Hyper-converged infrastructure", "Nutanix AOS"],
          issued: "Apr 2026",
          id: "bcc4bf60-608e-4948-a0aa-f78af60b2e4e",
          href: "https://www.credly.com/badges/bcc4bf60-608e-4948-a0aa-f78af60b2e4e/public_url",
        },
      ],
    },
    {
      name: "Algorithms",
      line: "research",
      items: [
        { name: "Divide and Conquer, Searching and Sorting Algorithms", issuer: "stanford", by: "Stanford Online", skills: ["Searching and sorting algorithms"], issued: "Apr 2026", id: "8DWS6D3URXYD", href: "https://www.coursera.org/verify/8DWS6D3URXYD" },
        { name: "Graph Search, Shortest Paths, and Data Structures", issuer: "stanford", by: "Stanford Online", skills: ["Graph data structures"], issued: "Apr 2026", id: "ZCRLZVOC349X", href: "https://www.coursera.org/verify/ZCRLZVOC349X" },
      ],
    },
    {
      name: "Machine learning and data",
      line: "data",
      items: [
        {
          name: "TensorFlow for deep learning",
          issuer: "udemy",
          by: "Udemy",
          skills: ["NLP", "TensorFlow"],
          issued: "Dec 2025",
          id: "UC-2c8e27bd-18ef-4365-adf8-f573789807f1",
          href: "https://www.udemy.com/certificate/UC-2c8e27bd-18ef-4365-adf8-f573789807f1/",
        },
        {
          name: "Python for Computer Vision with OpenCV",
          issuer: "udemy",
          by: "Udemy",
          skills: ["Computer vision", "CNN"],
          issued: "May 2025",
          id: "UC-5aab5090-9135-4753-b465-93ca00a46d00",
          href: "https://www.udemy.com/certificate/UC-5aab5090-9135-4753-b465-93ca00a46d00/",
        },
        {
          name: "Career Essentials in Data Analysis",
          issuer: "microsoft",
          by: "Microsoft and LinkedIn",
          skills: ["Data analysis", "Data visualization"],
          issued: "Sep 2024",
          id: "fb93058ac26d70903799d80a8351132f74d3040357561de78dc2509e9a833f7a",
          href: "https://www.linkedin.com/learning/certificates/fb93058ac26d70903799d80a8351132f74d3040357561de78dc2509e9a833f7a",
        },
      ],
    },
  ],
}

export const skills = {
  title: "Skills",
  groups: [
    { name: "Languages", line: "streams" as LineKey, items: ["Java", "Python", "TypeScript", "JavaScript", "SQL", "C"] },
    { name: "Backend", line: "streams" as LineKey, items: ["Spring Boot", "NestJS", "FastAPI", "Saga orchestration", "CQRS and event sourcing"] },
    { name: "Streaming", line: "streams" as LineKey, items: ["Kafka", "Avro and schema registry", "Idempotent consumers", "Dead-letter queues", "AKHQ, Grafana, Splunk"] },
    { name: "Data", line: "data" as LineKey, items: ["PostgreSQL", "MongoDB", "Redis", "Neo4j", "EventStoreDB", "Hadoop: HDFS, YARN, MapReduce"] },
    { name: "AI", line: "agents" as LineKey, items: ["LangGraph", "LangChain", "Production RAG", "Model Context Protocol", "TensorFlow", "OpenCV"] },
    { name: "Cloud", line: "streams" as LineKey, items: ["Docker", "Kubernetes", "AWS", "Azure", "Terraform", "Argo CD"] },
  ],
}

export const contact = {
  title: "Let's build something that holds up",
  text: "For backend and AI engineering work, email is the fastest way to reach me.",
  graph: "Or explore everything here as a knowledge graph",
  chat: "Click my avatar and its crew of agents will answer anything about my work, or show you round this page.",
  education: "B.Tech in AI and ML, Symbiosis Institute of Technology, Pune · 2023 – 2027",
}
