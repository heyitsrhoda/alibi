/** Fake guests for demos and testing. LinkedIn URLs point at example.com on purpose (never real profiles). */
export const DEMO_PLAYERS = [
  { name: "Alex Byte", fun_fact: "Has 47 browser tabs open right now", what_i_do: "PM building a to-do app for to-do apps" },
  { name: "Sam Cache", fun_fact: "Once deployed on a Friday", what_i_do: "DevOps engineer and professional fire-putter-outer" },
  { name: "Jordan Flex", fun_fact: "Thinks CSS is a programming language", what_i_do: "Frontend dev, centering divs since 2014" },
  { name: "Riley Ping", fun_fact: "Has typed 'per my last email' 312 times", what_i_do: "Ops lead running the company on one spreadsheet" },
  { name: "Casey Merge", fun_fact: "Fixed a merge conflict by deleting the repo", what_i_do: "Building an AI that writes commit messages" },
  { name: "Morgan Pivot", fun_fact: "Has pivoted six times this year", what_i_do: "Founder of a stealth startup (it's a newsletter)" },
  { name: "Taylor Sync", fun_fact: "Owns three standing desks and sits at all of them", what_i_do: "Designer making dark mode darker" },
  { name: "Quinn Lag", fun_fact: "Still on hold with IT since 2019", what_i_do: "Data scientist predicting when the coffee runs out" },
].map((p) => ({
  ...p,
  linkedin_url: `https://example.com/linkedin/${p.name.toLowerCase().replace(/\s+/g, "-")}`,
}));
