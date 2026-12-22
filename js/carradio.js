// ===== 初期化 =====
const audioA = new Audio();
const audioB = new Audio();

audioA.preload = "auto";
audioB.preload = "auto";

audioA.crossOrigin = "anonymous";
audioB.crossOrigin = "anonymous";

let current = audioA;
let nextAudio = audioB;

let started = false;
let nextTimer = null;

// ===== 設定 =====
const FADE_TIME = 3;
const MIN_PLAY_TIME = 5;
const WATCHDOG_INTERVAL = 2000;

// ===== 素材 =====
const base = "https://raw.githubusercontent.com/atamurajun-star/radio-audio/main/audio/";

const music = Array.from({ length: 18 }, (_, i) => base + `m${String(i + 1).padStart(3, "0")}.mp3`);
const voice = Array.from({ length: 22 }, (_, i) => base + `v${String(i + 1).padStart(3, "0")}.mp3`);
const radionoise = Array.from({ length: 22 }, (_, i) => base + `n${String(i + 1).padStart(3, "0")}.mp3`);
const silence = [2, 3, 4];

let state = "music";
let lastSwitchTime = Date.now();

const labels = {
  music: "broadcasting",
  voice: "..transmission..",
  noise: "~ signal ~",
  silence: "..."
};

// ===== スタートボタンの連動 =====
function startRadio() {
  if (!started) {
    if (typeof connectBgmElementToWoofer === "function") {
  connectBgmElementToWoofer(audioA);
  connectBgmElementToWoofer(audioB);
}
    playNext();
    startWatchdog();
    started = true;
  }
}

const htmlStartBtn = document.getElementById("startBtn");
if (htmlStartBtn) {
  htmlStartBtn.onclick = startRadio;
}

// ===== 次の再生を予約 =====
function scheduleNext(audio) {
  if (nextTimer) clearTimeout(nextTimer);

  const duration = audio.duration;

  if (!duration || isNaN(duration)) {
    nextTimer = setTimeout(() => scheduleNext(audio), 1000);
    return;
  }

  let nextTime = (duration - FADE_TIME) * 1000;
  nextTime = Math.max(MIN_PLAY_TIME * 1000, nextTime);

  nextTimer = setTimeout(() => {
    nextTimer = null;
    playNext();
  }, nextTime);
}

// ===== クロスフェード =====
function crossFade(from, to, duration = FADE_TIME) {
  const steps = 30;
  const interval = (duration * 1000) / steps;
  let i = 0;

  const fade = setInterval(() => {
    i++;
    const t = i / steps;

    if (from) from.volume = Math.max(0, 0.7 * (1 - Math.pow(t, 2)));
    if (to) to.volume = Math.min(0.7, 0.7 * Math.pow(t, 2));

    if (i >= steps) {
      clearInterval(fade);
      if (from) {
        from.pause();
        from.src = "";
      }
    }
  }, interval);
}

// ===== 再生メイン =====
function playNext() {
  if (nextTimer) {
    clearTimeout(nextTimer);
    nextTimer = null;
  }

  lastSwitchTime = Date.now();

  let r = Math.random();
  if (state === "music") {
    state = r < 0.6 ? "voice" : (r < 0.85 ? "noise" : "silence");
  } else if (state === "voice") {
    state = r < 0.5 ? "noise" : "music";
  } else if (state === "noise") {
    state = r < 0.5 ? "music" : "silence";
  } else {
    state = "music";
  }

  const statusEl = document.getElementById("status");
  if (statusEl) {
    statusEl.innerText = labels[state];
  }

  if (state === "silence") {
    const t = silence[Math.floor(Math.random() * silence.length)];
    crossFade(current, null, FADE_TIME);

    nextTimer = setTimeout(() => {
      nextTimer = null;
      playNext();
    }, t * 1000);
    return;
  }

  const list = state === "music" ? music : state === "voice" ? voice : radionoise;
  const file = list[Math.floor(Math.random() * list.length)];

  nextAudio.src = file;
  nextAudio.volume = 0;

  nextAudio.play().then(() => {
    crossFade(current, nextAudio, FADE_TIME);

    const temp = current;
    current = nextAudio;
    nextAudio = temp;

    if (current.readyState >= 1) {
      scheduleNext(current);
    } else {
      current.onloadedmetadata = () => scheduleNext(current);
    }

  }).catch(() => {
    nextTimer = setTimeout(playNext, 1000);
  });
}

// ===== Watchdog =====
function startWatchdog() {
  setInterval(() => {
    if (nextTimer) return;

    const elapsed = (Date.now() - lastSwitchTime) / 1000;

    if (state !== "silence" && (elapsed > 20 || current.paused)) {
      playNext();
    }
  }, WATCHDOG_INTERVAL);
}

// ===== 怪異電波の割り込み演出 =====
const ghostSignals = [
 "still drifting...",
 "Currently wandering",
 "この先　工事中...",
 "Maybe we're not there yet."
];

setInterval(()=>{
 const display = document.getElementById("signalDisplay");
 if (!display) return;

 if(Math.random() < 0.4){
   if(display.style.opacity === "1") return;

   let msg = ghostSignals[Math.floor(Math.random() * ghostSignals.length)];
   display.style.top = (15 + Math.random()*10) + "%";
   display.textContent = msg;
   display.style.opacity = 1;

   setTimeout(()=>{
      display.style.opacity = 0;
   },3000);
 }
}, 60000);

// ===== 時計 =====
setInterval(() => {
  const d = new Date();
  const timeEl = document.getElementById("time");
  if (timeEl) {
    timeEl.innerText = d.toTimeString().slice(0, 5);
  }
}, 1000);
