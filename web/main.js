// web/main.js

const form = document.getElementById('uploadForm');
const fileEl = document.getElementById('file');
const statusEl = document.getElementById('status');
const reportEl = document.getElementById('report');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const file = fileEl.files?.[0];
  if (!file) return;

  statusEl.textContent = 'Uploading…';
  reportEl.innerHTML = '';

  const fd = new FormData();
  fd.append('video', file);

  try {
    const API = 'http://localhost:5050';
    const res = await fetch(`${API}/api/upload`, { method: 'POST', body: fd });

    // Read as text first, then attempt JSON
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (e) {
      throw new Error(`Server returned non-JSON (${res.status}): ${text?.slice(0,200) || 'empty body'}`);
    }

    if (!res.ok) {
      throw new Error(data?.error || `Upload failed with ${res.status}`);
    }

    statusEl.textContent = `Frames analyzed: ${data.frames}`;
    renderReport(data.report);
  } catch (err) {
    statusEl.textContent = 'Error: ' + err.message;
  }
});

function renderReport(report) {
  if (!report || report.error) {
    reportEl.innerHTML = `
      <div class="card">
        <div class="card-head"><h2>Parse Error</h2></div>
        <div class="card-body">
          <div class="code">${(report && report.raw) ? escapeHtml(report.raw) : 'Model did not return valid JSON.'}</div>
        </div>
      </div>`;
    return;
  }

  const { battle_summary, timeline, coaching, critical_mistakes, move_count_windows } = report;
  const bs = battle_summary || {};

  reportEl.innerHTML = `
    <section class="card">
      <div class="card-head"><h2>Battle Summary</h2></div>
      <div class="card-body rank-grid">
        <div>League</div><div>${bs.league || 'Unknown'}</div>
        <div>Your Team</div><div>${(bs.team_you||[]).join(' · ') || '—'}</div>
        <div>Opponent Team</div><div>${(bs.team_opponent||[]).join(' · ') || '—'}</div>
        <div>Result</div><div>${bs.result || '—'}</div>
        <div>Match Flow</div><div>${bs.match_flow || '—'}</div>
        <div>Notes</div><div>${(bs.notable_meta||[]).join('; ') || '—'}</div>
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>Timeline</h2></div>
      <div class="card-body">
        ${(timeline||[]).map(ev => `
          <div class="timeline-item">
            <div class="event-meta">t=${ev.t||'?'}s · ${ev.event||'event'} · confidence ${ev.confidence || 'unknown'}</div>
            <div>
              You: <b>${ev.you?.pokemon||'?'}</b>
              (${ev.you?.hp_pct??'?'}% HP, ${ev.you?.shields??'?'}★, E${ev.you?.energy_est??'?'}).
              Opp: <b>${ev.opp?.pokemon||'?'}</b>
              (${ev.opp?.hp_pct??'?'}% HP, ${ev.opp?.shields??'?'}★, E${ev.opp?.energy_est??'?'}).
            </div>
            <div class="event-detail">${ev.detail||''}</div>
          </div>`).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>Critical Mistakes</h2></div>
      <div class="card-body">
        ${(critical_mistakes?.length ? critical_mistakes : [{ mistake: 'No critical mistakes identified from available frames.' }]).map(m => `
          <div class="timeline-item">
            <div class="event-meta">t=${m.t || '?'}s · impact ${m.impact || 'unknown'} · confidence ${m.confidence || 'unknown'}</div>
            <div><b>${m.mistake || '—'}</b></div>
            <div class="event-detail">Why it hurt: ${m.why_it_hurt || '—'}</div>
            <div class="event-detail">Better line: ${m.better_line || '—'}</div>
            <div class="event-detail">Expected swing: ${m.expected_swing || '—'}</div>
          </div>`).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>Move Count Windows</h2></div>
      <div class="card-body">
        ${(move_count_windows?.length ? move_count_windows : [{ pokemon: 'No clear move windows detected from available frames.' }]).map(w => `
          <div class="timeline-item">
            <div><b>${w.pokemon || '—'}</b>${w.fast_move ? ` (${w.fast_move})` : ''}</div>
            <div class="event-detail">Counts: ${(w.charged_move_windows || []).join(' | ') || '—'}</div>
            <div class="event-detail">Optimal response: ${w.your_optimal_response || '—'}</div>
            <div class="event-detail">Confidence: ${w.confidence || 'unknown'}</div>
          </div>`).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-head"><h2>Coaching</h2></div>
      <div class="card-body block-grid">
        <div>
          <h3>Top Improvements</h3>
          <ul class="list">
            ${(coaching?.top_5_improvements||[]).map(x=>`<li>${x}</li>`).join('')}
          </ul>
        </div>
        <div>
          <h3>Team Build</h3>
          <div>Synergy: ${coaching?.team_build_feedback?.synergy||'—'}</div>
          <div>Core coverage: ${coaching?.team_build_feedback?.core_coverage||'—'}</div>
          <div>Anti-meta: ${coaching?.team_build_feedback?.anti_meta||'—'}</div>
          <div>Swaps: ${(coaching?.team_build_feedback?.suggested_swaps||[]).join('; ')||'—'}</div>
        </div>
        <div>
          <h3>Phase Feedback</h3>
          <div>Opening: ${coaching?.phase_feedback?.opening||'—'}</div>
          <div>Midgame: ${coaching?.phase_feedback?.midgame||'—'}</div>
          <div>Endgame: ${coaching?.phase_feedback?.endgame||'—'}</div>
        </div>
        <div>
          <h3>Play Patterns</h3>
          <div>Counting: ${coaching?.play_pattern_feedback?.counting||'—'}</div>
          <div>Energy: ${coaching?.play_pattern_feedback?.energy_management||'—'}</div>
          <div>Shielding: ${coaching?.play_pattern_feedback?.shielding||'—'}</div>
          <div>Switch: ${coaching?.play_pattern_feedback?.switch_timing||coaching?.play_pattern_feedback?.switch||'—'}</div>
          <div>Wincon: ${coaching?.play_pattern_feedback?.wincon_planning||coaching?.play_pattern_feedback?.wincon||'—'}</div>
        </div>
        <div>
          <h3>Drill Plan</h3>
          <ul class="list">
            ${(coaching?.drill_plan||[]).map(x=>`<li>${x}</li>`).join('') || '<li>—</li>'}
          </ul>
        </div>
      </div>
    </section>
  `;
}

function escapeHtml(s){
  return s?.replaceAll('&','&amp;')
           .replaceAll('<','&lt;')
           .replaceAll('>','&gt;') || '';
}
