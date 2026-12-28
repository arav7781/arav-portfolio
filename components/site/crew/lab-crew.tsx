"use client"

import dynamic from "next/dynamic"

/** The crew in the lab. It is on the page from the start, but its script is a file of its own, which the hero does not wait for. */
export default dynamic(() => import("./crew"))
