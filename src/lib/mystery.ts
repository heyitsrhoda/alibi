import "server-only";

export type SuspectInput = {
  id: string;
  name: string;
  fun_fact: string | null;
  what_i_do: string | null;
};

export type SuspectScript = {
  character: string;
  alibi: string;
  clue: string;
  trigger_question: string;
  line: string;
  task: string;
};

export type Mystery = {
  suspects: Record<string, SuspectScript>; // keyed by player id
  killer_player_id: string;
  killer_instruction: string; // the question the killer must dodge
  ending: string;
  source: "ai" | "fallback";
};

const MODEL = process.env.OPENROUTER_MODEL || "anthropic/claude-sonnet-5.5";

/** 1 suspect per 12 players, min 3, max 7 — or everyone if fewer than 3 players. */
export function suspectCount(playerCount: number) {
  if (playerCount < 3) return playerCount;
  return Math.min(7, Math.max(3, Math.ceil(playerCount / 12)));
}

export function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Unique random 4-digit codes (1000–9999). */
export function makeCodes(n: number): string[] {
  const codes = new Set<string>();
  while (codes.size < n) codes.add(String(1000 + Math.floor(Math.random() * 9000)));
  return [...codes];
}

// ---------------------------------------------------------------- AI

function buildPrompt(game: { title: string; location: string }, suspects: SuspectInput[], killerKey: string) {
  const roster = suspects
    .map(
      (s, i) =>
        `S${i + 1}: name="${s.name}", fun_fact="${s.fun_fact || "(none given)"}", what_they_do="${s.what_i_do || "(none given)"}"`,
    )
    .join("\n");

  return `You are writing a short, funny, PG murder mystery that is played LIVE at an in-person networking event called "${game.title}" at ${game.location}.

THE VICTIM: the office Wi-Fi router. It was found "lifeless" (unplugged, blinking sadly). Lean into office / tech / networking humor. Nothing gory, nothing mean, no real-world brands mocked, nothing embarrassing about the real people.
PRONOUNS: you don't know anyone's pronouns. Never guess from a name. Refer to each suspect by name or with they/them.

THE SUSPECTS are real guests in the room:
${roster}

THE KILLER is ${killerKey}. Every other suspect is innocent.

For EACH suspect write:
- "character": exactly 2 sentences describing their playful murder-mystery persona, clearly built on their fun fact (and what they do, if given).
- "alibi": one sentence: where they claim they were when the router died.
- "clue": one sentence: a secret clue they witnessed. Innocent suspects' clues should, taken together, point toward the killer without naming them outright (reference the killer's fun fact, job or persona). The killer's clue should be a plausible red herring pointing at someone else.
- "trigger_question": the kind of question a detective must ask for them to reveal the clue (e.g. "Did you see anyone near the server closet?").
- "line": a short, funny, in-character line (max 25 words) they say when asked "Where were you?".
- "task": a networking mission to do during the game, e.g. "Get 3 people to tell you what they're building tonight." Make each task different and about meeting people.

Also write:
- "killer_dodge_question": one question the killer must dodge or deflect if a detective asks it (it would expose them).
- "ending": one dramatic, funny paragraph (4-6 sentences) revealing how and why the killer did it, read aloud at the end. Use the killer's real name.

Return ONLY valid JSON, no markdown, in exactly this shape:
{"suspects":{"S1":{"character":"","alibi":"","clue":"","trigger_question":"","line":"","task":""}},"killer_dodge_question":"","ending":""}
Include every key S1..S${suspects.length}.`;
}

function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in model output");
  return JSON.parse(text.slice(start, end + 1));
}

const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

async function callOpenRouter(
  game: { title: string; location: string },
  suspects: SuspectInput[],
  killerId: string,
): Promise<Mystery> {
  const killerKey = `S${suspects.findIndex((s) => s.id === killerId) + 1}`;
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "X-Title": "Alibi",
    },
    body: JSON.stringify({
      model: MODEL,
      temperature: 0.9,
      max_tokens: 4000,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: buildPrompt(game, suspects, killerKey) }],
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const content: string = data?.choices?.[0]?.message?.content ?? "";
  const parsed = extractJson(content) as {
    suspects?: Record<string, Record<string, unknown>>;
    killer_dodge_question?: unknown;
    ending?: unknown;
  };

  const scripts: Record<string, SuspectScript> = {};
  suspects.forEach((s, i) => {
    const raw = parsed.suspects?.[`S${i + 1}`] ?? {};
    const script = {
      character: str(raw.character),
      alibi: str(raw.alibi),
      clue: str(raw.clue),
      trigger_question: str(raw.trigger_question),
      line: str(raw.line),
      task: str(raw.task),
    };
    if (Object.values(script).some((v) => v === null)) throw new Error(`Incomplete script for S${i + 1}`);
    scripts[s.id] = script as SuspectScript;
  });

  const dodge = str(parsed.killer_dodge_question);
  const ending = str(parsed.ending);
  if (!dodge || !ending) throw new Error("Missing killer_dodge_question or ending");

  return { suspects: scripts, killer_player_id: killerId, killer_instruction: dodge, ending, source: "ai" };
}

// ---------------------------------------------------------------- fallback

const PERSONAS = [
  { title: "the Bandwidth Baron", spot: "the server closet" },
  { title: "the Spreadsheet Whisperer", spot: "the printer room" },
  { title: "the Snack Drawer Sentinel", spot: "the kitchen" },
  { title: "the Standing-Desk Philosopher", spot: "the corner standing desk" },
  { title: "the Calendar Assassin", spot: "the glass meeting room" },
  { title: "the Slack Ghost", spot: "the phone booth" },
  { title: "the Whiteboard Prophet", spot: "the brainstorm wall" },
];

const TASKS = [
  "Get 3 people to tell you what they're building tonight.",
  "Find someone who works in a totally different industry and learn one thing about it.",
  "Introduce two people who haven't met yet.",
  "Find 2 people who share your fun fact energy and swap stories.",
  "Learn the name and job of the 3 people closest to you right now.",
  "Find someone who's hiring, or someone who's looking. Bonus if you connect them.",
  "Ask 3 people what problem they'd love someone to solve for them.",
];

const DODGES = [
  "Did you touch any cables tonight?",
  "Why do you know so much about routers?",
  "What were you doing near the server closet at 9:14?",
];

function factOf(s: SuspectInput) {
  return s.fun_fact?.replace(/\.$/, "") || "has a mysterious past nobody can verify";
}

export function fallbackMystery(suspects: SuspectInput[], killerId: string): Mystery {
  const personas = shuffle(PERSONAS);
  const tasks = shuffle(TASKS);
  const killer = suspects.find((s) => s.id === killerId)!;
  const killerIdx = suspects.indexOf(killer);
  const killerPersona = personas[killerIdx % personas.length];

  const innocentClues = [
    `I saw someone sneaking out of ${killerPersona.spot} right before the Wi-Fi died, and they looked very pleased with themselves.`,
    `Whoever did it left a note by the router that said, in tiny handwriting: "${factOf(killer)}." Who writes that?`,
    `The router's last log entry was a device named "${killerPersona.title.replace("the ", "").toUpperCase()}". Spooky.`,
    `Right after the outage, I heard someone mutter "finally, some peace and quiet" near ${killerPersona.spot}.`,
  ];

  const scripts: Record<string, SuspectScript> = {};
  suspects.forEach((s, i) => {
    const p = personas[i % personas.length];
    const isKiller = s.id === killerId;
    const other = suspects.find((x) => x.id !== s.id && x.id !== killerId) ?? s;
    scripts[s.id] = {
      character: `${s.name} is ${p.title}, a legend around the office who ${factOf(s).charAt(0).toLowerCase() + factOf(s).slice(1)}. ${
        s.what_i_do ? `By day they're "${s.what_i_do}", but by night they guard ${p.spot}.` : `Nobody is quite sure what they do, but they're always near ${p.spot}.`
      }`,
      alibi: `I was in ${p.spot} the entire time, and the motion-sensor lights can vouch for me.`,
      clue: isKiller
        ? `I'm pretty sure I saw ${other.name} unplugging something suspicious near the coffee machine.`
        : innocentClues[i % innocentClues.length],
      trigger_question: isKiller
        ? "Did you notice anyone acting strangely tonight?"
        : `Did you see or hear anything near ${killerPersona.spot}?`,
      line: `Where was I? In ${p.spot}, obviously. Do I look like someone who'd hurt a router?`,
      task: tasks[i % tasks.length],
    };
  });

  return {
    suspects: scripts,
    killer_player_id: killerId,
    killer_instruction: DODGES[Math.floor(Math.random() * DODGES.length)],
    ending: `It was ${killer.name} all along. As ${killerPersona.title}, they slipped over to ${killerPersona.spot} while everyone was "on mute" and pulled the plug, all because the Wi-Fi kept buffering during their favorite part of the day. The clue was hiding in plain sight: the culprit ${factOf(killer).charAt(0).toLowerCase() + factOf(killer).slice(1)}. The router has since been rebooted and is expected to make a full recovery. ${killer.name}, please hand over your ethernet cable.`,
    source: "fallback",
  };
}

/** Try the AI twice, then fall back to the pre-written mystery so the game never breaks. */
export async function writeMystery(
  game: { title: string; location: string },
  suspects: SuspectInput[],
  killerId: string,
): Promise<Mystery> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      return await callOpenRouter(game, suspects, killerId);
    } catch (e) {
      console.error(`[alibi] mystery generation attempt ${attempt} failed:`, e);
    }
  }
  return fallbackMystery(suspects, killerId);
}
