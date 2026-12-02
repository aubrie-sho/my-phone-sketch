// Grabs every HTML element the script needs to read or control
const fileInput = document.getElementById('fileInput');
const takeBtn = document.getElementById('takeBtn');
const doneBtn = document.getElementById('doneBtn');
const addBtn = document.getElementById('addBtn');
const slider = document.getElementById('slider');
const sliderWrap = document.getElementById('sliderWrap');
const rotateBtn = document.getElementById('rotateBtn');
const buttonsRow = document.getElementById('buttons');
const canvas = document.getElementById('drawing');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const controls = document.getElementById('controls');
const mapBtn = document.getElementById('mapBtn');
const backBtn = document.getElementById('backBtn');

//PHOTO SIZE LIMIT
// maximum photo dimension in pixels, larger photos are shrunk
const MAX_SIZE = 1400; 
let sourceData = null; 


//APP MODE
// tracks the current screen: 'start', 'editing', 'floating', or 'map'
let mode = 'start';

//COLOR PICKER STATE
// The popup for choosing a marker color and the color the 
//next photo is scanned for
const colorPicker = document.getElementById('colorPicker');
let chosenColor = 'red'; 

//WIPE
// When true, the next loaded photo clears all existing drawings first.
let wipeOnLoad = false; 

//PHOTO ROTATION MEMORY
//Number of 90 degree clockwise turns photos need to look upright
let photoTurns = 0;
try { photoTurns = parseInt(localStorage.getItem('photoTurns'), 10) || 0; } catch (e) {}





// ** BUTTONS **  // 

//TAKE/RETAKE BUTTON
// Opens camera
takeBtn.addEventListener('click', () => {
  wipeOnLoad = (mode === 'floating');
  fileInput.click();
});

//ADD BUTTON
// shows the color picker so the user says which marker color
// they drew in
addBtn.addEventListener('click', () => {
  colorPicker.hidden = false;
});

// MAP BUTTON
// switches to a zoomed-out map view when drawings are floating
mapBtn.addEventListener('click', () => {
  if (mode === 'floating') enterMapMode();
});

// BACK BUTTON
// Leaves the map view and returns to normal gallery
backBtn.addEventListener('click', enterFloatMode);

//COLOR CHOICE
//Saves the picked color, hides the picker and opens camera
colorPicker.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-color]');
  if (!btn) return;
  chosenColor = btn.dataset.color;
  colorPicker.hidden = true;
  wipeOnLoad = false;
  fileInput.click(); 
});

//DONE BUTTON
// turns the edited photo into a floating creature
doneBtn.addEventListener('click', addCreature);

//SENSITIVITY SLIDER
// Re-runs background removal whenever slider moves
slider.addEventListener('input', removeBackground);





// ** MODES**  // 

// EDIT MODE
// SHows the photo-editing controls and hides background tools
function enterEditMode() {
  mode = 'editing';
  canvas.style.display = 'block';
  takeBtn.hidden = false;
  rotateBtn.hidden = false;
  sliderWrap.style.display = 'block';
  doneBtn.hidden = false;
  addBtn.hidden = true;
  takeBtn.textContent = '🔄 Retake';
  tools.hidden = true;
  mapBtn.hidden = true;
  backBtn.hidden = true;
}

// FLOAT MODE
// Shows the playspace where drawings waddle, with tools and the add button
function enterFloatMode() {
  mode = 'floating';
  canvas.style.display = 'none';
  sliderWrap.style.display = 'none';
  doneBtn.hidden = true;
  addBtn.hidden = false;
  backBtn.hidden = true;
  rotateBtn.hidden = true;
  takeBtn.hidden = true;
  tools.hidden = false;
  mapBtn.hidden = false;
  applyCamera(); 
}

//MAP MODE
// Shrinks the whole world to fit the screen and only shows the back button
function enterMapMode() {
  mode = 'map';
  addBtn.hidden = true;
  backBtn.hidden = false;
  mapBtn.hidden = true;
  tools.hidden = true;
  applyCamera();
}




// ** TAKING THE PHOTO **  // 

//ROTATE PHOTO ONCE
// Turns the current photo 90 degrees without redoing background removal
// This had to be made because technically, the phone is vertical and not 
//horizontal, so I had to rotate the photo to be rightside up when landscape.
function rotateSourceOnce() {
  const tmp = document.createElement('canvas');
  tmp.width = sourceData.width;
  tmp.height = sourceData.height;
  tmp.getContext('2d').putImageData(sourceData, 0, 0);

  canvas.width = tmp.height;
  canvas.height = tmp.width;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.translate(canvas.width, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(tmp, 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  sourceData = ctx.getImageData(0, 0, canvas.width, canvas.height);
}

//ROTATE BUTTON
// Rotates the photo, remembers turn count for next time
rotateBtn.addEventListener('click', () => {
  if (!sourceData) return;
  rotateSourceOnce();
  photoTurns = (photoTurns + 1) % 4;
  try { localStorage.setItem('photoTurns', photoTurns); } catch (e) {}
  removeBackground();
});


// PHOTO LOADING
// Reads the current photo, scales it down, starts editing
fileInput.addEventListener('change', () => {
  const file = fileInput.files[0];
  if (!file) return;

  setTimeout(applyOrientation, 300); 
  const url = URL.createObjectURL(file);
  const img = new Image();

  img.onload = () => {

    if (wipeOnLoad) wipeCreatures();
    wipeOnLoad = false;

    const scale = Math.min(1, MAX_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    sourceData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < photoTurns; i++) rotateSourceOnce();
    URL.revokeObjectURL(url);

    enterEditMode();
    removeBackground();
  };

  img.onerror = () => {
    alert('Could not load that photo, try again');
  };

  img.src = url;
  fileInput.value = ''; 
});






// ** REMOVING THE WHITE PAPER **  // 

// INK COLOR RANGES
// Hue ranges (0-360 on the color wheel) for each marker color: 
const INK_HUES = {
  red:    { center: 0,   full: 25, end: 50 },
  green:  { center: 135, full: 40, end: 70 },
  blue:   { center: 215, full: 25, end: 50 },
  purple: { center: 275, full: 25, end: 50 }
};

//INK BOOST
// Power applied to colors so a paler sketch gets deeper and still shown
const INK_BOOST = 1.5; 

// HUE CALCULATION
// converts normal RBG values into a hue angle between 0 and 360
function hueOf(r, g, b, max, d) {
  let h;
  if (max === r)      h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else                h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

// HUE DISTANCE
// Shortest distance between two hues
function hueDist(h, center) {
  const d = Math.abs(h - center);
  return d > 180 ? 360 - d : d;
}

//HUE WEIGHT
// Returns 1 inside a full range, 0 outside the end rage, and a fade in betweem
function hueWeight(h, spec) {
  const dist = hueDist(h, spec.center);
  if (dist <= spec.full) return 1;
  if (dist >= spec.end) return 0;
  return (spec.end - dist) / (spec.end - spec.full);
}

//NEAREST INK
// Finds which of the four ink colors a given hue is closest to
function nearestInk(h) {
  let best = null, bestD = 999;
  for (const name in INK_HUES) {
    const d = hueDist(h, INK_HUES[name].center);
    if (d < bestD) { bestD = d; best = name; }
  }
  return best;
}

//PERCENTILE
// Reads a histogram and returns the value below where a fraction
// of pixels fall
function percentile(hist, total, frac) {
  let c = 0;
  for (let v = 0; v < 256; v++) {
    c += hist[v];
    if (c >= total * frac) return v;
  }
  return 255;
}

//REMOVE BACKGROUND
//Makes the paper transparent and keeps only pixels matching the chosen
// ink color
function removeBackground() {
  if (!sourceData) return;

  const src = sourceData.data;
  const out = ctx.createImageData(sourceData.width, sourceData.height);
  const dst = out.data;
  const pixelCount = src.length / 4;
  const s = slider.value / 100; 

  // 1. Find the paper's color in each channel (90th percentile)
  const hr = new Uint32Array(256), hg = new Uint32Array(256), hb = new Uint32Array(256);
  for (let i = 0; i < src.length; i += 4) {
    hr[src[i]]++; hg[src[i + 1]]++; hb[src[i + 2]]++;
  }
  const pr = Math.max(percentile(hr, pixelCount, 0.9), 1);
  const pg = Math.max(percentile(hg, pixelCount, 0.9), 1);
  const pb = Math.max(percentile(hb, pixelCount, 0.9), 1);

  // 2. How colorful (0-1) a pixel must be to count. Slider lowers it.
  const lo = 0.20 - 0.17 * s;
  const hi = lo + 0.12;
  const spec = INK_HUES[chosenColor];

  for (let i = 0; i < src.length; i += 4) {
    // Divide out the paper color so the paper becomes neutral white
    const r = Math.min(1, src[i] / pr);
    const g = Math.min(1, src[i + 1] / pg);
    const b = Math.min(1, src[i + 2] / pb);
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);

    let alpha = 0;
    if (d > lo) {
      const hue = hueOf(r, g, b, max, d);
      if (nearestInk(hue) === chosenColor) {
        alpha = Math.min(1, (d - lo) / (hi - lo)) * hueWeight(hue, spec);
      }
    }

    // Deepen the color a little so pale pencil stays visible
    dst[i]     = 255 * Math.pow(r, INK_BOOST);
    dst[i + 1] = 255 * Math.pow(g, INK_BOOST);
    dst[i + 2] = 255 * Math.pow(b, INK_BOOST);
    dst[i + 3] = alpha * 255;
  }

  ctx.putImageData(out, 0, 0);
}







// ** THE MAIN ELEMENTS/SETTINGS **  // 

//The touch layer, the scrollable world, and the settings for its size and background
const touchLayer = document.getElementById('touchLayer');

const world = document.getElementById('world');
const WORLD_SCALE = 3;      
const BACKGROUND_SRC = 'background.png?v=2';
let bgAspect = 0;          
world.style.backgroundImage = `url('${BACKGROUND_SRC}')`;
const PAN_THRESHOLD = 10;  
const HOLD_MS = 150;       


// WORLD SIZE AND CAMERA
let worldW = 0, worldH = 0;
let camX = 0, camY = 0;   





// ** KEEPING THE LAYOUT SIDEWAYS  **  // 

//FORCED LANDSCAPE
// If the phone reports portraits, the whole page is rotated 90 degrees
const ROTATE_DIR = 'cw';
let rotated = false;

//LAYOUT SIZE
// Screen width and height, swapped when the page is rotateed
function layoutW() { return rotated ? window.innerHeight : window.innerWidth; }
function layoutH() { return rotated ? window.innerWidth : window.innerHeight; }

//TOUCH TO LAYOUT
//Converts a screen touch position into layout coordinates
function toLayout(cx, cy) {
  if (!rotated) return { x: cx, y: cy };
  if (ROTATE_DIR === 'cw') return { x: cy, y: window.innerWidth - cx };
  return { x: window.innerHeight - cy, y: cx };
}

// BUTTON ROW TOP
// Y position of the top of the button row in layout coordinates
function buttonsTop() {
  const pb = parseFloat(getComputedStyle(controls).paddingBottom) || 0;
  return layoutH() - pb - buttonsRow.offsetHeight;
}

// APPLY ORIENTATION
// Rotates the page when the device is in portrait and resizes the world to match
function applyOrientation() {
  rotated = window.innerHeight > window.innerWidth;
  const b = document.body;
  b.classList.toggle('rotated', rotated);
  if (rotated) {
    b.style.width = window.innerHeight + 'px';
    b.style.height = window.innerWidth + 'px';
    b.style.transform = ROTATE_DIR === 'cw'
      ? `translateX(${window.innerWidth}px) rotate(90deg)`
      : `translateY(${window.innerHeight}px) rotate(-90deg)`;
  } else {
    b.style.width = b.style.height = b.style.transform = '';
  }
  sizeWorld();
}

//CLAMP CAMERA
// Keeps the camera inside the edges of the world
function clampCamera() {
  camX = Math.min(Math.max(0, camX), Math.max(0, worldW - layoutW()));
  camY = Math.min(Math.max(0, camY), Math.max(0, worldH - layoutH()));
}

//APPLY CAMERA
// Moves the world to match the camera or scales it to fit the screen in map mode
function applyCamera() {
  world.style.transformOrigin = '0 0';
  if (mode === 'map') {
    const s = Math.min(layoutW() / worldW, layoutH() / worldH);
    const ox = (layoutW() - worldW * s) / 2;
    const oy = (layoutH() - worldH * s) / 2;
    world.style.transform = `translate(${ox}px, ${oy}px) scale(${s})`;
  } else {
    world.style.transform = `translate(${-camX}px, ${-camY}px)`;
  }
}

// SIZE WORLD
// Sets the world's width and height from the background image
function sizeWorld() {
  const aspect = bgAspect || (layoutW() / layoutH()); 
  worldH = layoutH() * WORLD_SCALE;
  worldW = worldH * aspect;
  if (worldW < layoutW()) {   
    worldW = layoutW();
    worldH = worldW / aspect;
  }
  world.style.width = worldW + 'px';
  world.style.height = worldH + 'px';
  clampCamera();
  applyCamera();
}

//INITIAL WORLD SETUP
// Sizes the world, applies orientation and centers the camera at startup
sizeWorld();
applyOrientation();
camX = (worldW - layoutW()) / 2;
camY = (worldH - layoutH()) / 2;
applyCamera();

//RESIZE LISTENERS
// Re-checks the orientation whenever the window changes or the page becomes visible
window.addEventListener('resize', applyOrientation);
window.addEventListener('orientationchange', () => setTimeout(applyOrientation, 200));
window.addEventListener('pageshow', applyOrientation);
document.addEventListener('visibilitychange', applyOrientation);

//BACKGROUND IMAGE LOADING
//Once the background loads, the world is sized to its shape and the camera is centered.
const bgImg = new Image();
bgImg.onload = () => {
  bgAspect = bgImg.naturalWidth / bgImg.naturalHeight;
  sizeWorld();
  camX = (worldW - layoutW()) / 2;
  camY = (worldH - layoutH()) / 2;
  clampCamera();
  applyCamera();
};
bgImg.src = BACKGROUND_SRC;





// TOUCH FEEL SETTINGS
//Speeds and easing for pulling drawings towards you, scattering them and calming them down
const ATTRACT_SPEED = 240; 
const ATTRACT_EASE = 4;    
const BURST_MIN = 380;     
const BURST_MAX = 600;
const SETTLE = 1.5;        

//PETTING AND SAD ICON SETTINGS
// Jump size and timing, heart duration and cooldowns for hand and broom
const JUMP_TIME = 0.8;   
const JUMP_H = 40;       
const HEART_TIME = 1.4;  
const PET_COOLDOWN = 2000; 

const SAD_COOLDOWN = 2500;
const SAD_JUMPS = true;    

//FOOD SETTINGS
//How close and how fast drawings rush toward the food tool
const FOOD_RADIUS = 180; 
const FOOD_SPEED = 260;   
const FOOD_EASE = 5;      

//BROOM SETTINGS
// How close and how fast drawings flee from broom
const BROOM_RADIUS = 160;  
const BROOM_SPEED = 300;  
const BROOM_EASE = 6;     

//CHAT SETTINGS
//Distance, odds, duration, and cooldowns and bounce style of conversation
const CHAT_RADIUS = 160;    
const CHAT_CHANCE = 0.7;     
const CHAT_MIN = 5.5;       
const CHAT_MAX = 20.5;       
const CHAT_RETRY = 5;        
const CHAT_REST = 10;       
const CHAT_BOUNCE_H = 14;   
const CHAT_BOUNCE_TIME = 0.35; 

//MOOD AND FIGHT SETTINGS
//Odds and durations for moods after a chat and for fights between angry drawings
const MOOD_CHANCE = 1;  
const ANGRY_SHARE = 0.5;  
const MOOD_TIME = 15;      

const FIGHT_CHANCE = 0.5; 
const FIGHT_TIME = 10;     


// RUNTIME STATE
// The creature list, the animation loop handle and current touch, food and broom positions
let creatures = []; 
let rafId = null;
let lastTime = 0;
let touch = { active: false, mode: 'hold', x: 0, y: 0, sx: 0, sy: 0, lx: 0, ly: 0, t0: 0 };
let food = { active: false, x: 0, y: 0 }; 
let broom = { active: false, x: 0, y: 0 }; 


// START TOUCH
// Begins tracking a finger or mouse press on the playspace
function startTouch(x, y) {
  if (touch.active || mode !== 'floating') return;
  touch.active = true;
  touch.mode = 'hold';
  touch.sx = touch.lx = x;
  touch.sy = touch.ly = y;
  touch.x = x + camX;
  touch.y = y + camY;
  touch.t0 = performance.now();
}



// MOVE TOUCH
// Turns a hold into a pan once the finger moves far enough, then drags the camera or follows fingers
function moveTouch(x, y) {
  if (!touch.active) return;


  if (touch.mode === 'hold' &&
      Math.hypot(x - touch.sx, y - touch.sy) > PAN_THRESHOLD) {
    touch.mode = 'pan';
  }

  if (touch.mode === 'pan') {
    camX -= x - touch.lx;   
    camY -= y - touch.ly;
    clampCamera();
    applyCamera();
  } else {
    touch.x = x + camX;
    touch.y = y + camY;
  }
  touch.lx = x;
  touch.ly = y;
}


// END TOUCH
// Stops tracking the touch and scatters the drawings if it was a hold. 
function endTouch() {
  if (!touch.active) return;
  touch.active = false;
  if (touch.mode === 'hold') scatter(touch.x, touch.y); 
}

// PHONE TOUCH EVENTS
// Listens for finger events on the touch layer and blocks Safari gestures 
touchLayer.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.touches[0];
  const p = toLayout(t.clientX, t.clientY);
  startTouch(p.x, p.y);
}, { passive: false });

touchLayer.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const t = e.touches[0];
  const p = toLayout(t.clientX, t.clientY);
  moveTouch(p.x, p.y);
}, { passive: false });

touchLayer.addEventListener('touchend', (e) => {
  if (e.touches.length === 0) endTouch();
});
touchLayer.addEventListener('touchcancel', endTouch);

// COMPUTER MOUSE EVENTS
// The same press, move, and release for mouse users 
touchLayer.addEventListener('mousedown', (e) => { const p = toLayout(e.clientX, e.clientY); startTouch(p.x, p.y); });
window.addEventListener('mousemove', (e) => { const p = toLayout(e.clientX, e.clientY); moveTouch(p.x, p.y); });
window.addEventListener('mouseup', endTouch);


// SCATTER
// Sends every drawing flying outward from the point where the finger was released
function scatter(fx, fy) {
  for (const c of creatures) {
    if (c.fighting) continue;
    endChat(c);
    const dx = (c.x + c.w / 2) - fx;
    const dy = (c.y + c.h / 2) - fy;
    const dist = Math.hypot(dx, dy);

    let angle = dist > 5 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
    angle += (Math.random() - 0.5) * 1.6; 

    const burst = BURST_MIN + Math.random() * (BURST_MAX - BURST_MIN);
    c.vx = Math.cos(angle) * burst;
    c.vy = Math.sin(angle) * burst;
  }
}





// ** ADDING CREATURES **  // 

// ADD CREATURE
// Crops the finished drawing, turns it into a moving creature and enters the gallery
function addCreature() {
  const w = canvas.width;
  const h = canvas.height;
  const data = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < 0) {
    alert('No drawing found. Try raising the sensitivity slider.');
    return;
  }

  const pad = 4;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;

 //Cropping:
 //Copies just the drawing onto its new canvas
  const el = document.createElement('canvas');
  el.className = 'creature';
  el.width = bw;
  el.height = bh;
  el.getContext('2d').drawImage(canvas, minX, minY, bw, bh, 0, 0, bw, bh);

  //Sizing:
  // Scales the creature to abt 30% of the smaller screen side
  const target = Math.min(layoutW(), layoutH()) * 0.3;
  const scale = target / Math.max(bw, bh);
  const cw = bw * scale;
  const ch = bh * scale;
  el.style.width = cw + 'px';
  el.style.height = ch + 'px';
  world.appendChild(el);

  //Creature setup:
  //Gives it a start position, drift direction, waddle rhythm and empty animation state. 
  const viewBottom = buttonsTop() - 8;
  const angle = Math.random() * Math.PI * 2;
  const speed = 50 + Math.random() * 40; 
  creatures.push({
    el: el,
    w: cw,
    h: ch,
    x: camX + (layoutW() - cw) / 2,
    y: camY + (viewBottom - ch) / 2,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    cruise: speed,                     
    phase: Math.random() * Math.PI * 2, 
    step: 8 + Math.random() * 3  ,       
    jumpT: -1,            
    lastPet: -Infinity,
    heartEl: null,
    heartT: 0,
    lastScare: -Infinity,
    chatT: -1,           
    chatLen: 0,
    chatPartner: null,
    chatEl: null,
    chatReadyAt: 0,       
    bounceT: -1,
    bounceTimer: 0,
    moodEl: null,
    moodT: 0,
    fighting: false,
  });

  enterFloatMode();

  if (!rafId) {
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }
}

// WIPE CREATURES
// Removes every creature, icon and fight from the screen and stops the animation loop. 
function wipeCreatures() {
  for (const c of creatures) {
    c.el.remove();
    if (c.heartEl) c.heartEl.remove();
    if (c.chatEl) c.chatEl.remove();
    if (c.moodEl) c.moodEl.remove();
  }
  creatures = [];
  if (rafId) cancelAnimationFrame(rafId);
  rafId = null;
  for (const f of fights) f.el.remove();
  fights = [];
}

//CHECK CHATS
// Looks for two nearby free drawings and rolls the dice on whether they start talking
function checkChats(now) {
  for (let i = 0; i < creatures.length; i++) {
    const a = creatures[i];
    if (a.fighting || a.chatT >= 0 || now < a.chatReadyAt) continue;
    for (let j = i + 1; j < creatures.length; j++) {
      const b = creatures[j];
      if (b.fighting || b.chatT >= 0 || now < b.chatReadyAt) continue;
      const dx = (a.x + a.w / 2) - (b.x + b.w / 2);
      const dy = (a.y + a.h / 2) - (b.y + b.h / 2);
      if (Math.hypot(dx, dy) > CHAT_RADIUS) continue;

      if (Math.random() < CHAT_CHANCE) {
        startChat(a, b);
      } else {
        a.chatReadyAt = b.chatReadyAt = now + CHAT_RETRY * 1000;
      }
      break; 
    }
  }
}

//START CHAT
// Puts two drawings into a conversation of random length and shows the icon over each.
function startChat(a, b) {
  const len = CHAT_MIN + Math.random() * (CHAT_MAX - CHAT_MIN);
  for (const [c, partner] of [[a, b], [b, a]]) {
    removeMood(c);
    c.chatT = 0;
    c.chatLen = len;
    c.chatPartner = partner;
    c.bounceT = -1;
    c.bounceTimer = 0.3 + Math.random();
    c.chatEl = document.createElement('img');
    c.chatEl.className = 'heart';   
    c.chatEl.src = 'Chat.png';
    c.chatEl.alt = '';
    world.appendChild(c.chatEl);
  }
}

// END CHAT
// Ends the conversation for drawings
function endChat(c) {
  if (c.chatT < 0) return;
  const partner = c.chatPartner;
  stopChatFor(c);
  if (partner && partner.chatPartner === c) stopChatFor(partner);
}

// STOP CHAT FOR ONE
// Clears one drawing's chat state, starts rest period and sends it wandering in a new direction
function stopChatFor(c) {
  c.chatT = -1;
  c.chatPartner = null;
  if (c.chatEl) { c.chatEl.remove(); c.chatEl = null; }
  c.chatReadyAt = performance.now() + CHAT_REST * 1000;

  const angle = Math.random() * Math.PI * 2;
  c.vx = Math.cos(angle) * c.cruise;
  c.vy = Math.sin(angle) * c.cruise;
}






// ** MOODS **  // 

// SET MOOD
// Shows a mood icon above a drawing, replacing any previous
function setMood(c, src) {
  removeMood(c);
  c.moodEl = document.createElement('img');
  c.moodEl.className = 'heart';   
  c.moodEl.src = src;
  c.moodEl.alt = '';
  world.appendChild(c.moodEl);
  c.moodT = 0;
}


// REMOVE MOOD
// Deletes a drawing's mood icon if it has one. 
function removeMood(c) {
  if (c.moodEl) { c.moodEl.remove(); c.moodEl = null; }
}

//CHAT MOOD
// After a conversation, leaves both drawings angry or happy and the
// angry pair may start a fight
function chatMood(a, b) {
  if (!a || !b || Math.random() >= MOOD_CHANCE) return;

  const angry = Math.random() < ANGRY_SHARE;
  if (angry && Math.random() < FIGHT_CHANCE) {
    startFight(a, b);
    return;
  }

  const icons = angry
    ? ['Exclamation.png', 'AngryMarks.png']
    : ['HappyMarks.png', 'Smile.png'];
  if (Math.random() < 0.5) icons.reverse(); 
  setMood(a, icons[0]);
  setMood(b, icons[1]);
}

//FIGHT LIST
// Every fight currently happening
let fights = [];

//START FIGHT
// Hides both drawings and shows a fight GIF in their place
function startFight(a, b) {
  for (const c of [a, b]) {
    c.fighting = true;
    removeMood(c);
    c.el.style.visibility = 'hidden'; 
  }
  const el = document.createElement('img');
  el.className = 'fight';
  el.src = 'Fight.gif';
  el.alt = '';
  world.appendChild(el);
  fights.push({ a: a, b: b, t: 0, el: el });
}

//UPDATE FIGHTS
// Keeps each fight GIF centered between its two drawings and ends it when the time is up
function updateFights(dt) {
  for (let i = fights.length - 1; i >= 0; i--) {
    const f = fights[i];
    f.t += dt;
    const cx = (f.a.x + f.a.w / 2 + f.b.x + f.b.w / 2) / 2;
    const cy = (f.a.y + f.a.h / 2 + f.b.y + f.b.h / 2) / 2;
    f.el.style.transform = `translate(${cx}px, ${cy}px) translate(-50%, -50%)`;
    if (f.t >= FIGHT_TIME) {
      endFight(f);
      fights.splice(i, 1);
    }
  }
}

// END FIGHT
// Removes the GIF, brings the drawings back, and gives one a winner icon and the other a loser icon
function endFight(f) {
  f.el.remove();
  const [win, lose] = Math.random() < 0.5 ? [f.a, f.b] : [f.b, f.a];

  for (const c of [f.a, f.b]) {
    c.fighting = false;
    c.el.style.visibility = '';
    c.chatReadyAt = performance.now() + CHAT_REST * 1000;
    const angle = Math.random() * Math.PI * 2;
    c.vx = Math.cos(angle) * c.cruise;
    c.vy = Math.sin(angle) * c.cruise;
  }

  setMood(win, 'Winner.png');
  setMood(lose, 'Loser.png');
}



// ANIMATION LOOP
// Runs every frame: updates chats, fights, movement, tool reactions and all floating icons
function tick(now) {
  if (creatures.length === 0) {
    rafId = null;
    return;
  }

  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;

  const W = worldW;
  const bottom = worldH - (layoutH() - buttonsTop()) - 8;

  checkChats(now); 
  updateFights(dt);

  for (const c of creatures) {
    // Tool distances:
    // Measures how far this drawing is from food and for the broom
    const fdx = food.x - (c.x + c.w / 2);
    const fdy = food.y - (c.y + c.h / 2);
    const fdist = Math.hypot(fdx, fdy) || 1;

    const bdx = (c.x + c.w / 2) - broom.x; 
    const bdy = (c.y + c.h / 2) - broom.y;
    const bdist = Math.hypot(bdx, bdy) || 1;

    //Steering:
    // Chooses velocity from fighting, food, broom, finger hold or normal drift
    if (c.fighting) {
    } else if (food.active && fdist < FOOD_RADIUS) {
      endChat(c);
      const want = Math.min(FOOD_SPEED, fdist * 2);
      const ease = Math.min(1, FOOD_EASE * dt);
      c.vx += (fdx / fdist * want - c.vx) * ease;
      c.vy += (fdy / fdist * want - c.vy) * ease;
    } else if (broom.active && bdist < BROOM_RADIUS) {
      endChat(c);
      scare(c); 
      const ease = Math.min(1, BROOM_EASE * dt);
      c.vx += (bdx / bdist * BROOM_SPEED - c.vx) * ease;
      c.vy += (bdy / bdist * BROOM_SPEED - c.vy) * ease;
    } else if (touch.active && touch.mode === 'hold' && now - touch.t0 > HOLD_MS) {
      endChat(c);
      const dx = touch.x - (c.x + c.w / 2);
      const dy = touch.y - (c.y + c.h / 2);
      const dist = Math.hypot(dx, dy) || 1;
      const want = Math.min(ATTRACT_SPEED, dist * 1.5);
      const ease = Math.min(1, ATTRACT_EASE * dt);
      c.vx += (dx / dist * want - c.vx) * ease;
      c.vy += (dy / dist * want - c.vy) * ease;
    } else if (c.chatT < 0) {
      const sp = Math.hypot(c.vx, c.vy) || 1;
      const newSp = c.cruise + (sp - c.cruise) * Math.exp(-SETTLE * dt);
      c.vx *= newSp / sp;
      c.vy *= newSp / sp;
    }

    // Converstation timing:
    // advances the chat clock and ends the chat when its length is up
    let chatting = c.chatT >= 0;
    if (chatting) {
      c.chatT += dt;
      if (c.chatT >= c.chatLen) {
        const partner = c.chatPartner; 
        endChat(c);
        chatMood(c, partner);
        chatting = false;
      }
    }

    //Movement:
    // moves the drawing, bounces it off the world edges and speeds up its waddle when it moves faster.
    if (!chatting && !c.fighting) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;

      
      if (c.x < 0) { c.x = 0; c.vx = Math.abs(c.vx); }
      if (c.x + c.w > W) { c.x = W - c.w; c.vx = -Math.abs(c.vx); }
      if (c.y < 0) { c.y = 0; c.vy = Math.abs(c.vy); }
      if (c.y + c.h > bottom) { c.y = bottom - c.h; c.vy = -Math.abs(c.vy); }

    
      const speedNow = Math.hypot(c.vx, c.vy);
      const excite = Math.min(2.5, Math.max(1, speedNow / c.cruise));
      c.phase += dt * c.step * excite;
    }

    //Waddle:
    //Tilt and small hop that makes it look like its walking.
    const tilt = chatting ? 0 : Math.sin(c.phase) * 0.22;
    const waddleHop = chatting ? 0 : Math.abs(Math.sin(c.phase)) * 8;

    //Petting jumps:
    // two quick jumps while being pet
    let jumpLift = 0;
    if (c.jumpT >= 0) {
      c.jumpT += dt;
      if (c.jumpT >= JUMP_TIME) c.jumpT = -1;
      else jumpLift = Math.abs(Math.sin(c.jumpT / JUMP_TIME * Math.PI * 2)) * JUMP_H;
    }

    // Chat bounces:
    // small occasional hops while a drawing is talking
    if (chatting) {
      c.bounceTimer -= dt;
      if (c.bounceTimer <= 0 && c.bounceT < 0) {
        c.bounceT = 0;
        c.bounceTimer = 0.6 + Math.random() * 1.6;
      }
    }
    let bounceLift = 0;
    if (c.bounceT >= 0) {
      c.bounceT += dt;
      if (c.bounceT >= CHAT_BOUNCE_TIME) c.bounceT = -1;
      else bounceLift = Math.sin(c.bounceT / CHAT_BOUNCE_TIME * Math.PI) * CHAT_BOUNCE_H;
    }

    // Final position:
    // Combines all hops and applies the position and tilt to the drawing
    const hop = waddleHop + jumpLift + bounceLift;

    c.el.style.transform =
      `translate(${c.x}px, ${c.y - hop}px) rotate(${tilt}rad)`;

    //Heart and sad icon:
    // rises above the drawing and fades out, then it's removed  
    if (c.heartEl) {
      c.heartT += dt;
      const p = c.heartT / HEART_TIME;
      if (p >= 1) {
        c.heartEl.remove();
        c.heartEl = null;
      } else {
        c.heartEl.style.opacity = 1 - p * p;
        c.heartEl.style.transform =
          `translate(${c.x + c.w / 2}px, ${c.y - hop - 6 - p * 40}px) translate(-50%, -100%)`;
      }
    }

    //Chat icon:
    // bobs above the drawing's head and sits higher if a heart is showing too 
    if (c.chatEl) {
      const bob = Math.abs(Math.sin(c.chatT * 5)) * 8;
      const higher = c.heartEl ? 36 : 0;
      c.chatEl.style.transform =
        `translate(${c.x + c.w / 2}px, ${c.y - hop - 6 - bob - higher}px) translate(-50%, -100%)`;
    }

    //Mood icon:
    // bobs above head for MOOD_TIME seconds, even while the drawing walks around
    if (c.moodEl) {
      c.moodT += dt;
      if (c.moodT >= MOOD_TIME) {
        removeMood(c);
      } else {
        const bob = Math.abs(Math.sin(c.moodT * 5)) * 8;
        const higher = c.heartEl ? 36 : 0;
        c.moodEl.style.transform =
          `translate(${c.x + c.w / 2}px, ${c.y - hop - 6 - bob - higher}px) translate(-50%, -100%)`;
      }
    }
  }
    

  rafId = requestAnimationFrame(tick);
}





// ** TOOLS **  // 
//TOOL STATE
// The tools panel and the variables tracking the tool currently being dragged
const tools = document.getElementById('tools');
let ghost = null;
let ghostPos = { x: 0, y: 0 }; 
let ghostFrame = 0;            
let animTimer = null;

// TOOL ANIMATION FRAMES
// The two pictures each animated tool flips between and how fast
const TOOL_FRAMES = {
  hand:  ['Hand_Main.png',  'Hand_Anim.png'],
  broom: ['Broom_Main.png', 'Broom_Anim.png']
};
const ANIM_MS = 180; 

//IMAGE PRELOAD
// Loads the extra pictures ahead of time so swapping never flickers
['HeartIcon.png', 'SadIcon.png', 'Hand_Anim.png', 'Broom_Anim.png'].forEach((src) => {
  new Image().src = src;
});


// TOOL DRAGGING
// Picks up tool on press, creates a draggable copy and cleans everything up on release.
tools.addEventListener('pointerdown', (e) => {
  const tool = e.target.closest('.tool');
  if (!tool || mode !== 'floating' || ghost) return;
  e.preventDefault();

  tool.setPointerCapture(e.pointerId); 
  tool.classList.add('dragging');

  ghost = tool.cloneNode(true);
  ghost.classList.remove('dragging');
  ghost.classList.add('tool-ghost');
  document.body.appendChild(ghost);
  const p0 = toLayout(e.clientX, e.clientY);
  moveGhost(p0.x, p0.y, tool.dataset.tool);

  ghostFrame = 0;
  animTimer = setInterval(updateGhostFrame, ANIM_MS);

  const onMove = (ev) => {
    const p = toLayout(ev.clientX, ev.clientY);
    moveGhost(p.x, p.y, tool.dataset.tool);
  };
  const onEnd = () => {
    food.active = false;
    broom.active = false;
    clearInterval(animTimer);
    animTimer = null;
    tool.removeEventListener('pointermove', onMove);
    tool.removeEventListener('pointerup', onEnd);
    tool.removeEventListener('pointercancel', onEnd);
    tool.classList.remove('dragging');
    if (ghost) ghost.remove();
    ghost = null;
  };
  tool.addEventListener('pointermove', onMove);
  tool.addEventListener('pointerup', onEnd);
  tool.addEventListener('pointercancel', onEnd);
});

//DRAWINGS UNDER TOOL
// Returns the drawings the dragged hand is over or the dragged broom is close to
function drawingsUnderGhost(toolName) {
  const found = [];
  for (const c of creatures) {
    if (c.fighting) continue;
    if (toolName === 'hand') {
      const left = c.x - camX, top = c.y - camY;
      if (ghostPos.x >= left && ghostPos.x <= left + c.w &&
          ghostPos.y >= top && ghostPos.y <= top + c.h) found.push(c);
    } else if (toolName === 'broom') {
      const dx = (c.x + c.w / 2) - (ghostPos.x + camX);
      const dy = (c.y + c.h / 2) - (ghostPos.y + camY);
      if (Math.hypot(dx, dy) < BROOM_RADIUS) found.push(c);
    }
  }
  return found;
}

//UPDATE TOOL PICTURE
// Flips the dragged tool between its two pictures while it touches a drawing
function updateGhostFrame() {
  if (!ghost) return;
  const name = ghost.dataset.tool;
  const frames = TOOL_FRAMES[name];
  if (!frames) return; 

  const acting = drawingsUnderGhost(name).length > 0;
  ghostFrame = acting ? 1 - ghostFrame : 0; 
  const img = ghost.querySelector('img');
  if (img && !img.src.endsWith(frames[ghostFrame])) img.src = frames[ghostFrame];
}

//MOVE TOOL
// Moves the dragged tool to the pointer and activates its effect: food, broom or petting
function moveGhost(x, y, toolName) {
  ghostPos.x = x;
  ghostPos.y = y;
  ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;

  if (toolName === 'food') {
    food.active = true;
    food.x = x + camX;
    food.y = y + camY;
    return;
  }

  if (toolName === 'broom') {
    broom.active = true;
    broom.x = x + camX;
    broom.y = y + camY;
    return;
  }

  for (const c of drawingsUnderGhost('hand')) pet(c);
}

// REACT
// Optionally makes a drawing jump twice and floats an icon above it
function react(c, src, jump) {
  if (jump) c.jumpT = 0; 

  if (c.heartEl) c.heartEl.remove();
  c.heartEl = document.createElement('img');
  c.heartEl.className = 'heart';
  c.heartEl.src = src;
  c.heartEl.alt = '';
  world.appendChild(c.heartEl);
  c.heartT = 0; 
}

//PET
// Shows a heart and jumps when petted, at most once per cooldown.
function pet(c) {
  const now = performance.now();
  if (now - c.lastPet < PET_COOLDOWN) return;
  c.lastPet = now;
  react(c, 'HeartIcon.png', true);
}

// SCARE
// Shows a sad icon when scared by the broom, at most once per cooldown
function scare(c) {
  const now = performance.now();
  if (now - c.lastScare < SAD_COOLDOWN) return;
  c.lastScare = now;
  react(c, 'SadIcon.png', SAD_JUMPS);
}

enterFloatMode(); // start straight in the playspace