"use client";

import Nav from "@/components/site/nav";
import GraphMount from "@/components/graph/graph-mount";

export default function GraphPage() {
  return (
    <main className="p-site h-screen w-screen bg-background text-foreground flex flex-col overflow-hidden">
      <Nav />
      <div className="absolute inset-0 overflow-hidden pt-[64px]">
        <GraphMount />
      </div>
    </main>
  );
}
