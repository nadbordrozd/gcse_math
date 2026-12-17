// Feedback: problems with a question or explanation, bugs and ideas. Sent to a Google Form (responses land
// in the site owner's Google Sheet); the page posts to it directly, so the learner never leaves the site.
// Reports that can't be sent (offline) wait in an outbox and go on the next visit.
import { state, save } from './state.js';
import { esc, toast, isDev } from './ui.js';

const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLScWVYi9i2e4hH2EFX_SYNtk39cDbQASbHL09mYGa1xStuMDxQ/formResponse';
const FIELD = { type: 'entry.318089969', message: 'entry.1726299887', details: 'entry.1229119822', contact: 'entry.585908962' };
const OUTBOX = 'gcse_feedback_outbox'; // kept out of the progress state, so a progress link never re-sends it

const KINDS = {
  question: { label: '❓ Something is wrong with this question or its solution', ask: 'What looks wrong? (e.g. the answer, the wording, the diagram)' },
  explanation: { label: '📖 An explanation is wrong or hard to follow', ask: 'Which part, and what was confusing?' },
  bug: { label: '🐞 Something isn’t working', ask: 'What did you do, and what happened?' },
  idea: { label: '💡 An idea or a feature request', ask: 'What would you like the site to do?' },
  other: { label: '✉️ Something else', ask: 'Your message' },
};

/** Everything that helps reproduce a report: the exact question (archetype + seed), the page, the device. */
function detailsText({ q, response, outcome, tutorial }) {
  const lines = [`Page: ${location.href}`];
  if (tutorial) lines.push(`Learn page: ${tutorial}`);
  if (q) {
    lines.push(`Question: ${q.archetype_id} · ${q.difficulty} · seed ${q.seed}`, `Skill: ${q.skill_id}`, `Prompt: ${String(q.prompt).slice(0, 400)}`, `Correct answer: ${q.answerText}`);
    if (outcome) {
      const picked = q.options?.find((o) => o.id === response);
      lines.push(`Learner's answer: ${outcome === 'skip' ? "(didn't know)" : picked ? `${picked.id}: ${picked.text}` : response} → ${outcome}`);
    }
  }
  lines.push(`Settings: ${state.settings.tier} tier · ${state.settings.answerMode} answers`, `Device: ${navigator.userAgent} · ${innerWidth}×${innerHeight}`, `Sent: ${new Date().toISOString()}`);
  return lines.join('\n');
}

async function post(r) {
  const body = new URLSearchParams({ [FIELD.type]: r.type, [FIELD.message]: r.message, [FIELD.details]: r.details, [FIELD.contact]: r.contact });
  // Google Forms sends no CORS headers: the response is opaque, and only a network failure rejects.
  await fetch(FORM, { method: 'POST', mode: 'no-cors', body });
}

const outbox = () => { try { return JSON.parse(localStorage.getItem(OUTBOX)) || []; } catch { return []; } };
const setOutbox = (xs) => (xs.length ? localStorage.setItem(OUTBOX, JSON.stringify(xs)) : localStorage.removeItem(OUTBOX));

/** Send anything left over from an offline visit. */
export async function flushFeedback() {
  const waiting = outbox();
  if (!waiting.length || !navigator.onLine) return;
  const left = [];
  for (const r of waiting) { try { await post(r); } catch { left.push(r); } }
  setOutbox(left);
}

async function submit(r) {
  try { await post(r); return true; } catch { setOutbox([...outbox(), r]); return false; }
}

/**
 * The feedback dialog. ctx: { kind, q, response, outcome, tutorial }.
 * Resolves to true when something was sent (or queued).
 */
export function openFeedback(ctx = {}) {
  document.querySelector('.fb-overlay')?.remove();
  const kinds = Object.entries(KINDS).filter(([k]) => k !== 'question' || ctx.q);
  const details = detailsText(ctx);
  const overlay = document.createElement('div');
  overlay.className = 'fb-overlay';
  overlay.innerHTML = `
    <form class="fb-card" role="dialog" aria-modal="true" aria-labelledby="fb-title" novalidate>
      <h2 id="fb-title">💬 Send feedback</h2>
      <p class="muted small">It goes straight to the person who makes this site. Thank you – every report helps!</p>
      <fieldset class="fb-kinds"><legend>What is it about?</legend>
        ${kinds.map(([k, v]) => `<label class="fb-kind"><input type="radio" name="kind" value="${k}" ${k === ctx.kind ? 'checked' : ''}><span>${esc(v.label)}</span></label>`).join('')}
      </fieldset>
      <label class="fb-field"><span class="fb-ask">${esc(KINDS[ctx.kind]?.ask || 'Your message')}</span>
        <textarea name="message" rows="4" maxlength="4000"></textarea></label>
      <label class="fb-field"><span>Your email <span class="muted small">(optional – only if you’d like a reply)</span></span>
        <input type="email" name="contact" autocomplete="email" maxlength="200"></label>
      <details class="fb-details"><summary>Also sent, to help fix it</summary><pre>${esc(details)}</pre></details>
      <p class="fb-error warning" hidden></p>
      <div class="btn-row"><button type="submit" class="btn primary">Send</button><button type="button" class="btn ghost fb-cancel">Cancel</button></div>
    </form>`;
  document.body.append(overlay);
  requestAnimationFrame(() => overlay.classList.add('show'));
  const form = overlay.querySelector('form');
  const message = form.elements.message;
  const err = overlay.querySelector('.fb-error');
  (ctx.kind ? message : form.querySelector('input[name="kind"]')).focus();
  form.addEventListener('change', (e) => {
    if (e.target.name === 'kind') overlay.querySelector('.fb-ask').textContent = KINDS[e.target.value].ask;
  });
  return new Promise((resolve) => {
    const close = (sent) => {
      overlay.classList.remove('show');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => overlay.remove(), 200);
      resolve(sent);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(false); } };
    document.addEventListener('keydown', onKey, true);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
    overlay.querySelector('.fb-cancel').addEventListener('click', () => close(false));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const kind = form.elements.kind.value;
      const text = message.value.trim();
      const say = (m) => { err.textContent = m; err.hidden = false; };
      if (!kind) return say('Please choose what it is about.');
      if (!text && kind !== 'question') { message.focus(); return say('Please write a few words.'); }
      const btn = form.querySelector('[type="submit"]');
      btn.disabled = true; btn.textContent = 'Sending…';
      const r = { type: `${isDev() ? '[dev] ' : ''}${kind}`, message: text, details, contact: form.elements.contact.value.trim() };
      const sent = await submit(r);
      state.flagged.push({ kind, note: text, archetype: ctx.q?.archetype_id, seed: ctx.q?.seed, difficulty: ctx.q?.difficulty, tutorial: ctx.tutorial, page: location.hash, at: new Date().toISOString() });
      save();
      toast(sent ? 'Thanks – feedback sent!' : 'Saved – it will be sent next time you are online.');
      close(true);
    });
  });
}

/** A "💬 …" button anywhere with data-feedback="kind" opens the dialog. */
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('[data-feedback]');
  if (!b) return;
  e.preventDefault();
  openFeedback({ kind: b.dataset.feedback || undefined, tutorial: b.dataset.tutorial });
});
