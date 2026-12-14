// Sons do jogo, todos sintetizados com Web Audio (sem arquivos de áudio):
//   SFX.shot(vol, pan)   — tiro do rifle
//   SFX.empty()          — gatilho sem munição (clique)
//   SFX.pickup()         — pegou uma caixa de munição
//   SFX.death(vol, pan)  — jogador eliminado (golpe surdo + tom descendo)
//   SFX.victory(vol)     — fanfarra quando alguém vence a partida
//   SFX.tick(sec) / SFX.go() — contagem regressiva antes do round e a largada
//   música de fundo em loop (tambores + baixo + arpejo, em Lá menor)
// O navegador só libera áudio depois de um toque/clique: o primeiro gesto destrava tudo.
window.SFX = (() => {
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null, master, sfxBus, musicBus, duck, noiseBuf;
  // modo: 2 = efeitos + música, 1 = só efeitos, 0 = mudo
  let mode = 2;
  try { const v = localStorage.getItem('gr-sound'); if (v !== null) mode = +v; } catch (e) {}
  const LABELS = ['🔇 Sound off', '🔉 Effects only', '🔊 Sound + music'];
  const buttons = [];
  let musicVol = 0.5;

  function init() {
    if (ctx || !AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.9;
    // compressor evita estouro quando vários golpes coincidem
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp).connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    musicBus = ctx.createGain();
    duck = ctx.createGain(); // abaixa a música enquanto toca a fanfarra
    musicBus.connect(duck).connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyMode();
    startMusic();
  }

  function unlock() {
    init();
    if (ctx && ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
  }
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock, { capture: true, passive: true });
  // celular: aba em segundo plano para o áudio
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
  });

  function applyMode() {
    if (ctx) {
      const t = ctx.currentTime;
      sfxBus.gain.setTargetAtTime(mode >= 1 ? 1 : 0, t, 0.05);
      musicBus.gain.setTargetAtTime(mode >= 2 ? musicVol : 0, t, 0.3);
    }
    for (const b of buttons) b.textContent = LABELS[mode];
  }
  function toggle() {
    mode = (mode + 2) % 3; // 2 -> 1 -> 0 -> 2
    try { localStorage.setItem('gr-sound', mode); } catch (e) {}
    unlock();
    applyMode();
  }
  function bindButton(el) {
    buttons.push(el);
    el.textContent = LABELS[mode];
    el.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
  }
  function setMusicVolume(v) { musicVol = v; applyMode(); }

  const ready = () => ctx && ctx.state === 'running' && mode >= 1;

  function out(vol, pan) {
    const g = ctx.createGain();
    g.gain.value = vol;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan || 0));
      g.connect(p).connect(sfxBus);
    } else g.connect(sfxBus);
    return g;
  }
  function noise(t, dur) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.start(t, Math.random() * 0.5, dur + 0.05);
    return s;
  }

  // ---------- tiro: estalo de ruído + corpo grave com queda de tom ----------
  function shot(vol = 1, pan = 0) {
    if (!ready() || vol <= 0.01) return;
    const t = ctx.currentTime;
    const dst = out(vol * 0.6, pan);
    // estalo (ruído filtrado que fecha rápido)
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(6000, t);
    lp.frequency.exponentialRampToValueAtTime(400, t + 0.16);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(1, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    noise(t, 0.2).connect(lp).connect(ng).connect(dst);
    // corpo grave
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(160 + Math.random() * 30, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.9, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(dst);
    o.start(t); o.stop(t + 0.16);
  }

  // ---------- gatilho sem munição: clique seco ----------
  function empty(vol = 1) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const dst = out(vol * 0.5, 0);
    for (const [dt, f] of [[0, 2400], [0.045, 1700]]) {
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass'; hp.frequency.value = f; hp.Q.value = 4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(1, t + dt);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dt + 0.03);
      noise(t + dt, 0.035).connect(hp).connect(g).connect(dst);
    }
  }

  // ---------- pegou munição: "clack" do pente + blip ascendente ----------
  function pickup(vol = 1) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const dst = out(vol * 0.45, 0);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1800;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.8, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    noise(t, 0.06).connect(hp).connect(ng).connect(dst);
    [660, 880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), st = t + 0.05 + i * 0.06;
      o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.12, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.09);
      o.connect(g).connect(dst);
      o.start(st); o.stop(st + 0.1);
    });
  }

  // ---------- jogador eliminado: baque grave + gemido descendente + "sino" fúnebre ----------
  function death(vol = 1, pan = 0) {
    if (!ready() || vol <= 0.01) return;
    const t = ctx.currentTime;
    const dst = out(vol * 0.6, pan);
    // baque do corpo caindo
    const k = ctx.createOscillator(), kg = ctx.createGain();
    k.frequency.setValueAtTime(110, t);
    k.frequency.exponentialRampToValueAtTime(38, t + 0.25);
    kg.gain.setValueAtTime(0.9, t);
    kg.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    k.connect(kg).connect(dst);
    k.start(t); k.stop(t + 0.4);
    const lp = ctx.createBiquadFilter(), ng = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 700;
    ng.gain.setValueAtTime(0.6, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    noise(t, 0.2).connect(lp).connect(ng).connect(dst);
    // tom descendente (o "uóóóm" de derrota)
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(330, t + 0.04);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.75);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1600, t + 0.04);
    f.frequency.exponentialRampToValueAtTime(250, t + 0.75);
    g.gain.setValueAtTime(0.0001, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(f).connect(g).connect(dst);
    o.start(t + 0.04); o.stop(t + 0.85);
    // duas notas graves de sino (Mi -> Lá, cadência menor)
    for (const [m, dt] of [[64, 0.12], [57, 0.38]]) {
      const b = ctx.createOscillator(), bg = ctx.createGain(), tt = t + dt;
      b.type = 'triangle'; b.frequency.value = 440 * Math.pow(2, (m - 69) / 12);
      bg.gain.setValueAtTime(0.0001, tt);
      bg.gain.exponentialRampToValueAtTime(0.18, tt + 0.01);
      bg.gain.exponentialRampToValueAtTime(0.0001, tt + 0.9);
      b.connect(bg).connect(dst);
      b.start(tt); b.stop(tt + 0.95);
    }
  }

  // ---------- contagem regressiva ----------
  // bipe curto a cada segundo (os 3 últimos mais fortes, com tambor); na largada, acorde agudo + prato
  function beep(freq, t, dur, amp, dst) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = 3000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.005);
    g.gain.setValueAtTime(amp, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(dst);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function tick(sec) {
    if (!ready()) return;
    const t = ctx.currentTime, final = sec <= 3, dst = out(final ? 0.6 : 0.35, 0);
    beep(final ? 784 : 659, t, 0.14, 0.3, dst);
    if (final) timpani(t, 0.5, dst);
  }
  function go() {
    if (!ready()) return;
    const t = ctx.currentTime, dst = out(0.6, 0);
    for (const n of [76, 81, 85, 88]) beep(440 * Math.pow(2, (n - 69) / 12), t, 0.55, 0.12, dst); // Lá maior agudo
    timpani(t, 0.8, dst);
    const hp = ctx.createBiquadFilter(), cg = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 4500;
    cg.gain.setValueAtTime(0.5, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    noise(t, 0.9).connect(hp).connect(cg).connect(dst);
  }

  // ---------- vitória: fanfarra de metais em Lá maior + tímpanos ----------
  function brass(freq, t, dur, amp, dst) {
    // duas serras levemente desafinadas + filtro que "abre" no ataque soam como metal
    const f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.Q.value = 1.5;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(3200, t + 0.06);
    f.frequency.exponentialRampToValueAtTime(1400, t + Math.min(dur, 0.4));
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.03);
    g.gain.setValueAtTime(amp * 0.8, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g).connect(dst);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det;
      o.connect(f); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  function timpani(t, amp, dst) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(98, t + 0.3);
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g).connect(dst);
    o.start(t); o.stop(t + 0.65);
  }
  function victory(vol = 1) {
    if (!ready() || vol <= 0.01) return;
    const t = ctx.currentTime + 0.05, dst = out(vol * 0.5, 0), b = 0.14; // b = duração de uma "tercina"
    // abaixa a música e volta aos poucos
    duck.gain.cancelScheduledValues(ctx.currentTime);
    duck.gain.setTargetAtTime(0.15, ctx.currentTime, 0.05);
    duck.gain.setTargetAtTime(1, t + 3.2, 0.6);
    const m = (n) => 440 * Math.pow(2, (n - 69) / 12);
    // tã-tã-tã-TÃÃ ... tã-TÃÃÃÃ
    const melody = [[69, 0, 1], [69, 1, 1], [69, 2, 1], [73, 3, 3], [71, 6, 1.5], [73, 7.5, 1.5], [76, 9, 1], [81, 10, 8]];
    for (const [n, at, len] of melody) brass(m(n), t + at * b, len * b + 0.05, 0.22, dst);
    // acorde final (Lá maior) e baixo
    const end = t + 10 * b;
    for (const n of [57, 61, 64]) brass(m(n), end, 8 * b + 0.3, 0.1, dst);
    brass(m(45), end, 8 * b + 0.3, 0.16, dst);
    // tímpanos: marcação no início e rufar no final
    for (const at of [0, 3, 6, 9]) timpani(t + at * b, 0.6, dst);
    for (let i = 0; i < 8; i++) timpani(end + i * 0.05, 0.25 + i * 0.05, dst);
    // brilho de prato no acorde final
    const hp = ctx.createBiquadFilter(), cg = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 5000;
    cg.gain.setValueAtTime(0.4, end + 0.4);
    cg.gain.exponentialRampToValueAtTime(0.0001, end + 1.6);
    noise(end + 0.4, 1.0).connect(hp).connect(cg).connect(dst);
  }

  // ---------- música de fundo ----------
  // 16 passos por compasso (semicolcheias), 4 compassos: Am - F - C - G
  const BPM = 112, STEP = 60 / BPM / 4;
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // MIDI
  const ARP = [0, 1, 2, 1, 0, 2, 1, 2];
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  let step = 0, nextAt = 0, timer = null;

  function voice(type, freq, t, dur, amp, cutoff) {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = freq;
    f.type = 'lowpass'; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    g.gain.setValueAtTime(0.7, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(musicBus);
    o.start(t); o.stop(t + 0.3);
  }
  function hat(t, amp) {
    const hp = ctx.createBiquadFilter(), g = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 7000;
    g.gain.setValueAtTime(amp, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    noise(t, 0.05).connect(hp).connect(g).connect(musicBus);
  }
  function snare(t) {
    const bp = ctx.createBiquadFilter(), g = ctx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8;
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
    noise(t, 0.16).connect(bp).connect(g).connect(musicBus);
    voice('triangle', 190, t, 0.08, 0.2, 2000);
  }

  function playStep(i, t) {
    const bar = Math.floor(i / 16) % 4, s = i % 16, ch = CHORDS[bar];
    // percussão: bumbo nos tempos 1 e 3 (+ síncope), caixa no 2 e 4, chimbal nas colcheias
    if (s === 0 || s === 8 || s === 10) kick(t);
    if (s === 4 || s === 12) snare(t);
    if (s % 2 === 0) hat(t, s % 4 === 2 ? 0.12 : 0.06);
    // baixo em colcheias na fundamental, oitava abaixo
    if (s % 2 === 0) voice('sawtooth', midi(ch[0] - 24), t, STEP * 1.8, 0.22, 420);
    // arpejo em semicolcheias alternadas
    if (s % 2 === 0) {
      const n = ch[ARP[(s / 2) % ARP.length]] + 12;
      voice('square', midi(n), t, STEP * 1.6, 0.045, 2200);
    }
    // pad (acorde sustentado) no começo do compasso
    if (s === 0) for (const n of ch) voice('triangle', midi(n), t, STEP * 15, 0.06, 1200);
  }

  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    const ahead = ctx.currentTime + 0.15;
    if (nextAt < ctx.currentTime - 0.1) nextAt = ctx.currentTime + 0.05; // voltou de pausa
    while (nextAt < ahead) {
      if (mode >= 2) playStep(step, nextAt);
      step = (step + 1) % 64;
      nextAt += STEP;
    }
  }
  function startMusic() {
    if (timer) return;
    nextAt = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 40);
  }

  return { shot, empty, pickup, death, victory, tick, go, toggle, bindButton, setMusicVolume, unlock };
})();
