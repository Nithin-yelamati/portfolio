import { drawMuggu } from "./muggu.js";

const $ = id => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = ms => new Promise(done => setTimeout(done, calm ? 0 : ms));

/** Run something once, the first time an element is properly on screen. */
function whenSeen(element, action) {
  const watcher = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    watcher.disconnect();
    action();
  }, { threshold: 0.5 });
  watcher.observe(element);
}

// ---------- The circuit trace that follows you down the page ----------

const main = document.querySelector("main");
const [base, live] = document.querySelectorAll(".trace path");
const padGroup = document.querySelector(".trace-pads");
let pads = [];
let length = 0;

function layTrace() {
  const gutter = parseFloat(getComputedStyle(main).paddingLeft);
  const top = main.getBoundingClientRect().top;
  const near = gutter * 0.66;
  const far = gutter * 0.3;
  const bend = near - far;
  const stops = [...document.querySelectorAll("[data-pad]")].map(el => {
    const box = el.getBoundingClientRect();
    const line = parseFloat(getComputedStyle(el).lineHeight) || box.height;
    return box.top - top + line / 2;
  });

  // Traces on a real board run straight and turn at 45 degrees.
  let d = `M${near} 0`;
  stops.forEach((y, i) => {
    d += `V${y}`;
    const next = stops[i + 1];
    if (next && next - y > bend * 2 + 90) d += `V${y + 40}l${-bend} ${bend}V${next - 40 - bend}l${bend} ${bend}`;
  });
  base.setAttribute("d", d);
  live.setAttribute("d", d);
  length = live.getTotalLength();
  live.style.strokeDasharray = length;
  padGroup.innerHTML = stops.map(y => `<circle cx="${near}" cy="${y}" r="${gutter > 60 ? 9 : 7}"/>`).join("");
  pads = [...padGroup.children].map((el, i) => ({ el, y: stops[i] }));
  drawTrace();
}

function drawTrace() {
  const reach = innerHeight * 0.62 - main.getBoundingClientRect().top;
  const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  let low = 0;
  let high = length;
  // Find how much of the line lies above the reading position.
  for (let i = 0; i < 14; i++) {
    const middle = (low + high) / 2;
    if (live.getPointAtLength(middle).y < reach) low = middle; else high = middle;
  }
  live.style.strokeDashoffset = atEnd ? 0 : length - (reach > 0 ? low : 0);
  pads.forEach(pad => pad.el.classList.toggle("on", atEnd || pad.y <= reach));
}

let queued = false;
addEventListener("scroll", () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; drawTrace(); });
}, { passive: true });
new ResizeObserver(layTrace).observe(main);
document.fonts?.ready.then(layTrace);

// ---------- Pariksha: the review plays out ----------

const review = $("review");
let reviewRun = 0;

async function playReview() {
  const run = ++reviewRun;
  const steps = review.querySelectorAll("[data-step]");
  review.classList.remove("judged");
  steps.forEach(step => step.classList.remove("in"));
  review.classList.add("running");
  for (const step of steps) {
    await wait(750);
    if (run !== reviewRun) return;
    step.classList.add("in");
  }
  await wait(350);
  if (run === reviewRun) review.classList.add("judged");
}
$("runReview").addEventListener("click", playReview);
if (!calm) whenSeen(review, playReview);

// ---------- ZENTRA: the phone controls the PC ----------

const bars = [...document.querySelectorAll(".bars i")];
const dot = document.querySelector(".link circle");
let playing = false;
let beat = null;

function moveBars() {
  const volume = $("volume").value / 100;
  bars.forEach(bar => {
    const level = playing ? volume * (0.35 + Math.random() * 0.65) : 0;
    bar.style.transform = `scaleY(${Math.max(level, 0.05)})`;
  });
}

function send() {
  if (!calm) dot.animate(
    [{ transform: "translateX(0)", opacity: 1 }, { transform: "translateX(60px)", opacity: 1 }],
    { duration: 240, easing: "ease-out" }
  );
  $("pcState").textContent = playing ? "Playing" : "Paused";
  $("pcVolume").textContent = $("volume").value;
  moveBars();
}

$("volume").addEventListener("input", send);
$("play").addEventListener("click", () => {
  playing = !playing;
  $("play").textContent = playing ? "Pause" : "Play";
  $("play").setAttribute("aria-pressed", playing);
  clearInterval(beat);
  if (playing && !calm) beat = setInterval(moveBars, 170);
  send();
});

// ---------- AI Agent: the coordinator picks an agent, and it answers ----------

const ANSWERS = {
  call: ["Communication agent", "Calling now. I'll ask when he can come.", "He says 5 this evening. Shall I put it in your calendar?"],
  file: ["Laptop agent", "Looking through your files.", "Found resume.pdf in Documents. Opening it."],
  remind: ["Daily agent", "Done. I'll remind you at 6.", "I'll do it even if I'm switched off."]
};
const wave = $("wave");
const pen = wave.getContext("2d");
let energy = 0;
let target = 0;
let frame = null;
let asked = 0;

function paintWave(time) {
  energy += (target - energy) * 0.08;
  pen.clearRect(0, 0, wave.width, wave.height);
  pen.strokeStyle = "#f0a060";
  pen.lineWidth = 4;
  pen.beginPath();
  for (let x = 0; x <= wave.width; x += 4) {
    const edge = Math.sin(Math.PI * x / wave.width);
    const y = 60 + edge * energy * 46 * Math.sin(x * 0.045 + time * 0.009) * Math.sin(x * 0.013 - time * 0.004);
    x ? pen.lineTo(x, y) : pen.moveTo(x, y);
  }
  pen.stroke();
  frame = target || energy > 0.01 ? requestAnimationFrame(paintWave) : null;
}
paintWave(0);

document.querySelector(".asks").addEventListener("click", async event => {
  const button = event.target.closest("[data-ask]");
  if (!button) return;
  const turn = ++asked;
  const name = document.createElement("b");
  const [agent, ...sentences] = ANSWERS[button.dataset.ask];
  name.textContent = `${agent}: `;
  const line = document.createTextNode("");
  $("said").replaceChildren(name, line);
  target = calm ? 0 : 1;
  frame ??= requestAnimationFrame(paintWave);
  for (const [i, sentence] of sentences.entries()) {
    if (i) await wait(1100);
    if (turn !== asked) return;
    line.data += (i ? " " : "") + sentence;
  }
  await wait(1200);
  if (turn === asked) target = 0;
});

// ---------- Coding Lab: progress as a muggu ----------

function showProgress(solved) {
  $("solvedCount").textContent = solved;
  drawMuggu($("labMuggu"), { size: 3, pattern: 10, filled: solved / 90 });
}
$("solved").addEventListener("input", event => showProgress(Number(event.target.value)));
showProgress(Number($("solved").value));

// ---------- Contact ----------

$("copyEmail").addEventListener("click", async event => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(document.querySelector(".email").textContent);
    button.textContent = "Copied";
  } catch {
    getSelection().selectAllChildren(document.querySelector(".email"));
    button.textContent = "Selected";
  }
  setTimeout(() => { button.textContent = "Copy"; }, 1800);
});
