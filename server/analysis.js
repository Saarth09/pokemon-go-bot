// server/analysis.js
import fs from 'fs';
import path from 'path';
import OpenAI from 'openai';
import { SYSTEM_COACH, USER_SCHEMA_INSTRUCTION, USER_INFERENCE_GUIDE } from './prompts.js';

const openai = new OpenAI({});

/* ---------- helpers ---------- */
function fileToBase64(filePath) {
  const b = fs.readFileSync(filePath);
  return `data:image/jpeg;base64,${b.toString('base64')}`;
}

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function callWithRetries(reqFn, { tries = 4, baseMs = 800 } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      return await reqFn();
    } catch (err) {
      lastErr = err;
      const status = err?.status || err?.response?.status;
      if (!(status === 429 || (status >= 500 && status <= 599))) break;
      const wait = Math.min(8000, baseMs * Math.pow(2, i)) + Math.round(Math.random() * 200);
      console.warn(`OpenAI retry ${i + 1}/${tries} after ${wait}ms (status ${status})`);
      await sleep(wait);
    }
  }
  throw lastErr;
}

function extractJsonFromText(s) {
  if (!s) return null;
  try { return JSON.parse(s); } catch {}
  // strip code fences
  try { return JSON.parse(s.replace(/^```json\s*|\s*```$/g, '').trim()); } catch {}
  // grab first {...} block
  const start = s.indexOf('{'); const end = s.lastIndexOf('}');
  if (start >= 0 && end > start) {
    const candidate = s.slice(start, end + 1);
    try { return JSON.parse(candidate); } catch {}
  }
  return null;
}

/* ---------- main ---------- */
export async function analyzeFrames({
  frameFiles,
  modelVision = 'gpt-4o-mini',
  modelText = 'gpt-4o-mini'
}) {

  // ---- MOCK MODE: early return, no API calls ----
  if (process.env.MOCK === '1') {
    return {
      battle_summary: {
        league: "Great",
        team_you: ["Medicham","Lanturn","Trevenant"],
        team_opponent: ["Skarmory","Lickitung","Galar Stunfisk"],
        result: "unknown",
        match_flow: "You gained midgame shield pressure with Lanturn but lost endgame alignment and gave Skarmory too much farm.",
        notable_meta: ["Likely Season 20 meta"]
      },
      timeline: [
        { t:"0", event:"lead", you:{pokemon:"Medicham",hp_pct:100,shields:2,energy_est:0}, opp:{pokemon:"Skarmory",hp_pct:100,shields:2,energy_est:0}, detail:"Neutral lead; counters threaten later.", confidence:"high" },
        { t:"18", event:"switch", you:{pokemon:"Lanturn",hp_pct:90,shields:2,energy_est:20}, opp:{pokemon:"Skarmory",hp_pct:80,shields:2,energy_est:25}, detail:"Safe swap to Lanturn to force out G-Fisk.", confidence:"medium" }
      ],
      critical_mistakes: [
        {
          t: "41",
          mistake: "Overfarmed before Surf and gave opponent a free Sky Attack window.",
          impact: "high",
          why_it_hurt: "You lost shield tempo and entered endgame with lower HP on your closer.",
          better_line: "Throw Surf immediately at 5 Sparks, then evaluate shield call.",
          expected_swing: "Preserves HP and likely flips final 1v1 into winning range.",
          confidence: "medium"
        }
      ],
      move_count_windows: [
        {
          pokemon: "Skarmory",
          fast_move: "Air Slash",
          charged_move_windows: ["Sky Attack: 9", "Brave Bird: 11"],
          your_optimal_response: "Call first move no-shield if healthy, then shield second if energy suggests Brave Bird.",
          confidence: "high"
        }
      ],
      coaching: {
        top_5_improvements: [
          "Throw Surf at 5 Sparks to avoid overcapping.",
          "Count opponent Air Slashes (9 to Sky Attack).",
          "Use shield advantage to set up Trevenant endgame.",
          "Consider CMP with Medicham vs Lickitung (counter timing).",
          "Swap sooner on a losing lead to maintain switch clock parity."
        ],
        team_build_feedback: {
          synergy: "Medicham + Lanturn core covers Flyers and Steels.",
          core_coverage: "Weak to Ghosts if shields down.",
          anti_meta: "Struggles into Shadow Nidoqueen; consider a Ground answer.",
          suggested_swaps: ["Trevenant → Umbreon (improves Ghost/Mirror)"]
        },
        phase_feedback: {
          opening: "Neutral lead was playable; keep Medicham healthy instead of taking early chip.",
          midgame: "Your safe swap was good, but timing of first charged move lost initiative.",
          endgame: "Plan one turn ahead to deny farm and force Skarmory to throw before KO range."
        },
        play_pattern_feedback: {
          counting: "Track 5-5-5 on Skarmory (Air Slash).",
          energy_management: "Avoid 100→overcap on Lanturn.",
          shielding: "Save 1 shield for endgame closer.",
          switch_timing: "Use aggressive swap after building small energy.",
          wincon_planning: "Set up alignment to avoid Medicham vs Skarmory endgame."
        },
        drill_plan: [
          "In 5 practice games, throw first charged move as soon as you reach the target count.",
          "Call at least two opponent charged moves by count before they throw.",
          "After every swap, state your win condition out loud in under 3 seconds."
        ]
      }
    };
  }
  // ---- END MOCK ----

  // batch frames to keep request size sane
  const MAX_PER_CHUNK = 12;
  const chunks = [];
  for (let i = 0; i < frameFiles.length; i += MAX_PER_CHUNK) {
    chunks.push(frameFiles.slice(i, i + MAX_PER_CHUNK));
  }

  const messages = [
    { role: 'system', content: SYSTEM_COACH },
    { role: 'user', content: USER_SCHEMA_INSTRUCTION + "\nReturn ONLY a single JSON object. No prose, no markdown." },
    { role: 'user', content: USER_INFERENCE_GUIDE }
  ];

  chunks.forEach((chunk, idx) => {
    const content = [
      { type: 'text', text: `Frames batch ${idx + 1}/${chunks.length}. Sequential from start → end.` },
      ...chunk.map(f => ({ type: 'image_url', image_url: { url: fileToBase64(f) } }))
    ];
    messages.push({ role: 'user', content });
  });

  messages.push({
    role: 'user',
    content: [{ type: 'text', text: 'Respond with VALID JSON ONLY per the schema. No markdown fences. If unsure, use nulls/empty arrays.' }]
  });

  // request with JSON-only mode and retries
  const resp = await callWithRetries(
    () => openai.chat.completions.create({
      model: modelVision,
      messages,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      max_tokens: 2000
    }),
    { tries: 4, baseMs: 800 }
  );

  const raw = resp.choices?.[0]?.message?.content ?? '';
  const parsed = extractJsonFromText(raw);

  if (!parsed) {
    console.warn('Model non-JSON reply (first 400 chars):\n', raw.slice(0, 400));
    return { error: 'Model returned non-JSON', raw };
  }
  return parsed;
}
