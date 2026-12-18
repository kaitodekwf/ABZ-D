(() => {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const root = document.documentElement;
  const outputGain = .22;
  let context = null;
  let master = null;
  let compressor = null;
  let music = null;
  let musicTimer = null;
  let menuBus = null;
  let menuTimer = null;
  let processingTimer = null;
  let musicStep = 0;
  let processingStep = 0;
  let enabled = false;
  let started = false;
  let finalSilence = false;
  let lastBlur = 0;
  let noiseBuffer = null;
  let control, toggle, warning;
  let selectedWorld = "";

  const worlds = {
    nostalgia: { notes: [196, 246.94, 293.66, 369.99, 329.63, 293.66, 246.94, 220], step: 740, wave: "triangle", level: .29 },
    street: { notes: [110, 110, 146.83, 123.47, 98, 110, 164.81, 123.47], step: 330, wave: "sawtooth", level: .29 },
    dream: { notes: [220, 261.63, 329.63, 293.66, 196, 246.94, 293.66, 261.63], step: 1500, wave: "sine", level: .32 },
    cottage: { notes: [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23], step: 760, wave: "triangle", level: .29 }
  };

  function pageWorld() {
    const path = location.pathname.toLowerCase();
    if (path.includes("nostalgia")) return "nostalgia";
    if (path.includes("street")) return "street";
    if (path.includes("cottage")) return "cottage";
    if (path.includes("dream")) return "dream";
    return "";
  }

  function setup() {
    if (!AudioContext) {
      if (warning) warning.textContent = "Audio is not supported in this browser.";
      return false;
    }
    if (context) return true;
    context = new AudioContext();
    master = context.createGain();
    compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 12;
    compressor.ratio.value = 8;
    compressor.attack.value = .004;
    compressor.release.value = .18;
    master.gain.value = outputGain;
    master.connect(compressor).connect(context.destination);
    return true;
  }

  function setControlState() {
    if (!toggle) return;
    toggle.textContent = enabled ? "SOUND ON" : "SOUND OFF";
    toggle.setAttribute("aria-pressed", String(enabled));
    if (warning) warning.textContent = "TW: LOUD SOUNDS · Sharp crash and glass shatter. Lower volume before playing.";
  }

  function ensureEnabled() {
    if (finalSilence || !setup()) return;
    enabled = true;
    context.resume().catch(error => {
      if (warning) warning.textContent = "Audio could not start: " + error.message;
    });
    setControlState();
    if (!started) {
      started = true;
      selectedWorld = selectedWorld || pageWorld();
      if (selectedWorld) startTrack(selectedWorld);
      else {
        startMenuTrack();
        cue("menu");
      }
    }
  }

  function toggleSound() {
    if (enabled) {
      enabled = false;
      if (master && context) master.gain.setTargetAtTime(0, context.currentTime, .06);
      setControlState();
      return false;
    }
    ensureEnabled();
    if (master && context) master.gain.setTargetAtTime(outputGain, context.currentTime, .08);
    return enabled;
  }

  function getNoiseBuffer() {
    if (noiseBuffer) return noiseBuffer;
    noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return noiseBuffer;
  }

  function tone(frequency, duration, level, wave, destination) {
    if (!enabled || !setup()) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = wave || "sine";
    oscillator.frequency.setValueAtTime(Math.max(30, frequency || 440), now);
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.exponentialRampToValueAtTime(Math.max(.0002, Math.min(.48, level || .08)), now + .012);
    envelope.gain.exponentialRampToValueAtTime(.0001, now + Math.max(.035, duration || .12));
    oscillator.connect(envelope).connect(destination || master);
    oscillator.start(now);
    oscillator.stop(now + Math.max(.04, duration || .12) + .02);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }

  function noiseBurst(duration, level, cutoff, type, destination) {
    if (!enabled || !setup()) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const envelope = context.createGain();
    source.buffer = getNoiseBuffer();
    filter.type = type || "lowpass";
    filter.frequency.value = cutoff || 1800;
    envelope.gain.setValueAtTime(.0001, now);
    envelope.gain.exponentialRampToValueAtTime(Math.max(.0002, Math.min(.48, level || .08)), now + .015);
    envelope.gain.exponentialRampToValueAtTime(.0001, now + Math.max(.04, duration || .15));
    source.connect(filter).connect(envelope).connect(destination || master);
    source.start(now);
    source.stop(now + Math.max(.04, duration || .15) + .02);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      envelope.disconnect();
    };
  }

  function cue(name) {
    if (!enabled || finalSilence) return;
    switch (name) {
      case "click":
      case "tap":
        noiseBurst(.035, name === "tap" ? .09 : .075, 2400);
        tone(name === "tap" ? 740 : 520, .05, .075, "triangle");
        break;
      case "menu":
        tone(392, .32, .12, "sine");
        setTimeout(() => tone(293.66, .5, .10, "triangle"), 110);
        noiseBurst(.38, .055, 1100, "lowpass");
        break;
      case "ping":
        tone(880, .18, .12, "sine");
        setTimeout(() => tone(1174.66, .22, .10, "sine"), 90);
        break;
      case "flicker":
        tone(1320, .055, .09, "square");
        setTimeout(() => noiseBurst(.11, .085, 3600, "highpass"), 45);
        break;
      case "whoosh":
        noiseBurst(.72, .085, 900, "lowpass");
        break;
      case "intro":
        tone(330, .4, .075, "sine");
        noiseBurst(.9, .05, 700, "lowpass");
        break;
      case "static":
        noiseBurst(.24, .17, 6000, "bandpass");
        tone(96, .18, .13, "sawtooth");
        break;
      case "jumpscare":
        noiseBurst(.22, .34, 7600, "highpass");
        tone(68, .68, .38, "sawtooth");
        tone(920, .24, .3, "square");
        setTimeout(() => {
          tone(320, .28, .24, "square");
          noiseBurst(.26, .25, 4200, "bandpass");
        }, 95);
        break;
      case "type":
        noiseBurst(.025, .04, 3000, "highpass");
        break;
      case "approve":
        tone(659.25, .26, .12, "sine");
        setTimeout(() => tone(880, .34, .11, "sine"), 85);
        break;
      case "invalid":
        tone(170, .16, .13, "sawtooth");
        setTimeout(() => tone(125, .13, .10, "square"), 65);
        break;
      case "pop":
        tone(240, .08, .14, "triangle");
        setTimeout(() => tone(540, .09, .13, "triangle"), 75);
        break;
      default:
        tone(660, .07, .04, "sine");
    }
  }

  function startTrack(name) {
    selectedWorld = worlds[name] ? name : "";
    if (selectedWorld) {
      try {
        sessionStorage.setItem("reality-world", selectedWorld);
      } catch (error) {
        // The current page still selects its own track when storage is unavailable.
      }
    }
    if (!enabled || !selectedWorld || musicTimer || finalSilence) return;
    const profile = worlds[selectedWorld];
    music = context.createGain();
    music.gain.value = 0;
    music.connect(master);
    const fade = Math.pow(1 - Math.max(0, Math.min(1, lastBlur)), 1.7);
    music.gain.setTargetAtTime(profile.level * fade, context.currentTime, .8);
    musicStep = 0;
    musicTimer = setInterval(() => {
      if (!enabled || !music || !profile) return;
      const index = musicStep++ % profile.notes.length;
      const base = profile.notes[index];
      const duration = selectedWorld === "dream" ? 2.4 : .44;
      const frequency = selectedWorld === "street" && index % 2 ? base * 2 : base;
      tone(frequency, duration, .19, profile.wave, music);
      if (selectedWorld === "nostalgia") {
        tone(base * (index % 2 ? 1.003 : .5), 1.15, .09, "sine", music);
        if (index % 3 === 0) noiseBurst(.48, .025, 900, "lowpass", music);
      }
      if (selectedWorld === "street") {
        tone(base / 2, .19, .13, "square", music);
        if (index % 2 === 0) noiseBurst(.09, .10, 2600, "highpass", music);
      }
      if (selectedWorld === "dream") {
        tone(base * 1.5, 2.8, .09, "sine", music);
        tone(base * 1.006, 2.4, .055, "triangle", music);
      }
      if (selectedWorld === "cottage") {
        tone(base * 1.5, .72, .10, "sine", music);
        if (index % 4 === 0) tone(base * 2, .34, .065, "triangle", music);
        if (index % 3 === 0) noiseBurst(.32, .023, 2100, "lowpass", music);
      }
    }, profile.step);
  }

  function startMenuTrack() {
    if (!enabled || menuTimer || finalSilence) return;
    const notes = [146.83, 220, 293.66, 220, 164.81, 246.94, 329.63, 246.94];
    menuBus = context.createGain();
    menuBus.gain.value = 0;
    menuBus.connect(master);
    menuBus.gain.setTargetAtTime(.34, context.currentTime, .45);
    let step = 0;
    const playStep = () => {
      if (!enabled || !menuBus) return;
      const note = notes[step++ % notes.length];
      tone(note, .31, .19, "triangle", menuBus);
      tone(note / 2, .42, .12, "sine", menuBus);
      if (step % 4 === 0) noiseBurst(.16, .035, 1800, "highpass", menuBus);
    };
    playStep();
    menuTimer = setInterval(playStep, 470);
  }

  function stopMenuTrack() {
    if (menuTimer) clearInterval(menuTimer);
    menuTimer = null;
    if (!menuBus || !context) return;
    const bus = menuBus;
    menuBus = null;
    bus.gain.setTargetAtTime(.0001, context.currentTime, .12);
    setTimeout(() => bus.disconnect(), 700);
  }

  function startMenu() {
    selectedWorld = "";
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
    if (music) {
      music.disconnect();
      music = null;
    }
    startMenuTrack();
  }

  function startWorld(name) {
    selectedWorld = worlds[name] ? name : "";
    if (selectedWorld) {
      try {
        sessionStorage.setItem("reality-world", selectedWorld);
      } catch (error) {
        // Audio still works when browser storage is unavailable.
      }
    }
    stopMenuTrack();
    if (!started && enabled) started = true;
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    if (music) {
      music.disconnect();
      music = null;
    }
    startTrack(selectedWorld);
  }

  function setBlur(value) {
    const level = Math.max(0, Math.min(1, Number(value) || 0));
    if (Math.abs(level - lastBlur) < .015 || !music || !context || !enabled) return;
    lastBlur = level;
    const profile = worlds[selectedWorld];
    if (profile) music.gain.setTargetAtTime(profile.level * Math.pow(1 - level, 1.7), context.currentTime, .35);
  }

  function startProcessing() {
    if (!enabled || processingTimer || finalSilence) return;
    const notes = [261.63, 329.63, 392, 523.25, 392, 329.63];
    processingStep = 0;
    processingTimer = setInterval(() => {
      const note = notes[processingStep++ % notes.length];
      tone(note, .09, .035, "square");
      if (processingStep % 3 === 0) tone(note * 1.5, .12, .02, "triangle");
    }, 260);
  }

  function stopProcessing() {
    clearInterval(processingTimer);
    processingTimer = null;
  }

  function glassShatter() {
    if (!enabled || !setup()) return;
    noiseBurst(.42, .32, 7800, "highpass");
    tone(78, .24, .31, "sawtooth");
    for (let i = 0; i < 13; i++) {
      setTimeout(() => {
        if (!enabled || finalSilence) return;
        const now = context.currentTime;
        const shard = context.createOscillator();
        const envelope = context.createGain();
        const startFrequency = 1900 + Math.random() * 3500;
        shard.type = i % 3 === 0 ? "triangle" : "sine";
        shard.frequency.setValueAtTime(startFrequency, now);
        shard.frequency.exponentialRampToValueAtTime(260 + Math.random() * 900, now + .17 + Math.random() * .24);
        envelope.gain.setValueAtTime(.0001, now);
        envelope.gain.exponentialRampToValueAtTime(.16 + Math.random() * .09, now + .008);
        envelope.gain.exponentialRampToValueAtTime(.0001, now + .22 + Math.random() * .24);
        shard.connect(envelope).connect(master);
        shard.start(now);
        shard.stop(now + .5);
        shard.onended = () => {
          shard.disconnect();
          envelope.disconnect();
        };
      }, i * 27 + Math.random() * 65);
    }
  }

  function crash() {
    if (!enabled || finalSilence) return;
    stopProcessing();
    stopMenuTrack();
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    if (music && context) {
      music.gain.setTargetAtTime(0, context.currentTime, .12);
      setTimeout(() => {
        if (music) music.disconnect();
        music = null;
      }, 700);
    }
    glassShatter();
    noiseBurst(2.4, .4, 1800, "lowpass");
    tone(48, 3.2, .38, "sawtooth");
    tone(61.74, 2.6, .24, "square");
    const now = context.currentTime;
    const stalledTone = context.createOscillator();
    const stutter = context.createOscillator();
    const stutterDepth = context.createGain();
    const stalledGain = context.createGain();
    stalledTone.type = "sawtooth";
    stalledTone.frequency.value = 52;
    stutter.type = "square";
    stutter.frequency.value = 13;
    stutterDepth.gain.value = .08;
    stalledGain.gain.value = .095;
    stutter.connect(stutterDepth).connect(stalledGain.gain);
    stalledTone.connect(stalledGain).connect(master);
    stalledTone.start(now);
    stutter.start(now);
    stalledGain.gain.setTargetAtTime(.0001, now + 3.4, .12);
    stalledTone.stop(now + 4.4);
    stutter.stop(now + 4.4);
    stalledTone.onended = () => {
      stalledTone.disconnect();
      stutter.disconnect();
      stutterDepth.disconnect();
      stalledGain.disconnect();
    };
    for (let i = 0; i < 9; i++) {
      setTimeout(() => {
        tone(190 + i * 58, .16 + (i % 3) * .04, .25, "sawtooth");
        if (i % 2 === 0) noiseBurst(.12, .26, 5000, "highpass");
        if (i % 3 === 1) tone(1500 + i * 90, .035, .19, "square");
      }, i * 290);
    }
    setTimeout(() => {
      tone(880, .65, .32, "square");
      noiseBurst(.42, .32, 750, "lowpass");
    }, 2800);
    setTimeout(() => {
      tone(38, 1.1, .4, "sawtooth");
      noiseBurst(.7, .27, 1000, "lowpass");
    }, 3650);
  }

  function silence() {
    finalSilence = true;
    enabled = false;
    stopProcessing();
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
    stopMenuTrack();
    if (context && master) {
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setValueAtTime(0, context.currentTime);
      context.suspend();
    }
    if (music) music.disconnect();
    music = null;
    if (control) control.hidden = true;
  }

  function addControl() {
    if (!document.body || control) return;
    const style = document.createElement("style");
    style.textContent = "#world-audio-control{position:fixed;right:12px;bottom:12px;z-index:12000;display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:calc(100vw - 24px);padding:8px 10px;border:1px solid #ffffff70;border-radius:4px;background:#101419eF;color:#fff;font:11px/1.3 Arial, sans-serif;box-shadow:0 2px 12px #0006}#world-audio-control[hidden]{display:none}#world-audio-control button{border:1px solid #ffffff90;background:transparent;color:inherit;padding:5px 8px;font:700 10px Arial,sans-serif;cursor:pointer}#world-audio-control .warning{letter-spacing:.04em}";
    document.head.appendChild(style);
    control = document.createElement("div");
    control.id = "world-audio-control";
    warning = document.createElement("span");
    warning.className = "warning";
    warning.textContent = "TW: LOUD SOUNDS · Sharp crash and glass shatter. Lower volume before playing.";
    toggle = document.createElement("button");
    toggle.type = "button";
    toggle.id = "world-audio-toggle";
    toggle.textContent = "SOUND OFF";
    toggle.setAttribute("aria-pressed", "false");
    toggle.addEventListener("click", event => {
      event.stopPropagation();
      toggleSound();
      cue("click");
    });
    control.append(warning, toggle);
    document.body.appendChild(control);
  }

  function buttonCue(event) {
    const button = event.target.closest("button");
    if (!button || button.id === "world-audio-toggle") return;
    if (button.id === "audio") return;
    ensureEnabled();
    const id = button.id;
    if (id === "credits-button") {
      cue("ping");
    } else if (id === "start-button") {
      cue("click");
      cue("flicker");
      cue("intro");
    } else if (id === "confirm-button") {
      cue("click");
      cue("static");
    } else if (id === "restart-button") {
      cue("click");
      cue("static");
    } else if (id === "generate-button") {
      cue("click");
      startProcessing();
    } else if (id === "approve-button") {
      cue("approve");
    } else if (id === "delete-button") {
      cue("invalid");
    } else if (button.classList.contains("keyword") || button.classList.contains("core-card")) {
      cue("tap");
    } else if (button.classList.contains("bad") || button.classList.contains("ch") || button.dataset.kind === "unavailable") {
      cue("invalid");
    } else if (button.classList.contains("good") || button.classList.contains("street-option") || button.classList.contains("memory-option")) {
      cue("tap");
    } else if (id === "sbm" || id === "memory-submit" || id === "street-submit") {
      cue("approve");
      startProcessing();
    } else if (id === "goBtn") {
      cue("pop");
    } else {
      cue("click");
    }
  }

  function init() {
    addControl();
    document.addEventListener("click", buttonCue, true);
    const activateFromGesture = event => {
      if (event.target.closest && event.target.closest("#world-audio-toggle, #audio")) return;
      ensureEnabled();
    };
    document.addEventListener("pointerdown", activateFromGesture, { passive: true });
    document.addEventListener("touchstart", activateFromGesture, { passive: true });
    document.addEventListener("wheel", activateFromGesture, { passive: true });
    document.addEventListener("keydown", activateFromGesture);
    const pathWorld = pageWorld();
    if (pathWorld) selectedWorld = sessionStorage.getItem("reality-world") || pathWorld;
    setControlState();
  }

  window.worldAudio = {
    enable: ensureEnabled,
    toggle: toggleSound,
    playCue: cue,
    tone,
    startMenu,
    startWorld,
    setBlur,
    startProcessing,
    stopProcessing,
    crash,
    silence
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
