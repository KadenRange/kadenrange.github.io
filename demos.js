// Every demo here is simulated in the browser. Nothing calls a model or uses real data.
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)');
const wait = ms => new Promise(done => setTimeout(done, still.matches ? 0 : ms));

// Buttons that work like a two-way switch. Calls onPick with the chosen button's data value.
function pickOne(attribute, onPick) {
  const buttons = [...document.querySelectorAll(`[data-${attribute}]`)];
  for (const button of buttons) {
    button.addEventListener('click', () => {
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button));
      onPick(button.dataset[attribute]);
    });
  }
}

/* Ten tries */
const rules = {
  vague: { text: 'Be flexible with returns.', odds: { No: 4, Yes: 4, Ask: 2 } },
  clear: { text: 'Returns within 30 days only.', odds: { No: 10, Yes: 0, Ask: 0 } },
};
let rule = 'vague';
let triesRun = 0; // goes up when a run is replaced, so pressing the button again starts over cleanly

function clearTries() {
  triesRun++;
  for (const lane of ['No', 'Yes', 'Ask']) $(`lane${lane}`).replaceChildren();
}
function shuffledAnswers(odds) {
  const answers = Object.entries(odds).flatMap(([lane, n]) => Array(n).fill(lane));
  for (let i = answers.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [answers[i], answers[j]] = [answers[j], answers[i]];
  }
  return answers;
}
pickOne('rule', next => {
  rule = next;
  clearTries();
  $('ruleText').textContent = rules[rule].text;
  $('triesVerdict').dataset.state = '';
  $('triesVerdict').textContent = 'Now ask it ten times.';
});
$('ruleText').textContent = rules[rule].text;

$('runTries').addEventListener('click', async () => {
  clearTries();
  const run = triesRun;
  const verdict = $('triesVerdict');
  verdict.dataset.state = '';
  verdict.textContent = 'Asking…';
  for (const lane of shuffledAnswers(rules[rule].odds)) {
    await wait(170);
    if (run !== triesRun) return;
    $(`lane${lane}`).append(document.createElement('b'));
  }
  const good = rule === 'clear';
  verdict.dataset.state = good ? 'good' : 'bad';
  verdict.textContent = good
    ? 'Same answer all ten times. Only the rule changed.'
    : 'Three different answers to one question.';
});

/* Leads: read the card, ask about the missing field, confirm before saving */
const cardLines = [...document.querySelectorAll('.card > *')];
const cardFields = [...document.querySelectorAll('[data-from]')];
// The real field only takes set values, so a typed reply has to land on one of them.
const sources = { Referral: /refer|intro|friend|coworker|colleague/i, Website: /web|site|online/i, Event: /event|conference|booth|meetup|summit|trade show/i };
let leadStep = 'start';

function showLead(step, message, state = '') {
  leadStep = step;
  $('leadVerdict').textContent = message;
  $('leadVerdict').dataset.state = state;
  $('leadAction').textContent = { confirm: 'Yes, save it', saved: 'Start over' }[step] ?? 'Send the card';
  $('leadAction').hidden = step === 'missing';
  $('replyForm').hidden = step !== 'missing';
}
// Each value travels from its line on the card to its field, so you can see where it came from.
function moveFromCard(field, i) {
  field.textContent = field.dataset.from;
  if (still.matches) return field.animate({ opacity: [0, 1] }, 200);
  const from = cardLines[i].getBoundingClientRect();
  const to = document.createRange();
  to.selectNodeContents(field);
  const end = to.getBoundingClientRect();
  return field.animate(
    [{ transform: `translate(${from.left - end.left}px, ${from.top - end.top}px)`, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'none', opacity: 1 }],
    { duration: 480, delay: i * 170, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' },
  );
}
async function readCard() {
  showLead('reading', 'Reading the card…');
  await Promise.all(cardFields.map((field, i) => moveFromCard(field, i).finished));
  const keepFocus = document.activeElement === $('leadAction');
  showLead('missing', "The card doesn't say where this lead came from, and that's required. How did you meet?", 'bad');
  if (keepFocus) $('reply').focus({ preventScroll: true });
}
function resetLead() {
  for (const field of cardFields) field.textContent = '';
  $('source').textContent = '';
  $('reply').value = '';
  showLead('start', 'Nothing filled in yet.');
}
$('leadAction').addEventListener('click', () => {
  if (leadStep === 'start') readCard();
  else if (leadStep === 'reading') for (const field of cardFields) field.getAnimations().forEach(a => a.finish()); // skip ahead
  else if (leadStep === 'confirm') showLead('saved', 'Saved.', 'good');
  else if (leadStep === 'saved') resetLead();
});
$('replyForm').addEventListener('submit', event => {
  event.preventDefault();
  const source = Object.keys(sources).find(name => sources[name].test($('reply').value));
  if (!source) {
    showLead('missing', 'That field only takes Event, Referral or Website. Which is closest?', 'bad');
    return;
  }
  $('source').textContent = source;
  showLead('confirm', `Got it, I put ${source}. Does everything look right to save?`);
  $('leadAction').focus({ preventScroll: true });
});
resetLead();

/* Venues */
const cities = {
  ny: { name: 'New York', at: [[44,44],[56,38],[60,60],[42,64],[52,72],[38,50],[66,46],[72,66],[30,36],[80,30],[24,70],[88,58],[14,48],[62,20],[47,86],[70,84]] },
  berlin: { name: 'Berlin', at: [[52,34],[40,56],[68,58],[34,30],[76,74],[22,54],[60,84],[84,40],[12,24],[92,80],[18,82],[46,14]] },
};
const perMile = 2.4; // map units
const smallest = 5 * perMile;
const largest = 40 * perMile;
let city = null;
let reach = 25 * perMile; // the circle's radius
let dots = [];

function drawCircle(radius) {
  $('radius').setAttribute('r', radius);
  $('handle').setAttribute('transform', `translate(${200 + radius} 100)`);
}
function showReach() {
  const miles = Math.round(reach / perMile);
  $('distance').textContent = `${miles} miles`;
  $('miles').value = miles;
  $('miles').setAttribute('aria-valuetext', `${miles} miles`);
  if (!city) return;
  let near = 0;
  for (const { dot, away } of dots) {
    const inside = away <= reach;
    if (inside) near++;
    dot.classList.toggle('near', inside);
  }
  $('venueVerdict').textContent = `${near} of ${dots.length} people in ${cities[city].name} are within ${miles} miles.`;
}
pickOne('city', next => {
  city = next;
  $('venueDemo').classList.remove('waiting');
  $('miles').disabled = false;
  dots = cities[city].at.map(([x, y]) => {
    const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    dot.setAttribute('cx', x * 4);
    dot.setAttribute('cy', y * 2);
    dot.setAttribute('r', 5);
    return { dot, away: Math.hypot(x * 4 - 200, y * 2 - 100) };
  });
  $('people').replaceChildren(...dots.map(d => d.dot));
  showReach();
});
$('miles').addEventListener('input', () => {
  cancelAnimationFrame(settling);
  reach = $('miles').value * perMile;
  drawCircle(reach);
  showReach();
});

// Drag the edge of the circle. It follows your finger, and stretches a little past its limits.
let grab = null; // how far from the edge you grabbed it, so it doesn't jump
let stretch = 0;
let settling = 0;
const mapX = event => (event.clientX - $('map').getScreenCTM().e) / $('map').getScreenCTM().a;

$('handle').addEventListener('pointerdown', event => {
  cancelAnimationFrame(settling);
  $('handle').setPointerCapture(event.pointerId);
  grab = mapX(event) - (reach + stretch);
});
$('handle').addEventListener('pointermove', event => {
  if (grab === null) return;
  const wanted = mapX(event) - grab;
  reach = Math.min(largest, Math.max(smallest, wanted));
  const past = wanted - reach;
  stretch = still.matches ? 0 : (past * 22) / (40 + Math.abs(past)); // the further past, the less it gives
  drawCircle(Math.max(4, reach + stretch));
  showReach();
});
for (const type of ['pointerup', 'pointercancel']) {
  $('handle').addEventListener(type, () => {
    if (grab === null) return;
    grab = null;
    const from = stretch;
    const start = performance.now();
    settling = requestAnimationFrame(function settle(now) {
      const t = Math.max(0, now - start) / 1000 * 18;
      stretch = from * (1 + t) * Math.exp(-t); // a spring that settles without bouncing
      if (Math.abs(stretch) < 0.1) stretch = 0;
      drawCircle(Math.max(4, reach + stretch));
      if (stretch) settling = requestAnimationFrame(settle);
    });
  });
}
$('venueDemo').classList.add('waiting');
$('miles').disabled = true;
$('venueVerdict').textContent = 'Pick one to see who is nearby.';
drawCircle(reach);
