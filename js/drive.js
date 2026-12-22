let position = 0;
let speed = 0;
let baseMaxSpeed = 15; // 通常時の最高速度
let boostMaxSpeed = 24; // ブースト時の最高速度
let accel = 0.1;   
let decel = 0.4;
let playerX = 0;

let btnLeft, btnRight;

// ──── 状態管理・リソース変数 ────
let drive_current_screen = "TITLE"; // "TITLE" または "GAME"
let btnStart;            
let imgCarStraight, imgCarLeft, imgCarRight; 

// ──── スコア・コンボ・ハイスコア・アイテム・ブースト・演出管理変数 ────
let score = 0;
let highScore = 0;
let combo = 0;

// コンボごとの加点テーブル
const BOOST_SCORES = [100, 200, 400, 800, 1600, 3200, 6400, 20000];

// コンボごとの赤リング減点テーブル
const RED_PENALTY_SCORES = [2000, 4000, 8000, 16000, 32000, 64000, 128000, 256000];

let items = [];
let boostTimer = 0; 
let itemCounter = 0; 
let nextNegativeInterval = 10; 
let scorePopups = []; 
let hitShakeTimer = 0; 

// ──── Web Audio API（効果音専用エンジン） ────
let audioCtx = null;

function initAudioContext() {
  if (!audioCtx) {
    let AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
}

// アイテム取得音 (ピコピコ上昇音)
function playBoostSound(currentCombo) {
  if (!audioCtx) return;
  
  try {
    let osc = audioCtx.createOscillator();
    let gain = audioCtx.createGain();

    let now = audioCtx.currentTime;
    let baseFreq = 440 + Math.min(currentCombo, 8) * 80;

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, now + 0.12);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + 0.12);
  } catch (e) {
    console.warn("SE Error:", e);
  }
}

// 赤リング被弾音 (ブザー低音)
function playBadSound() {
  if (!audioCtx) return;

  try {
    let osc = audioCtx.createOscillator();
    let gain = audioCtx.createGain();

    let now = audioCtx.currentTime;

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.2);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start(now);
    osc.stop(now + 0.2);
  } catch (e) {
    console.warn("SE Error:", e);
  }
}

const GAME_W = 360;
const GAME_H = 640;

function preload() {
  imgCarStraight = loadImage('images/fpb.png');
  imgCarLeft = loadImage('images/fpl.png');
  imgCarRight = loadImage('images/fpr.png');
}

function setup() {
  createCanvas(GAME_W, GAME_H);
  frameRate(60);
  
  let savedPosition = localStorage.getItem('drive_game_position');
  if (savedPosition !== null) {
    position = parseFloat(savedPosition); 
  } else {
    position = 0; 
  }
  
  let savedHighScore = localStorage.getItem('drive_game_hiscore');
  if (savedHighScore !== null) {
    highScore = parseInt(savedHighScore, 10);
  } else {
    highScore = 0;
  }
  
  boostTimer = 0;
  items = [];
  scorePopups = [];
  score = 0;
  combo = 0;
  itemCounter = 0;
  hitShakeTimer = 0;
  nextNegativeInterval = Math.floor(random(8, 17));

  btnLeft = { x: 20, y: GAME_H - 90, w: 70, h: 70 };
  btnRight = { x: GAME_W - 90, y: GAME_H - 90, w: 70, h: 70 };
  btnStart = { x: GAME_W / 2 - 70, y: GAME_H * 0.68, w: 140, h: 50 };

  adjustCanvasSize();
}

function draw() {
  if (drive_current_screen === "TITLE") {
    drawTitleScreen();
    return; 
  }

  push();
  if (hitShakeTimer > 0) {
    hitShakeTimer--;
    let shakeX = random(-8, 8);
    let shakeY = random(-8, 8);
    translate(shakeX, shakeY);
  }

  let currentMaxSpeed = baseMaxSpeed;
  let isBoosting = false;

  // ──── ブースト・コンボ管理 ────
  if (boostTimer > 0) {
    boostTimer--;
    currentMaxSpeed = boostMaxSpeed; 
    isBoosting = true;
    
    // タイマーが0になった瞬間にコンボリセット
    if (boostTimer === 0) {
      combo = 0;
    }
  }

  let horizon = GAME_H * 0.52; 
  let roadTopY = horizon + 15;  
  let roadBottomY = GAME_H * 0.82; 

  background(0); 
  let totalKm = position * 0.0001;          
  
  let patternIndex = Math.floor(totalKm / 20) % 5; 
  let colorBlock = Math.floor(totalKm / 100);

  colorMode(HSB, 360, 100, 100);
  let h = noise(colorBlock * 13.7) * 360;
  let c = color(h, 100, 100);

  let currentR = red(c);
  let currentG = green(c);
  let currentB = blue(c);

  colorMode(RGB, 255);
  noFill();

  // 背景描画処理
  if (patternIndex === 2) {
    stroke(currentR, currentG, currentB, 120);
    strokeWeight(1);
    let gridY = horizon;
    let gridFadeY = horizon - 40; 
    
    for (let y = gridY; y > gridFadeY; y -= 4) {
      let periphery = map(y, gridY, gridFadeY, 1, 0); 
      stroke(currentR, currentG, currentB, 120 * periphery);
      line(0, y, GAME_W, y);
    }
    
    let vpX = GAME_W / 2; 
    let vpY = horizon - 20; 
    stroke(currentR, currentG, currentB, 80);
    for (let x = -GAME_W; x <= GAME_W * 2; x += 40) {
      let startX = x - playerX * 0.1;
      let xTop = map(gridFadeY, vpY, GAME_H, vpX, startX);
      let xBottom = map(gridY, vpY, GAME_H, vpX, startX);
      line(xTop, gridFadeY, xBottom, gridY);
    }

    strokeWeight(1);
    let citySpeed = position * 0.002; 
    
    for (let i = 0; i < 20; i++) {
      let bX = (i * 30 - citySpeed) % (GAME_W + 60); 
      if (bX < -60) bX += (GAME_W + 120); 

      let noiseVal = noise(Math.floor((i * 30 - citySpeed) / (GAME_W + 60)) * 10 + i);
      let bH = map(noiseVal, 0, 1, 10, 60);
      let bW = map(noiseVal, 0, 1, 10, 25);

      let shift = noise(i) * 50;
      stroke(max(0, currentR - shift), max(0, currentG - shift), max(0, currentB - shift), 200);
      rect(bX, horizon - bH, bW, bH);
      
      if (bH > 30) {
        stroke(255, 255, 255, 180); 
        if (random() > 0.5) point(bX + bW/2, horizon - bH + 10);
        if (random() > 0.5) point(bX + bW/2, horizon - bH + 20);
      }
    }
    strokeWeight(1);
  }
  else if (patternIndex === 1) {
    stroke(currentR, currentG, currentB, 180);
    for (let i = 0; i < GAME_W; i += 16) {
      let h = noise(i * 0.05 + position * 0.001) * 60;
      line(i, horizon, i, horizon - h);
    }

    let k = position * 0.0005; 
    let sinc = (k === 0) ? 1.0 : sin(PI * k) / (PI * k);
    let f = map(sinc, -0.3, 1, 5, 120);

    for (let i = 0; i < 70; i++) {
      let t = k * 2 + i * 0.05;
      let r = currentR + 30 * sin(t);
      let g = currentG + 30 * sin(t + 2);
      let b = currentB;
      stroke(r, g, b, 180);

      let x = random(GAME_W);
      let y = random(horizon);
      let d = random(f);
      line(x, y, x + d, y - d * 2);
    }
  }
  else if (patternIndex === 0) {
    stroke(currentR, currentG, currentB, 180);
    strokeWeight(1.5);
    for (let i = 0; i < GAME_W; i += 8) {
      let wave1 = sin(i * 0.02 + position * 0.005) * 30;
      let wave2 = cos(i * 0.01 - position * 0.002) * 20;
      line(i, horizon - 40 + wave1, i, horizon + wave2);
    }
    strokeWeight(1);
  } 
  else if (patternIndex === 3) {
    stroke(currentR, currentG, currentB, 220);
    strokeWeight(1.5);
    beginShape();
    for (let i = 0; i <= GAME_W; i += 20) {
      let y = horizon - 10 - noise(i * 0.01 + position * 0.0005) * 50;
      vertex(i, y);
    }
    endShape();
    strokeWeight(1);
  } 
  else if (patternIndex === 4) {
    let t = position * 0.0006;

    for (let r = 10; r < 180; r += 8) {
      stroke(currentR, currentG, currentB, 160);
      beginShape();
      for (let a = 0; a < TWO_PI; a += 0.15) {
        let n = noise(cos(a) * 1.5 + t, sin(a) * 1.5 + r * 0.02);
        let rr = r + (n - 0.5) * 40;
        let ang = a + t * 2 + r * 0.02;
        let x = GAME_W / 2 + cos(ang) * rr;
        let y = horizon - 80 + sin(ang) * rr * 0.45;
        vertex(x, y);
      }
      endShape(CLOSE);
    }

    for (let y = 0; y < horizon; y += 5) {
      stroke(currentR, currentG, currentB, 120);
      beginShape();
      for (let x = 0; x < GAME_W; x += 8) {
        let n = noise(x * 0.01, y * 0.02, position * 0.0005);
        let yy = y + sin(x * 0.03 + position * 0.003) * 20 + (n - 0.5) * 30;
        vertex(x, yy);
      }
      endShape();
    }
  }
  // ──── ブースト限定ビジュアライザー ────
if (isBoosting) {
  push();

let bassPulse = noise(frameCount * 0.08);

if (bassPulse > 0.7) {
  let bassAlpha = map(bassPulse, 0.7, 1.0, 0, 80);

  fill(255, 0, 120, bassAlpha);
  noStroke();
  rect(0, 0, GAME_W, GAME_H);
}
 
    let sidePulse = sin(frameCount * 0.4) * 10;
    fill(0, 255, 255, 80);
    noStroke();
    rect(0, 0, 4 + sidePulse, GAME_H);
    rect(GAME_W - (4 + sidePulse), 0, 4 + sidePulse, GAME_H);

  let midSpeed = 8 + speed * 0.8;

  strokeWeight(1);
  
  for (let i = 0; i < 18; i++) {

    // 左右対称のライン
    let side = i % 2 === 0 ? -1 : 1;

    // ランダムではなく時間で流す
    let offset = (frameCount * midSpeed * (1 + i * 0.08)) % GAME_W;

    let y = horizon + 20 + (i * 13);

    // 中央に近づくほど短くなる
    let lineLength = 15 + noise(i * 10, frameCount * 0.03) * 70;

    let startX;

    if (side < 0) {
      startX = offset - GAME_W;
    } else {
      startX = GAME_W - offset;
    }

    let centerPull = map(
      abs(startX - GAME_W / 2),
      0,
      GAME_W / 2,
      0.2,
      1
    );

    let alpha = 40 + centerPull * 100;

    stroke(0, 255, 230, alpha);

    if (side < 0) {
      line(
        startX,
        y,
        startX + lineLength,
        y
      );
    } else {
      line(
        startX,
        y,
        startX - lineLength,
        y
      );
    }
  }

  let scanY =
    horizon +
    ((frameCount * 6) % 180);

  stroke(255, 255, 255, 70);
  line(
    GAME_W * 0.15,
    scanY,
    GAME_W * 0.85,
    scanY
  );


  pop();
}



  // コース＆スピード計算
  let baseId = position * 0.00005;  
  let detailId = position * 0.0004; 
  let curveIntensity = ((noise(baseId) - 0.5) * 300) + ((noise(detailId + 100) - 0.5) * 100); 

  let roadCenterAtBottom = GAME_W / 2 - playerX + curveIntensity;
  let roadWidthAtBottom = GAME_W * 1.2; 
  let margin = 60; 

  let isCourseOut = false;
  if (GAME_W / 2 < roadCenterAtBottom - roadWidthAtBottom / 2 - margin || 
      GAME_W / 2 > roadCenterAtBottom + roadWidthAtBottom / 2 + margin) {
    isCourseOut = true;
  }

  if (isCourseOut) {
    speed -= decel;
    if (speed < 3) speed = 3;
  } else {
    let currentAccel = isBoosting ? accel * 2.0 : accel;
    speed += currentAccel;
    
    if (speed > currentMaxSpeed) {
      speed = max(currentMaxSpeed, speed - 0.5);
    }
  }
  playerX -= (curveIntensity * 0.04) * (speed / baseMaxSpeed);

  // 道路描画
  for (let y = roadBottomY; y > roadTopY; y -= 2) { 
    let pFactor = (y - horizon) / (roadBottomY - horizon); 
    let p2 = (pow(pFactor, 2.0) * 0.3) + (pow(pFactor, 0.5) * 0.7); 
    let roadWidth = roadWidthAtBottom * p2; 
    let futureZ = position + (1 - pFactor) * 450; 
    let dynamicCurve = ((noise(futureZ * 0.00005) - 0.5) * 400) + ((noise((futureZ * 0.0004) + 100) - 0.5) * 100);
    let centerX = GAME_W / 2 - (playerX * p2) + (dynamicCurve * pow(1 - pFactor, 1.5));
    let shake = (isCourseOut && speed > 3) ? random(-1, 1) : 0;

    let camZ = position + (1 / (pFactor + 0.1)) * 100;
    let isSegmentA = Math.floor(camZ / 40) % 2 === 0;

    stroke(0, 255, 255); 
    noFill();
    
    if (isSegmentA) {
      line(centerX - roadWidth / 2 + shake, y, centerX - roadWidth / 2 + 5 + shake, y);
      line(centerX + roadWidth / 2 - 5 + shake, y, centerX + roadWidth / 2 + shake, y);
      line(centerX - 1 * p2 + shake, y, centerX + 1 * p2 + shake, y);
    }
  }

  stroke(0, 255, 255, 100);
  line(0, roadTopY, GAME_W, roadTopY);

  // アイテム生成
  if (items.length < 1) { 
    itemCounter++;
    
    let isNegative = false;
    if (itemCounter >= nextNegativeInterval) {
      isNegative = true;
      itemCounter = 0;
      
      if (isBoosting) {
        nextNegativeInterval = Math.floor(random(4, 9));  
      } else {
        nextNegativeInterval = Math.floor(random(8, 17)); 
      }
    }

    items.push({
      z: position + random(600, 1600),
      laneOffset: random(-190, 190),
      itemSpeed: 6,
      type: isNegative ? 'BAD' : 'BOOST',
      collected: false
    });
  }

  let carY = roadBottomY - 75;

  // アイテム処理
  for (let i = items.length - 1; i >= 0; i--) {
    let item = items[i];
    item.z += item.itemSpeed; 

    let relZ = item.z - position;

    if (relZ < -100 || relZ > 2000) {
      items.splice(i, 1);
      continue;
    }

    if (relZ > 0 && relZ < 1500) {
      let p = 100 / relZ; 
      let p2 = (pow(p, 2.0) * 0.3) + (pow(p, 0.5) * 0.7);
      let itemY = map(p, 0, 1, roadTopY, roadBottomY);
      
      let dynamicCurve = ((noise(item.z * 0.00005) - 0.5) * 400) + ((noise((item.z * 0.0004) + 100) - 0.5) * 100);
      let itemX = GAME_W / 2 - (playerX * p2) + (dynamicCurve * pow(1 - p, 1.5)) + (item.laneOffset * p2);

      // 当たり判定
      if (relZ < 120 && !item.collected) {
        let xDistance = abs(itemX - (GAME_W / 2));
        
        if (xDistance < 70) {
          item.collected = true;
          
          if (item.type === 'BOOST') {
            boostTimer = 180; 
            combo++;
            
            let scoreIndex = Math.min(combo - 1, BOOST_SCORES.length - 1);
            let addScore = BOOST_SCORES[scoreIndex];
            score += addScore;

            if (score > highScore) {
              highScore = score;
              localStorage.setItem('drive_game_hiscore', highScore);
            }

            playBoostSound(combo);
            
            scorePopups.push({
              text: combo > 1 ? `COMBO x${combo} +${addScore}` : `+${addScore}`,
              color: color(255, 220, 0),
              x: GAME_W / 2,
              y: carY - 20,
              life: 60
            });

          } else if (item.type === 'BAD') {
            let penaltyIndex = Math.min(combo, RED_PENALTY_SCORES.length - 1);
            let penaltyScore = RED_PENALTY_SCORES[penaltyIndex];
            
            score = max(0, score - penaltyScore); 
            combo = 0; 
            hitShakeTimer = 12;

            playBadSound();

            scorePopups.push({
              text: `-${penaltyScore}`,
              color: color(255, 30, 30),
              x: GAME_W / 2,
              y: carY - 20,
              life: 60
            });
          }

          items.splice(i, 1);
          continue;
        }
      }

      if (itemY > roadTopY && itemY < roadBottomY) {
        let size = max(3, 40 * pow(p2, 1.5));

        push();
        translate(itemX, itemY - size * 0.8);
        noFill();

        if (item.type === 'BOOST') {
          stroke(255, 220, 0);
          strokeWeight(2);
          ellipse(0, 0, size, size * 0.8);
          stroke(255, 255, 150, 150);
          strokeWeight(1);
          ellipse(0, 0, size * 0.6, size * 0.48);
        } else {
          stroke(255, 30, 30);
          strokeWeight(2.5);
          ellipse(0, 0, size, size * 0.8);
          stroke(255, 100, 100, 180);
          strokeWeight(1);
          ellipse(0, 0, size * 0.6, size * 0.48);
        }
        pop();
      }
    }
  }
  strokeWeight(1);

  let moveDirection = checkControls(baseMaxSpeed);

  let carShake = (isCourseOut && speed > 3) ? random(-1, 1) : 0;

  let currentImg;
  if (moveDirection === "LEFT") {
    currentImg = imgCarLeft;
  } else if (moveDirection === "RIGHT") {
    currentImg = imgCarRight;
  } else {
    currentImg = imgCarStraight;
  }

  let displayH = 72; 
  let displayW = 80; 

  if (currentImg && currentImg.width > 0 && currentImg.height > 0) {
    displayW = (currentImg.width / currentImg.height) * displayH; 
  }

  let carX = GAME_W / 2 - displayW / 2;
  if (currentImg) {
    image(currentImg, carX + carShake, carY, displayW, displayH);
  }

  for (let i = scorePopups.length - 1; i >= 0; i--) {
    let pPopup = scorePopups[i];
    pPopup.life--;

    let progress = 1 - (pPopup.life / 60);
    let textSizeVal = map(progress, 0, 1, 16, 26);
    let alphaVal = map(progress, 0.6, 1.0, 255, 0, true);

    push();
    textAlign(CENTER, CENTER);
    textSize(textSizeVal);
    textStyle(BOLD);
    
    let c = pPopup.color;
    fill(red(c), green(c), blue(c), alphaVal);
    noStroke();
    
    text(pPopup.text, pPopup.x, pPopup.y - progress * 15);
    pop();

    if (pPopup.life <= 0) {
      scorePopups.splice(i, 1);
    }
  }

  if (hitShakeTimer > 0) {
    fill(255, 0, 0, map(hitShakeTimer, 0, 12, 0, 120));
    noStroke();
    rect(0, 0, GAME_W, GAME_H);
  }

  if (isCourseOut) {
    fill(0, 255, 255, 150);
    textSize(14);
    textAlign(CENTER, CENTER);
    text("SYSTEM ALERT: TRACK OUT", GAME_W / 2, GAME_H * 0.2);
  }

  stroke(0, 255, 255, 50);
  noFill();
  rect(btnLeft.x, btnLeft.y, btnLeft.w, btnLeft.h, 4);
  rect(btnRight.x, btnRight.y, btnRight.w, btnRight.h, 4);
  
  fill(0, 255, 255, 100);
  noStroke();
  textSize(20);
  textAlign(CENTER, CENTER);
  text("◀", btnLeft.x + btnLeft.w / 2, btnLeft.y + btnLeft.h / 2);
  text("▶", btnRight.x + btnRight.w / 2, btnRight.y + btnRight.h / 2);

  let meterY = btnLeft.y + btnLeft.h / 2; 
  textSize(12);
  textAlign(CENTER, CENTER);
  fill(0, 255, 255, 200); 

  let baseSpeedVal = Math.floor(speed * 10);
  let speedShake = (speed > 0) ? Math.floor(random(-2, 3)) : 0; 
  let displaySpeed = max(0, baseSpeedVal + speedShake);
  
  let speedText = `SPD: ${displaySpeed} km/h | ODO: ${totalKm.toFixed(1)} km`;
  text(speedText, GAME_W / 2, meterY);

  textAlign(CENTER, TOP);
  textSize(16);
  if (isBoosting) {
    fill(255, 220, 0, 230);
  } else {
    fill(0, 255, 230, 230);
  }
  noStroke();
  
  let comboText = combo > 1 ? ` (COMBO x${combo})` : '';
  text(`SCORE: ${score}${comboText}`, GAME_W / 2, 12);

  position += speed;
  localStorage.setItem('drive_game_position', position);

  pop(); 
}

function drawTitleScreen() {
  background(0); 
  stroke(0, 130, 130, 40);
  noFill();
  for (let i = 0; i < GAME_W; i += 12) {
    let w = sin(i * 0.02 + millis() * 0.001) * 15;
    line(i, GAME_H * 0.4, i, GAME_H * 0.4 + w);
  }

  textAlign(CENTER, CENTER);
  noStroke();
  fill(0, 255, 255, 230);
  textSize(28);
  text("BOUNDARY DRIVE", GAME_W / 2, GAME_H * 0.32);
  
  textSize(14);
  fill(0, 255, 255, 120);
  let savedDist = (position * 0.0001).toFixed(1);
  text(`TOTAL DISTANCE: ${savedDist} km`, GAME_W / 2, GAME_H * 0.42);

  text(`HI-SCORE: ${highScore} pts`, GAME_W / 2, GAME_H * 0.48);

  stroke(0, 255, 255, 100);
  noFill();
  if (mouseX > btnStart.x && mouseX < btnStart.x + btnStart.w &&
      mouseY > btnStart.y && mouseY < btnStart.y + btnStart.h) {
    fill(0, 255, 255, 30);
  }
  rect(btnStart.x, btnStart.y, btnStart.w, btnStart.h, 4);

  noStroke();
  fill(0, 255, 255, 200);
  textSize(20);
  text("GO!", btnStart.x + btnStart.w / 2, btnStart.y + btnStart.h / 2);
}

function mousePressed() {
  initAudioContext();

  if (drive_current_screen === "TITLE") {
    if (mouseX > btnStart.x && mouseX < btnStart.x + btnStart.w &&
        mouseY > btnStart.y && mouseY < btnStart.y + btnStart.h) {
      
      drive_current_screen = "GAME";
      
      // ラジオのスタート処理
      if (typeof startRadio === "function") {
        startRadio();
      }
    }
  }
}

function checkControls(maxSpd) {
  let turnSpeed = 6 * (speed / maxSpd);
  let direction = "STRAIGHT";

  if (keyIsDown(LEFT_ARROW)) {
    playerX -= turnSpeed;
    direction = "LEFT";
  }
  if (keyIsDown(RIGHT_ARROW)) {
    playerX += turnSpeed;
    direction = "RIGHT";
  }

  if (mouseIsPressed || touches.length > 0) {
    if (mouseX < GAME_W / 2) {
      playerX -= turnSpeed;
      direction = "LEFT";
    }
    if (mouseX > GAME_W / 2) {
      playerX += turnSpeed;
      direction = "RIGHT";
    }
  }
  return direction;
}

function adjustCanvasSize() {
  let canvas = document.getElementById('defaultCanvas0');
  if (canvas) {
    canvas.style.position = 'fixed';
    canvas.style.top = '50%';
    canvas.style.left = '50%';
    canvas.style.transform = 'translate(-50%, -50%)';
    canvas.style.width = 'auto';
     canvas.style.height = '100%';
    canvas.style.maxHeight = '100vh';
    canvas.style.maxWidth = '100vw';
    canvas.style.aspectRatio = `${GAME_W} / ${GAME_H}`;
    canvas.style.boxShadow = '0 0 20px rgba(0,0,0,0.5)';
  }
}

function windowResized() {
  adjustCanvasSize();
}
