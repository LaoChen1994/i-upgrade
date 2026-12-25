// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Lazy-Loaded Audio Engine Proxy (Zero Critical-Path Bundle Weight)
// WebAudio cannot play prior to user gesture; full procedural synth loads
// asynchronously on idle or first interaction.
// ============================================================================

import type { TowerId } from '../data';
import type { AudioEngine as AudioEngineCore } from './AudioEngineCore';

export type GameAudioIntensity = 'title' | 'day' | 'night' | 'boss';

export interface AudioSettings {
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
}

export class AudioEngine {
  private core: AudioEngineCore | null = null;
  private loadingPromise: Promise<AudioEngineCore | null> | null = null;
  private unlocked = false;
  private disposed = false;
  private intensity: GameAudioIntensity = 'title';
  private settings: AudioSettings = {
    masterVolume: 0.72,
    sfxVolume: 0.85,
    musicVolume: 0.45,
    muted: false,
  };

  public preload(): Promise<AudioEngineCore | null> {
    if (this.disposed) return Promise.resolve(null);
    if (this.core) return Promise.resolve(this.core);
    if (!this.loadingPromise) {
      this.loadingPromise = import('./AudioEngineCore')
        .then((mod) => {
          if (this.disposed) return null;
          const inst = new mod.AudioEngine();
          inst.setMasterVolume(this.settings.masterVolume);
          inst.setSfxVolume(this.settings.sfxVolume);
          inst.setMusicVolume(this.settings.musicVolume);
          inst.setMuted(this.settings.muted);
          inst.setGameIntensity(this.intensity);
          if (this.unlocked) {
            inst.unlock();
          }
          this.core = inst;
          return inst;
        })
        .catch(() => null);
    }
    return this.loadingPromise;
  }

  private withCore(fn: (core: AudioEngineCore) => void): void {
    if (this.disposed) return;
    if (this.core) {
      fn(this.core);
    } else if (this.unlocked) {
      void this.preload().then((c) => {
        if (c && !this.disposed) fn(c);
      });
    }
  }

  public unlock(): void {
    this.unlocked = true;
    if (this.core) {
      this.core.unlock();
    } else {
      void this.preload();
    }
  }

  public setMasterVolume(v: number): void {
    this.settings.masterVolume = Math.max(0, Math.min(1, v));
    this.core?.setMasterVolume(this.settings.masterVolume);
  }

  public setSfxVolume(v: number): void {
    this.settings.sfxVolume = Math.max(0, Math.min(1, v));
    this.core?.setSfxVolume(this.settings.sfxVolume);
  }

  public setMusicVolume(v: number): void {
    this.settings.musicVolume = Math.max(0, Math.min(1, v));
    this.core?.setMusicVolume(this.settings.musicVolume);
  }

  public setMuted(m: boolean): void {
    this.settings.muted = m;
    this.core?.setMuted(m);
  }

  public getSettings(): AudioSettings {
    return this.core ? this.core.getSettings() : { ...this.settings };
  }

  public setGameIntensity(mode: GameAudioIntensity): void {
    this.intensity = mode;
    this.core?.setGameIntensity(mode);
  }

  public playRifleShot(): void { this.withCore((c) => c.playRifleShot()); }
  public playTurretShot(towerId: TowerId): void { this.withCore((c) => c.playTurretShot(towerId)); }
  public playExplosion(big = false): void { this.withCore((c) => c.playExplosion(big)); }
  public playTeslaZap(): void { this.withCore((c) => c.playTeslaZap()); }
  public playCryoPulse(): void { this.withCore((c) => c.playCryoPulse()); }
  public playHit(crit = false): void { this.withCore((c) => c.playHit(crit)); }
  public playEnemyDeath(isBoss = false, comboCount = 0): void { this.withCore((c) => c.playEnemyDeath(isBoss, comboCount)); }
  public playMineHit(): void { this.withCore((c) => c.playMineHit()); }
  public playPickup(kind: 'scrap' | 'crystal' | 'xp' | 'heal' | string): void { this.withCore((c) => c.playPickup(kind)); }
  public playBuild(): void { this.withCore((c) => c.playBuild()); }
  public playUpgrade(): void { this.withCore((c) => c.playUpgrade()); }
  public playSell(): void { this.withCore((c) => c.playSell()); }
  public playDash(): void { this.withCore((c) => c.playDash()); }
  public playOrbitalStrike(): void { this.withCore((c) => c.playOrbitalStrike()); }
  public playOverclock(): void { this.withCore((c) => c.playOverclock()); }
  public playLevelUp(): void { this.withCore((c) => c.playLevelUp()); }
  public playCardPick(): void { this.withCore((c) => c.playCardPick()); }
  public playWaveStart(isBoss = false): void { this.withCore((c) => c.playWaveStart(isBoss)); }
  public playWaveClear(): void { this.withCore((c) => c.playWaveClear()); }
  public playUiClick(): void { this.withCore((c) => c.playUiClick()); }
  public playError(): void { this.withCore((c) => c.playError()); }
  public playAlert(): void { this.withCore((c) => c.playAlert()); }
  public playVictory(): void { this.withCore((c) => c.playVictory()); }
  public playDefeat(): void { this.withCore((c) => c.playDefeat()); }
  public playRailgunShot(): void { this.withCore((c) => c.playRailgunShot()); }
  public playShotgunBlast(): void { this.withCore((c) => c.playShotgunBlast()); }
  public playBeamTick(): void { this.withCore((c) => c.playBeamTick()); }
  public playRocketLaunch(): void { this.withCore((c) => c.playRocketLaunch()); }
  public playRelayCaptured(): void { this.withCore((c) => c.playRelayCaptured()); }
  public playWeaponSwitch(): void { this.withCore((c) => c.playWeaponSwitch()); }
  public playDroneWhir(): void { this.withCore((c) => c.playDroneWhir()); }
  public playForgeUpgrade(rank: number): void { this.withCore((c) => c.playForgeUpgrade(rank)); }
  public playSolarLance(): void { this.withCore((c) => c.playSolarLance()); }
  public playDysonMatrix(): void { this.withCore((c) => c.playDysonMatrix()); }
  public playSuperlaserLockon(): void { this.withCore((c) => c.playSuperlaserLockon()); }
  public playSuperlaserFire(): void { this.withCore((c) => c.playSuperlaserFire()); }
  public playBastionFire(): void { this.withCore((c) => c.playBastionFire()); }
  public playVaultAwaken(): void { this.withCore((c) => c.playVaultAwaken()); }
  public playVaultUnlock(): void { this.withCore((c) => c.playVaultUnlock()); }
  public playComboMilestone(count: number): void { this.withCore((c) => c.playComboMilestone(count)); }
  public playFeverStart(): void { this.withCore((c) => c.playFeverStart()); }
  public playWaveGrade(grade: 'S' | 'A' | 'B'): void { this.withCore((c) => c.playWaveGrade(grade)); }
  public playGoldenLootSpawn(): void { this.withCore((c) => c.playGoldenLootSpawn()); }
  public playJackpotFanfare(): void { this.withCore((c) => c.playJackpotFanfare()); }
  public playBountyComplete(): void { this.withCore((c) => c.playBountyComplete()); }
  public playSynergyReaction(kind: 'brittle' | 'thermal'): void { this.withCore((c) => c.playSynergyReaction(kind)); }
  public playPrepCountdownTick(secondsLeft: number): void { this.withCore((c) => c.playPrepCountdownTick(secondsLeft)); }

  public dispose(): void {
    this.disposed = true;
    this.core?.dispose();
    this.core = null;
  }
}

export const audioEngine = new AudioEngine();
