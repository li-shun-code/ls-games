class VoicePlayerService {
  private audio: HTMLAudioElement | null = null;
  private muted = false;
  private currentKey: string | null = null;
  private listeners = new Set<() => void>();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
    this.notify();
  }

  getCurrentKey(): string | null {
    return this.currentKey;
  }

  play(audioKey?: string) {
    if (!audioKey) return;
    if (this.muted) return;
    this.stop();
    try {
      const url = `./assets/games/xiangqin-simulator/audio/${audioKey}.mp3`;
      const audio = new Audio(url);
      this.audio = audio;
      this.currentKey = audioKey;
      this.notify();
      audio.onended = () => {
        if (this.audio === audio) {
          this.currentKey = null;
          this.notify();
        }
      };
      audio.onerror = () => {
        if (this.audio === audio) {
          this.currentKey = null;
          this.notify();
        }
      };
      void audio.play().catch(() => {
        this.currentKey = null;
        this.notify();
      });
    } catch {
      this.currentKey = null;
      this.notify();
    }
  }

  stop() {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.audio = null;
    }
    this.currentKey = null;
    this.notify();
  }
}

export const voicePlayer = new VoicePlayerService();
