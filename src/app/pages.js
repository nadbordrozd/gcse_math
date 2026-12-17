// Study plan, settings and the "how it works" page.
import { UNITS, SKILL, GENERATORS, SKILLS } from '../registry.js';
import { state, save, replaceState, resetState, points } from './state.js';
import { esc, gradeBadge, higherBadge, progressBar, areaStyle, AREA, STATUS, isDev, toast } from './ui.js';
import { sendButtonsHTML, wireSend } from './transfer.js';
import { todoSkills, inProgress, readyToLearn, unitLevel, overallSummary, visibleSkills, hasQuestions, isSecure } from './plan.js';
import { markToggleHTML, onMarkChange } from './marks.js';

const skillChip = (s, extra = '') => `<a class="plan-skill" href="#/skill/${s.id}" style="${areaStyle(s.area)}">${gradeBadge(s.grade)}<span class="ps-main"><b>${esc(s.title)} ${higherBadge(s)}</b><small>${esc(AREA[s.area].short || AREA[s.area].title)}${extra}</small></span>${points(s.id) ? progressBar(points(s.id)) : ''}</a>`;

export function renderPlan(root) {
  const todo = todoSkills();
  const practisable = todo.filter((sk) => hasQuestions(sk.id));
  const ip = inProgress();
  const ready = readyToLearn();
  const o = overallSummary();
  const unchecked = UNITS.filter((u) => !state.checks[u.id]);
  const byUnit = UNITS.map((u) => ({ u, skills: todo.filter((sk) => sk.unit === u.id) })).filter((g) => g.skills.length);
  root.innerHTML = `
    <section class="panel plan">
      <h1>📌 To do <span class="count todo-total">${todo.length}</span></h1>
      <p class="lead">Skills marked <b>To do</b> – by a quick check or by you. When one feels solid, tick it off with <b>✓</b>. Marks are yours: points don't change them.</p>
      ${practisable.length ? `<div class="btn-row"><a class="btn primary big" href="#/mixed/todo">🔀 Practise my to-do list</a></div>` : ''}
      ${byUnit.length ? byUnit.map(({ u, skills }) => `
        <h3 class="area-mini" style="${areaStyle(u.area)}"><a href="#/topic/${u.id}">${esc(u.title)}</a></h3>
        <div class="plan-list">${skills.map((sk) => `<div class="plan-row">${skillChip(sk)}${markToggleHTML(sk.id)}</div>`).join('')}</div>`).join('')
    : '<p class="empty-todo">Nothing to do yet. Take a <a href="#/check-pick">quick check</a>, or mark skills with 📌 on the <a href="#/">Topics</a> page.</p>'}
    </section>
    <section class="panel plan">
      <h2>More suggestions</h2>
      <div class="stats">
        <div class="stat"><b>${o.mastered}</b><span>mastered</span></div>
        <div class="stat"><b>${o.secure}</b><span>known or mastered</span></div>
        <div class="stat"><b>${o.total}</b><span>skills in ${state.settings.tier === 'foundation' ? 'Foundation' : 'Higher'}</span></div>
      </div>
      <div class="plan-cols">
        <div>
          <h3>In progress <span class="count">${ip.length}</span></h3>
          ${ip.length ? `<div class="plan-list">${ip.slice(0, 10).map((sk) => skillChip(sk)).join('')}</div>` : '<p class="muted">Skills you have started appear here.</p>'}
          <h3>Ready to learn <span class="count">${ready.length}</span></h3>
          <p class="muted small">You know everything these build on.</p>
          ${ready.length ? `<div class="plan-list">${ready.slice(0, 10).map((sk) => skillChip(sk)).join('')}</div>` : '<p class="muted">Take a quick check or master a few skills to unlock suggestions.</p>'}
        </div>
        <div>
          <h3>Topic levels</h3>
          <table class="qtable levels"><tr><th>Topic</th><th>Level</th><th></th></tr>
            ${UNITS.map((u) => {
    const c = state.checks[u.id];
    const lvl = unitLevel(u);
    return `<tr style="${areaStyle(u.area)}"><td><span class="area-dot"></span>${esc(u.title)}</td><td>${c || lvl ? (lvl ? `≈ grade ${lvl}` : 'starting') : '<span class="muted">–</span>'}</td><td><a href="#/check/${u.id}" class="small">${c ? 'retake' : 'check'}</a></td></tr>`;
  }).join('')}
          </table>
          ${unchecked.length ? `<p class="muted small">${unchecked.length} topics not checked yet.</p>` : ''}
        </div>
      </div>
    </section>`;
  onMarkChange(() => { root.querySelector('.todo-total').textContent = todoSkills().length; });
}

export function renderSettings(root) {
  const s = state.settings;
  const flagged = state.flagged;
  root.innerHTML = `
    <section class="panel narrow settings">
      <h1>⚙️ Settings</h1>
      <form class="settings-form">
        <label class="field"><span>Your name (optional)</span><input name="name" value="${esc(s.name)}" maxlength="30" placeholder="Used for the greeting"></label>
        <fieldset><legend>Tier</legend>
          <label><input type="radio" name="tier" value="foundation" ${s.tier === 'foundation' ? 'checked' : ''}> Foundation – hide Higher-only skills</label>
          <label><input type="radio" name="tier" value="higher" ${s.tier === 'higher' ? 'checked' : ''}> Higher – show everything</label>
        </fieldset>
        <fieldset><legend>Answering</legend>
          <label><input type="radio" name="answerMode" value="choice" ${s.answerMode === 'choice' ? 'checked' : ''}> Choose from options</label>
          <label><input type="radio" name="answerMode" value="typed" ${s.answerMode === 'typed' ? 'checked' : ''}> Type my answer when possible <span class="muted small">(more like the real exam)</span></label>
        </fieldset>
        <fieldset><legend>Theme</legend>
          ${['auto', 'light', 'dark'].map((t) => `<label><input type="radio" name="theme" value="${t}" ${s.theme === t ? 'checked' : ''}> ${t[0].toUpperCase()}${t.slice(1)}</label>`).join('')}
        </fieldset>
      </form>
      <h2>📲 Use another device</h2>
      <p>Progress is saved in this browser only – there are no accounts. To switch devices (say from your phone to a laptop), send yourself a link: it carries all your progress. Open it on the other device and the two are combined, so nothing is lost on either side. Send a new link whenever you switch.</p>
      ${sendButtonsHTML()}
      <h2>Backup</h2>
      <p class="muted small">Save your progress as a file, or load one you saved.</p>
      <div class="btn-row">
        <button class="btn export">Export progress</button>
        <label class="btn import">Import progress<input type="file" accept="application/json" hidden></label>
        <button class="btn danger reset">Reset everything</button>
      </div>
      <h2>Feedback</h2>
      <p>Spotted a wrong answer, a confusing explanation or a bug? Got an idea? Tell us – it goes straight to the person who makes the site. Under a question, use <b>⚑ Report</b> so the exact question is included.</p>
      <div class="btn-row"><button type="button" class="btn" data-feedback="">💬 Send feedback</button></div>
      ${flagged.length ? `<h3>What you have sent <span class="count">${flagged.length}</span></h3><ul class="flagged">${flagged.slice().reverse().map((f) => `<li>${f.archetype ? `<code>${esc(f.archetype)}</code> · ${esc(f.difficulty)} · seed ${f.seed}` : esc(f.kind || 'feedback')}${f.note ? ` – “${esc(f.note)}”` : ''} <span class="muted small">${esc(String(f.at).slice(0, 10))}</span></li>`).join('')}</ul><button class="btn small clear-flags">Clear this list</button>` : ''}
      ${isDev() ? devStats() : ''}
    </section>`;
  wireSend(root);
  const form = root.querySelector('.settings-form');
  form.addEventListener('change', () => {
    const f = new FormData(form);
    state.settings = { ...state.settings, name: f.get('name').trim(), tier: f.get('tier'), answerMode: f.get('answerMode'), theme: f.get('theme') };
    save();
    applyTheme();
    toast('Saved');
  });
  root.querySelector('.export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gcse-maths-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });
  root.querySelector('.import input').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.schema !== 1) throw new Error('Not a progress file');
      replaceState(data); toast('Progress imported'); renderSettings(root);
    } catch (err) { alert(`Could not import: ${err.message}`); }
  });
  root.querySelector('.reset').addEventListener('click', () => {
    if (confirm('Delete all progress, quick-check results and mock exam history? This cannot be undone. Achievements you have already earned are kept.')) { resetState(); applyTheme(); toast('Progress reset'); renderSettings(root); }
  });
  root.querySelector('.clear-flags')?.addEventListener('click', () => { state.flagged = []; save(); renderSettings(root); });
}

function devStats() {
  const covered = new Set(GENERATORS.map((g) => g.skillId));
  const missing = SKILLS.filter((s) => !covered.has(s.id));
  return `<h2>Developer</h2><p>${GENERATORS.length} question types across ${covered.size}/${SKILLS.length} skills.</p>${missing.length ? `<p class="small">Without questions: ${missing.map((s) => esc(s.id)).join(', ')}</p>` : ''}`;
}

export function applyTheme() {
  const t = state.settings.theme;
  document.documentElement.dataset.theme = t === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : t;
}

export function renderAbout(root) {
  const nSkills = visibleSkills().filter((s) => hasQuestions(s.id)).length;
  root.innerHTML = `
    <section class="panel narrow about">
      <h1>How this works</h1>
      <h2>Topics and skills</h2>
      <p>The GCSE maths course is split into six areas (Number, Algebra, Ratio, Geometry, Probability, Statistics), then into topics, then into ${nSkills} skills. Each skill has a badge like ${gradeBadge(4)} showing roughly which GCSE grade it belongs to, and ${higherBadge({ higher: true })} marks Higher-tier-only skills.</p>
      <h2>Practising</h2>
      <p>Every skill is open from the start. Each correct answer earns <b>7 points</b> (3 if you used a hint); a wrong answer loses <b>10</b>. At <b>100 points</b> a skill is <span class="status st-mastered">★ Mastered</span>. As your points rise, questions move from Level 1 (warm-up) to Level 2 (standard) to Level 3 (challenge, the hardest exam style).</p>
      <p>Every question has a worked solution under <b>How to solve it</b>. Keyboard: <kbd>1</kbd>–<kbd>5</kbd> pick an answer, <kbd>Enter</kbd> for the next question, <kbd>H</kbd> for a hint.</p>
      <h2>Learn pages</h2>
      <p>Every topic has a short <b>Learn</b> page: the key idea, where it comes from, a method, worked examples and common mistakes. Pages link back to the ideas they build on, so if something is new you can step back as far as you need. Worked solutions link to the relevant page under <b>📖 New to this?</b></p>
      <h2>Achievements</h2>
      <p>Mastering a skill sets off a fanfare and sends you back to its topic to pick the next one. Along the way you collect <a href="#/achievements">🏆 achievements</a>: trophies for milestones, and a bestiary with one creature for each topic, tamed by mastering every skill in it. The 🔊 button in the top bar turns sounds on or off.</p>
      <h2>Quick checks and your to-do list</h2>
      <p>A quick check is a short adaptive test on one topic – usually 3 to 6 questions. It marks each skill <b>✓ I know this</b> or <b>📌 To do</b>, and the topic card shows the result. You can set or change these marks yourself at any time with the ✓ and 📌 buttons next to each skill – whether or not you have taken a check or started practising. Marks are separate from points. Everything marked To do is collected on the <a href="#/todo">📌 To do</a> page, where you can practise it all as one mixed session. A check never locks anything.</p>
      <h2>Mock exams</h2>
      <p>An optional timed paper across all topics, ordered from easiest to hardest like a real paper, with a rough grade estimate. Real papers include longer questions where you show working – these single-answer questions test the same skills.</p>
      <h2>Phone and laptop</h2>
      <p>There are no accounts: progress lives in the browser you use. To switch devices, go to <a href="#/settings">⚙︎ Settings</a> and send yourself a progress link. Opening it on the other device combines the two, so you can go back and forth without losing anything.</p>
      <h2>Feedback</h2>
      <p>Found a mistake or have an idea? Press <b>⚑ Report</b> under a question, the 💬 button at the bottom of a Learn page, or <a href="#" data-feedback="">💬 Send feedback</a> at the bottom of any page. Reports about a question include which question it was, so it can be fixed exactly.</p>
      <h2>Where the questions come from</h2>
      <p>Question types are modelled on real GCSE papers. Every question is generated fresh with new numbers, so you can practise as much as you like. Spot a problem? Use <b>⚑ Report</b>.</p>
    </section>`;
}
void SKILL; void isSecure; void STATUS;
