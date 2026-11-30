export class PacmanSoundManager {
  private enabled = false;
  private sounds: Record<string, HTMLAudioElement> = {};
  private eatingLooping = false;
  private sirenLooping = false;
  private wazaLooping = false;
  private ghostEatenLooping = false;

  constructor() {
    if (typeof window !== "undefined") {
      this.initSounds();
    }
  }

  private initSounds() {
    const list = [
      "ready",
      "eating",
      "eat-pill",
      "eat-ghost",
      "eat-fruit",
      "ghost-eaten",
      "siren",
      "waza",
      "die",
    ];
    for (const name of list) {
      try {
        const audio = new Audio(`/games/pacman/sound/${name}.mp3`);
        audio.preload = "auto";
        this.sounds[name] = audio;
      } catch {}
    }
  }

  setSoundEnabled(val: boolean): void {
    this.enabled = val;
    if (!val) {
      this.stopAllSound();
    }
  }

  isSoundEnabled(): boolean {
    return this.enabled;
  }

  playReadySound(): void {
    if (!this.enabled) return;
    this.playOneShot("ready");
  }

  playDieSound(): void {
    this.stopAllSound();
    if (!this.enabled) return;
    this.playOneShot("die");
  }

  playEatFruitSound(): void {
    if (!this.enabled) return;
    this.playOneShot("eat-fruit");
  }

  playEatPillSound(): void {
    if (!this.enabled) return;
    this.playOneShot("eat-pill");
  }

  playEatGhostSound(): void {
    if (!this.enabled) return;
    this.playOneShot("eat-ghost");
  }

  playEatingSound(): void {
    if (!this.enabled || this.eatingLooping) return;
    const a = this.sounds["eating"];
    if (a) {
      this.eatingLooping = true;
      a.loop = true;
      a.playbackRate = 1.35;
      a.currentTime = 0;
      a.play().catch(() => {});
    }
  }

  stopEatingSound(): void {
    this.eatingLooping = false;
    const a = this.sounds["eating"];
    if (a) {
      a.loop = false;
      a.pause();
      a.currentTime = 0;
    }
  }

  playSirenSound(): void {
    this.stopWazaSound();
    this.stopGhostEatenSound();
    if (!this.enabled || this.sirenLooping) return;
    const a = this.sounds["siren"];
    if (a) {
      this.sirenLooping = true;
      a.loop = true;
      a.currentTime = 0;
      a.play().catch(() => {});
    }
  }

  stopSirenSound(): void {
    this.sirenLooping = false;
    const a = this.sounds["siren"];
    if (a) {
      a.loop = false;
      a.pause();
      a.currentTime = 0;
    }
  }

  playWazaSound(): void {
    this.stopSirenSound();
    this.stopGhostEatenSound();
    if (!this.enabled || this.wazaLooping) return;
    const a = this.sounds["waza"];
    if (a) {
      this.wazaLooping = true;
      a.loop = true;
      a.currentTime = 0;
      a.play().catch(() => {});
    }
  }

  stopWazaSound(): void {
    this.wazaLooping = false;
    const a = this.sounds["waza"];
    if (a) {
      a.loop = false;
      a.pause();
      a.currentTime = 0;
    }
  }

  playGhostEatenSound(): void {
    this.stopSirenSound();
    this.stopWazaSound();
    if (!this.enabled || this.ghostEatenLooping) return;
    const a = this.sounds["ghost-eaten"];
    if (a) {
      this.ghostEatenLooping = true;
      a.loop = true;
      a.currentTime = 0;
      a.play().catch(() => {});
    }
  }

  stopGhostEatenSound(): void {
    this.ghostEatenLooping = false;
    const a = this.sounds["ghost-eaten"];
    if (a) {
      a.loop = false;
      a.pause();
      a.currentTime = 0;
    }
  }

  stopAllSound(): void {
    this.stopEatingSound();
    this.stopSirenSound();
    this.stopWazaSound();
    this.stopGhostEatenSound();
    for (const key of Object.keys(this.sounds)) {
      const a = this.sounds[key];
      if (a) {
        a.pause();
        a.currentTime = 0;
      }
    }
  }

  private playOneShot(name: string) {
    const a = this.sounds[name];
    if (a) {
      try {
        a.currentTime = 0;
        a.play().catch(() => {});
      } catch {}
    }
  }
}

export const pacmanSoundManager = new PacmanSoundManager();
export default pacmanSoundManager;
