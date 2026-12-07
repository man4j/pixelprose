'use strict';

const screen = document.getElementById('landscape');
const ctx = screen.getContext('2d');
const slider = document.getElementById('road');
const play = document.getElementById('play');
const nextScene = document.getElementById('next-scene');
const warning = document.getElementById('error');
const retry = document.getElementById('retry');
const soundtrack = document.getElementById('soundtrack');
const musicButton = document.getElementById('music');
const musicError = document.getElementById('music-error');
soundtrack.volume = 0.5;
function setMusicMuted(muted) {
  soundtrack.muted = muted;
  musicButton.setAttribute('aria-pressed', String(muted));
  musicButton.title = muted ? 'Включить музыку' : 'Выключить музыку';
}
function playMusic() {
  musicError.hidden = true;
  soundtrack.play().catch(error => {
    if (error.name === 'NotAllowedError') setMusicMuted(true);
    else if (error.name !== 'AbortError') musicError.hidden = false;
  });
}
musicButton.onclick = () => {
  setMusicMuted(!soundtrack.muted);
  if (!soundtrack.muted && (playing || finished)) playMusic();
};

const reader = document.getElementById('reader');
const expandButton = document.getElementById('expand');
const toggleScene = document.getElementById('toggle-scene');
toggleScene.onclick = () => play.click();
let readerScrollY = 0;
function setExpanded(expanded) {
  reader.classList.toggle('expanded', expanded);
  document.documentElement.classList.toggle('reader-open', expanded);
  expandButton.setAttribute('aria-expanded', String(expanded));
  expandButton.title = expanded ? 'Свернуть' : 'Развернуть на весь экран';
  expandButton.setAttribute('aria-label', expandButton.title);
  if (expanded && reader.classList.contains('in-progress')) toggleScene.focus({preventScroll: true});
  if (!expanded) window.scrollTo(0, readerScrollY);
}
expandButton.onclick = async () => {
  if (document.fullscreenElement === reader) {
    await document.exitFullscreen();
  } else if (reader.classList.contains('expanded')) {
    setExpanded(false);
  } else {
    readerScrollY = window.scrollY;
    if (document.fullscreenEnabled) {
      try {
        await reader.requestFullscreen();
        return;
      } catch {
        // Embedded browsers may allow expansion only within the tab.
      }
    }
    setExpanded(true);
  }
};
document.addEventListener('fullscreenchange', () => setExpanded(document.fullscreenElement === reader));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && reader.classList.contains('expanded') && !document.fullscreenElement) {
    setExpanded(false);
  }
});

const images = new Map();
const windows = new Map();
const storyArt = new Map();
const traveller = new Image();
traveller.src = 'traveller.png';
traveller.onload = draw;
let info, visible, camera = 0, scale = 1;
const params = new URLSearchParams(location.search);
const debug = params.get('debug') === '1';
document.documentElement.classList.toggle('debug', debug);
const key = params.get('story') || '5ea2026a040749e0a122d2f3b91e5a10';
const published = document.documentElement.hasAttribute('data-published');
const catalogURL = published ? 'stories/catalog.json' : '/api/stories';
const api = (published ? 'stories/' : '/api/stories/') + encodeURIComponent(key);
const caption = document.getElementById('caption');
const shelfError = document.getElementById('library-error');
let playing = false, started = false, finished = false, assetsReady = false;
let endingStartedAt = null;
let lastFrame, nextUI = 0, animation = 0, loading = false;
const indexAt = x => Math.floor(x / info.span);

function openStory(id) {
  params.set('story', id);
  params.delete('chapter');
  location.search = params.toString();
}
function bookLabel(title, ready, total) {
  return debug ? title + ' · ' + ready + '/' + total : title;
}
async function catalog() {
  const response = await fetch(catalogURL);
  if (!response.ok) throw Error();
  const books = await response.json();
  document.getElementById('books').replaceChildren(...books.map(book =>
    new Option(bookLabel(book.title, book.ready, book.total), book.id, false, book.id === key)));
}
document.getElementById('books').onchange = event => {
  openStory(event.target.value);
};
document.getElementById('library').ontoggle = event => {
  if (event.target.open) catalog().catch(() => {
    shelfError.hidden = false;
    shelfError.textContent = 'Не удалось получить список рассказов.';
  });
};

function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// The same world coordinate always gives the same road height and stones.
function pathHeight(x) {
  return 367 + Math.round(3 * Math.sin(x / 155) + 2 * Math.sin(x / 65));
}
function roadStrip(start, width) {
  const canvas = surface(width, 70);
  const c = canvas.getContext('2d');
  function mark(x, y, w, h, color) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  }
  for (let x = -6; x < width; x++) {
    const world = start + x;
    const y = pathHeight(world) - 330;
    const far = y - 15 + Math.round(2 * Math.sin(world / 28));
    const near = y + 17 + Math.round(2 * Math.sin(world / 46));
    const hash = Math.imul(world ^ (world >>> 9), 1597334677) >>> 0;
    mark(x, far - 6, 1, 70, '#777646');
    mark(x, far - 3, 1, 3, '#ad9f59');
    mark(x, far, 1, near - far, '#bc996e');
    mark(x, far, 1, 1, '#cfac7b');
    mark(x, y - 6 + Math.round(Math.sin(world / 38)), 1, 2, '#b08b60');
    mark(x, y + 7 + Math.round(Math.sin(world / 50)), 1, 2, '#caa578');
    mark(x, near, 1, 2, '#98814c');
    if ((hash >>> 24) < 70) mark(x, far - 7 - (hash % 3), 1, 5, '#8e904e');
    if ((hash >>> 20) % 17 === 0) mark(x, y + (hash % 19) - 10, 1, 2, '#9d805a');
  }
  return canvas;
}

function firstNeeded(index, width) {
  return Math.max(0, Math.floor((index * width - info.view) / width));
}
function tileLeft(index, width) {
  return index === 0 ? 0 : info.view + index * width;
}
function isDanceStory() {
  return info?.plan?.presentation?.cast === 'fan-dancer';
}
function makeWindow(index) {
  if (isDanceStory()) {
    if (images.has(index)) windows.set(index, []);
    return windows.get(index);
  }
  if (windows.has(index)) return windows.get(index);
  const first = firstNeeded(index, info.widths[0]);
  for (let n = first; n <= index; n++) if (!images.has(n)) return;
  const planes = info.widths.map((width, row) => ({width, row}));
  if (info.fieldStep && images.get(index).height >= 4 * info.height) {
    planes.splice(1, 0, {width: info.fieldStep, row: 3});
  }
  const textures = planes.map(({width, row}) => {
    const canvas = surface(info.view + width, info.height);
    const brush = canvas.getContext('2d');
    for (let n = firstNeeded(index, width); n <= index; n++) {
      const tileWidth = width + (n === 0 ? info.view : 0);
      brush.drawImage(images.get(n), 0, row * info.height, tileWidth, info.height,
        tileLeft(n, width) - index * width, 0, tileWidth, info.height);
    }
    // The opening illustration already has a painted plume above the factory.
    for (const chimney of info.plan?.presentation?.chimneySmoke ?? []) {
      if (chimney.layer !== row || !chimney.paintedBounds) continue;
      const [x, y, w, h] = chimney.paintedBounds;
      brush.clearRect(x - index * width, y, w, h);
    }
    return {source: canvas, travel: width, row, atBottom: false};
  });
  const start = index * info.span, length = info.view + info.span;
  const paintedRoad = storyArt.get('road');
  const road = paintedRoad ? surface(length, paintedRoad.height) : roadStrip(start, length);
  if (paintedRoad) road.getContext('2d').drawImage(paintedRoad, -start, 0);
  textures.push({source: road, travel: info.span, atBottom: true});
  const result = textures.map(({source, travel, row, atBottom}) => {
    const canvas = surface(Math.round(source.width * scale), Math.round(source.height * scale));
    const brush = canvas.getContext('2d');
    brush.imageSmoothingEnabled = false;
    brush.drawImage(source, 0, 0, canvas.width, canvas.height);
    return {canvas, travel, row, atBottom};
  });
  windows.set(index, result);
  return result;
}

function draw() {
  if (!visible) return;
  const {index, textures} = visible;
  if (isDanceStory()) {
    const after = endingStartedAt === null ? 0 : (performance.now() - endingStartedAt) / 1000;
    drawFanDance(ctx, images, storyArt, camera / info.speed, info.span / info.speed, info.total, after);
    return;
  }
  const offset = camera - index * info.span;
  const crisp = info.plan?.presentation?.pixelGrid === 2;
  ctx.imageSmoothingEnabled = !crisp;
  ctx.clearRect(0, 0, screen.width, screen.height);
  textures.forEach(({canvas: tex, travel, row, atBottom}) => {
    const factor = travel / info.span;
    const x = Math.max(0, Math.min(tex.width - screen.width, offset * factor * scale));
    const chimneys = info.plan?.presentation?.chimneySmoke;
    if (chimneys && (row === 3 || row === 1)) {
      drawChimneySmoke(chimneys, row, index * travel, Math.round(x));
    }
    ctx.drawImage(tex, crisp ? Math.round(x) : x, 0, screen.width, tex.height, 0, atBottom ? screen.height - tex.height : 0, screen.width, tex.height);
    if (row === 0 || row === 1) drawAmbience(row, travel);
  });
  drawTraveller();
  const rain = info.plan?.presentation?.rainEnd;
  if (rain && camera < rain * info.span) drawRain(1 - camera / (rain * info.span));
}

function drawChimneySmoke(chimneys, row, worldStart, scrollPixels) {
  const time = camera / info.speed;
  for (const {layer, x, y, rise, drift} of chimneys) {
    if (layer !== row) continue;
    const base = (x - worldStart) * scale - scrollPixels;
    if (base > screen.width || base + (drift + rise / 2) * scale < 0) continue;
    ctx.save();
    ctx.fillStyle = '#9291a2';
    // Two-pixel bands follow the artwork grid. Ripples travel up from the fixed rim.
    for (let h = 0; h < rise; h += 2) {
      const t = h / rise;
      const ripple = Math.sin(h * .24 - time * 2.8 + x);
      const center = drift * t * t + t * (4 * ripple + 3 * Math.sin(h * .13 - time * 1.6 + x));
      const radius = 2 + rise * .15 * t * (1 + .55 * ripple);
      const left = Math.round(base + 2 * scale * Math.round((center - radius) / 2));
      const right = Math.round(base + 2 * scale * Math.round((center + radius) / 2));
      const top = Math.round((y - h - 2) * scale);
      ctx.globalAlpha = (1 - t) * (.8 + .15 * ripple);
      ctx.fillRect(left, top, right - left, Math.round((y - h) * scale) - top);
    }
    ctx.restore();
  }
}

function drawAmbience(row, travel) {
  const sheet = storyArt.get('ambience');
  if (!sheet) return;
  const time = camera / info.speed;
  const endingSeconds = endingStartedAt === null ? 0 : (performance.now() - endingStartedAt) / 1000;
  const left = camera * travel / info.span / 2;
  const cell = sheet.width / 4;
  const pixel = 2 * scale;
  for (const item of info.plan.presentation.ambience) {
    if (item.layer !== row || time < item.start) continue;
    const age = item.repeat ? (time - item.start + endingSeconds) % item.repeat : time - item.start;
    const duration = item.end - item.start;
    if (age > duration) continue;
    const t = age / duration;
    const motionAge = item.animateAtEnd && !item.repeat ? age + endingSeconds : age;
    const phase = 2 * Math.PI * (motionAge / item.period + item.phase);
    const [x0, y0] = item.origin, [x1, y1] = item.destination;
    const x = x0 + (x1 - x0) * t + item.sway * Math.sin(phase) - left - cell / 2;
    if (x + cell <= 0 || x >= info.view / 2) continue;
    const y = y0 + (y1 - y0) * t + item.bob * Math.cos(phase) - cell;
    const pose = Math.floor(motionAge * item.fps + item.phase * item.frames) % item.frames;
    ctx.drawImage(sheet, (pose % 4) * cell, (item.sprite + Math.floor(pose / 4)) * cell, cell, cell,
      Math.round(x * pixel), Math.round(y * pixel), cell * pixel, cell * pixel);
  }
}

function drawRain(strength) {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(177, 200, 213, .6)';
  for (let i = 0; i < Math.round(54 * strength); i++) {
    const fall = camera * (4 + i % 3);
    const x = 2 * Math.floor(((i * 197 + fall * .2) % info.view) / 2);
    const y = 2 * Math.floor(((i * i * 19 + fall) % 400) / 2);
    ctx.fillRect(x, y, 2, 4);
    if (i % 3 === 0) ctx.fillRect(x + 2, y + 4, 2, 2);
  }
  ctx.restore();
}

function drawTraveller() {
  const cast = storyArt.get('cast');
  if (cast) {
    const cell = cast.width / 5;
    const heroX = Math.round(info.view * .32);
    const gap = 49 + 6 * Math.sin(camera / 32);
    const catX = heroX - Math.round(gap);
    ctx.save();
    ctx.scale(scale, scale);
    ctx.imageSmoothingEnabled = false;
    for (const [row, x, stride] of [[1, catX, 13], [0, heroX, 24]]) {
      const distance = row === 1 ? camera + 49 - gap : camera;
      const pose = playing ? 1 + Math.floor(distance * 4 / stride) % 4 : 0;
      const y = pathHeight(camera + x);
      ctx.drawImage(cast, pose * cell, row * cell, cell, cell, x - cell / 2, y - cell, cell, cell);
    }
    ctx.restore();
    return;
  }
  if (!traveller.naturalWidth) return;
  const frameWidth = traveller.naturalWidth / 9;
  const frameHeight = traveller.naturalHeight;
  // The first pose is idle; one complete left-right stride covers 22 road pixels.
  const pose = playing ? 1 + Math.floor(camera * 8 / 22) % 8 : 0;
  const x = Math.round(info.view * .32);
  const y = pathHeight(camera + x);
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(77, 58, 45, .32)';
  ctx.fillRect(x - 7, y - 1, 15, 2);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(traveller, pose * frameWidth, 0, frameWidth, frameHeight,
    x - frameWidth / 2, y - frameHeight, frameWidth, frameHeight);
  ctx.restore();
}

function resize() {
  if (!info) return;
  if (isDanceStory()) {
    const grid = info.plan.presentation.pixelGrid;
    const columns = Math.round(1152 / grid), rows = Math.round(648 / grid);
    // Keep an integral number of backing pixels per art cell and allow the
    // camera to advance between cells even in a small viewport.
    const magnification = Math.max(2, Math.min(5, Math.round(screen.clientWidth * devicePixelRatio / columns)));
    const width = columns * magnification, height = rows * magnification;
    if (screen.width !== width || screen.height !== height) {
      screen.width = width;
      screen.height = height;
      draw();
    }
    return;
  }
  // The phone holds up to three parallax windows. Two samples per world pixel
  // preserve subpixel scrolling without allocating oversized high-DPI textures.
  const maxWidth = matchMedia('(pointer: coarse)').matches ? 2 * info.view : 2560;
  const width = Math.max(1, Math.min(maxWidth, Math.round(screen.clientWidth * devicePixelRatio)));
  if (screen.width === width && visible) return;
  scale = width / info.view;
  screen.width = width;
  screen.height = Math.round(400 * scale);
  windows.clear();
  if (visible) {
    visible.textures = makeWindow(visible.index);
    draw();
    if (assetsReady && visible.index + 1 < info.total) makeWindow(visible.index + 1);
  }
}

function updateUI() {
  if (!info) return;
  retry.hidden = !info.canRetry;
  if (!debug) return;
  const index = visible?.index ?? 0;
  nextScene.hidden = !started || index + 1 >= info.total;
  slider.max = info.total * info.span - 0.001;
  slider.value = camera;
  document.getElementById('saved').textContent = (info.last+1) + ' / ' + info.total;
  document.getElementById('section-number').textContent = visible ? index + 1 : '—';
  document.getElementById('ahead').textContent = Math.max(0, info.last - index) + ' шт.';
  document.getElementById('runway').textContent = Math.floor(((info.last + 1) * info.span - camera) / info.speed) + ' с';
  document.getElementById('last-duration').textContent = info.lastSeconds == null ? '—' : info.lastSeconds + ' с';
  document.getElementById('travel-time').textContent = Math.round(info.span / info.speed) + ' с';
  const elapsed = info.elapsed + Math.floor((performance.now() - info.received) / 1000);
  let progress = 'В очереди';
  if (info.error) progress = 'Ошибка подготовки · ' + info.error;
  else if (info.retryIn != null) progress = 'Повтор через ' + info.retryIn + ' с';
  else if (info.ready) progress = assetsReady ? 'Рассказ готов' : 'Загружаем иллюстрации…';
  else if (info.active === 'plan') progress = 'Готовится сюжет · ' + elapsed + ' с';
  else if (typeof info.active === 'number') progress = 'Рисуется №' + (info.active + 1) + ' · ' + elapsed + ' с';
  document.getElementById('generation').textContent = progress;
}

function showCaption(index) {
  if (!info.plan) return;
  const scene = info.plan.scenes[index];
  caption.hidden = false;
  document.getElementById('chapter').textContent = scene.title;
  document.getElementById('narration').textContent = scene.narration;
}

function reserveCaptionSpace(scenes) {
  const sizes = document.getElementById('caption-sizes');
  if (sizes.childElementCount) return;
  for (const [index, scene] of scenes.entries()) {
    const entry = document.createElement('div');
    const heading = document.createElement('h2');
    heading.textContent = scene.title + (index === scenes.length - 1 ? ' · Конец' : '');
    const text = document.createElement('p');
    text.textContent = scene.narration;
    entry.append(heading, text);
    sizes.append(entry);
  }
}

function showAt(x) {
  const index = indexAt(x);
  const textures = windows.get(index) ?? (assetsReady && makeWindow(index));
  if (!textures) return false;
  const changed = index !== visible?.index;
  camera = x;
  if (changed) visible = {index, textures};
  draw();
  if (changed) {
    showCaption(index);
    for (const n of windows.keys()) if (Math.abs(n-index)>1) windows.delete(n);
    if (assetsReady && index+1<info.total) makeWindow(index+1);
    updateUI();
  }
  return true;
}

function tick(t) {
  animation = 0;
  if (endingStartedAt !== null) {
    if (lastFrame == null || t - lastFrame >= 1000 / 24) {
      lastFrame = t;
      draw();
    }
    animation = requestAnimationFrame(tick);
    return;
  }
  const dt = lastFrame == null ? 0 : Math.min(t - lastFrame, 38);
  lastFrame = t;
  if (playing && visible) {
    const next = camera + info.speed * dt / 1000;
    if (next >= info.span * info.total) {
      showAt(info.span * info.total - 0.001);
      finished = true;
      playback(false);
      document.getElementById('chapter').textContent = info.plan.scenes.at(-1).title + ' · Конец';
    } else showAt(next);
  }
  if (t >= nextUI) { updateUI(); nextUI = t + 250; }
  if (playing || endingStartedAt !== null) animation = requestAnimationFrame(tick);
}
function playback(next) {
  playing = next;
  endingStartedAt = finished && (isDanceStory() || info.plan?.presentation?.ambience?.some(item => item.repeat || item.animateAtEnd))
    ? performance.now() : null;
  draw();
  const focused = document.activeElement;
  const inProgress = started && !finished;
  reader.classList.toggle('in-progress', inProgress);
  toggleScene.setAttribute('aria-label', next ? 'Приостановить рассказ' : 'Продолжить рассказ');
  if (reader.classList.contains('expanded')) {
    if (inProgress && focused === play) toggleScene.focus({preventScroll: true});
    if (finished && focused === toggleScene) play.focus({preventScroll: true});
  }
  play.textContent = next ? 'Пауза' : finished ? 'Прочитать снова' : started ? 'Продолжить' : 'Начать рассказ';
  cancelAnimationFrame(animation);
  lastFrame = undefined;
  if (next) {
    if (!soundtrack.muted) playMusic();
    animation = requestAnimationFrame(tick);
  } else if (!finished) {
    soundtrack.pause();
  }
}

async function refresh() {
  if (loading) return;
  loading = true;
  try {
    const reply = await fetch(published ? api + '/state.json' : api, {signal: AbortSignal.timeout(8000)});
    if (!reply.ok) throw Error(reply.status === 404 ? 'Рассказ не найден. Откройте «Мои рассказы».' : 'Сервер недоступен.');
    info = await reply.json();
    const track = info.plan?.presentation?.soundtrack ?? 'music.mp3';
    if (soundtrack.getAttribute('src') !== track) soundtrack.src = track;
    info.received = performance.now();
    reader.classList.toggle('dance-story', isDanceStory());
    document.getElementById('section-count').textContent = info.total;
    const option = document.getElementById('books').selectedOptions[0];
    if (option?.value === key) option.textContent = bookLabel(info.title, info.last+1, info.total);
    document.getElementById('title').textContent = info.plan?.title ?? 'Готовится рассказ';
    const chapter = Number(params.get('chapter'));
    const opening = info.ready && Number.isInteger(chapter) && chapter >= 1 && chapter <= info.total ? chapter-1 : 0;
    if (info.plan && caption.hidden) {
      reserveCaptionSpace(info.plan.scenes);
      showCaption(opening);
    }
    document.title = info.plan ? info.plan.title + ' · Мои рассказы' : 'Мои рассказы';
    updateUI();
    const last = info.ready ? info.total - 1 : Math.min(0, info.last);
    const pending = [];
    for (let n = 0; n <= last; n++) if (!images.has(n)) pending.push(n);
    const extras = [];
    if (isDanceStory() || info.plan?.presentation?.paintedRoad) extras.push('road');
    if (info.plan?.presentation?.cast === 'programmer-cat') extras.push('cast');
    if (isDanceStory() || info.plan?.presentation?.ambience?.length) extras.push('ambience');
    const extraLoads = extras.filter(name => !storyArt.has(name)).map(async name => {
      const file = await fetch(api + '/' + name + '.png', {signal: AbortSignal.timeout(20000)});
      if (!file.ok) throw Error('Не удалось загрузить иллюстрации рассказа.');
      storyArt.set(name, await createImageBitmap(await file.blob()));
    });
    await Promise.all([...extraLoads, ...pending.map(async n => {
      const file = await fetch(api + '/frames/' + n + '.png', {signal: AbortSignal.timeout(20000)});
      if (!file.ok) throw Error('Не удалось загрузить кадр №' + (n+1));
      images.set(n, await createImageBitmap(await file.blob()));
    })]);
    if (!visible && images.has(0)) {
      resize(); makeWindow(opening); showAt(opening * info.span);
      document.getElementById('preparing').hidden = true;
    }
    if (info.ready) {
      makeWindow(1);
      assetsReady = true;
      play.disabled = slider.disabled = false;
      clearInterval(poll);
    }
    warning.hidden = debug || !info.error;
    if (!warning.hidden) warning.textContent = 'Ошибка подготовки · ' + info.error;
    updateUI();
  } catch (error) {
    warning.hidden = false;
    warning.textContent = error.message || 'Нет связи с сервером пейзажей.';
  } finally { loading = false; }
}

slider.oninput = () => {
  started = true;
  finished = false;
  playback(false);
  const x = Number(slider.value);
  makeWindow(indexAt(x));
  showAt(x);
  showCaption(indexAt(x));
  updateUI();
};
play.onclick = () => {
  if (finished) { finished = false; makeWindow(0); showAt(0); }
  started = true;
  showCaption(visible.index);
  playback(!playing);
  updateUI();
};
nextScene.onclick = () => {
  const index = visible.index + 1;
  if (index < info.total) showAt((index + .9) * info.span);
};
retry.onclick = async () => {
  retry.disabled = true;
  try {
    const response = await fetch(api + '/retry', {method: 'POST', headers: {'X-Story-Request': '1'}, signal: AbortSignal.timeout(8000)});
    if (!response.ok) throw Error();
    await refresh();
  } catch {
    warning.hidden = false;
    warning.textContent = 'Не удалось отправить запрос на повторную генерацию.';
  } finally { retry.disabled = false; }
};
document.addEventListener('visibilitychange', () => { lastFrame = undefined; });
new ResizeObserver(resize).observe(screen);
const poll = setInterval(refresh, 2000);
refresh();
