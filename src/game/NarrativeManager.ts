// ============================================================================
// LAST BEACON: ASHES OF TERRA (《最后信标：地球余烬》)
// Narrative Comms Queue (A.R.I.A. / Echo-7 / Orbital-CMD) & Field Log Toasts
// ============================================================================

import {
  BOSS_ENCOUNTER_COMMS,
  MECH_ARIA_BRIEFINGS,
  MECH_BOSS_RESPONSE_COMMS,
  MECH_DEPLOYMENT_COMMS,
  NARRATIVE_TRANSMISSIONS,
  type BossEncounterId,
  type FieldLogEntry,
  type MechId,
  type NarrativeTransmission,
  type ScriptedRadioLine,
  type TransmissionTrigger,
} from '../data';

const MAX_TRANSMISSION_QUEUE = 4;
const DEFAULT_CUSTOM_DURATION_SEC = 5.5;
const DEFAULT_LOG_TOAST_DURATION_SEC = 6.5;

const REPEATABLE_TRIGGERS = new Set<TransmissionTrigger>(['relic_discovered']);

export class NarrativeManager {
  private activeTransmission: NarrativeTransmission | null = null;
  private activeTimer = 0;
  private queue: NarrativeTransmission[] = [];
  private firedIds = new Set<string>();

  private activeLogToast: FieldLogEntry | null = null;
  private logToastTimer = 0;
  private logToastQueue: Array<{ log: FieldLogEntry; durationSec: number }> = [];

  private customSeq = 0;
  private firedBossEncounterKeys = new Set<string>();

  public reset(): void {
    this.activeTransmission = null;
    this.activeTimer = 0;
    this.queue = [];
    this.firedIds.clear();
    this.firedBossEncounterKeys.clear();
    this.activeLogToast = null;
    this.logToastTimer = 0;
    this.logToastQueue = [];
    this.customSeq = 0;
  }

  public triggerMechDeployment(mechId: MechId): void {
    const pilotLine = MECH_DEPLOYMENT_COMMS[mechId] ?? MECH_DEPLOYMENT_COMMS.echo7;
    const ariaBrief = MECH_ARIA_BRIEFINGS[mechId] ?? MECH_ARIA_BRIEFINGS.echo7;

    if (!this.firedIds.has(pilotLine.id)) {
      this.firedIds.add(pilotLine.id);
      this.enqueueTransmission(this.toTransmission(pilotLine, 'intro'));
    }
    if (!this.firedIds.has(ariaBrief.id)) {
      this.firedIds.add(ariaBrief.id);
      this.enqueueTransmission(this.toTransmission(ariaBrief, 'intro'));
    }
  }

  public triggerBossEncounter(
    bossId: BossEncounterId,
    mechId: MechId,
    waveNumber?: number
  ): void {
    const bossLine = BOSS_ENCOUNTER_COMMS[bossId];
    if (!bossLine) return;

    const dedupeKey = `${bossId}:${waveNumber ?? 0}`;
    if (this.firedBossEncounterKeys.has(dedupeKey)) return;
    this.firedBossEncounterKeys.add(dedupeKey);

    // Clear stale non-urgent chatter so the boss warning + pilot retort play cleanly
    this.queue = this.queue.filter((item) => item.priority === 'urgent');

    const suffix = waveNumber !== undefined ? `_w${waveNumber}` : `_${++this.customSeq}`;
    this.enqueueTransmission(this.toTransmission(bossLine, 'wave_start', suffix));

    const mechResponses = MECH_BOSS_RESPONSE_COMMS[mechId] ?? MECH_BOSS_RESPONSE_COMMS.echo7;
    const pilotRetort = mechResponses[bossId];
    if (pilotRetort) {
      this.enqueueTransmission(this.toTransmission(pilotRetort, 'wave_start', suffix));
    }
  }

  public trigger(trigger: TransmissionTrigger, waveNumber?: number): void {
    const candidate = this.resolveTransmission(trigger, waveNumber);
    if (!candidate) return;

    const isRepeatable = REPEATABLE_TRIGGERS.has(trigger);
    if (!isRepeatable) {
      if (this.firedIds.has(candidate.id)) return;
      this.firedIds.add(candidate.id);
    }

    if (trigger === 'victory' || trigger === 'defeat') {
      this.queue = [];
    }

    this.enqueueTransmission(candidate);
  }

  public triggerCustom(
    speaker: NarrativeTransmission['speaker'],
    speakerTitle: string,
    text: string,
    durationSec = DEFAULT_CUSTOM_DURATION_SEC,
    priority: 'normal' | 'urgent' = 'normal'
  ): void {
    const cleanDuration =
      Number.isFinite(durationSec) && durationSec > 0
        ? durationSec
        : DEFAULT_CUSTOM_DURATION_SEC;

    this.customSeq += 1;
    const customTx: NarrativeTransmission = {
      id: `custom_tx_${this.customSeq}`,
      speaker,
      speakerTitle,
      trigger: 'intro',
      text,
      durationSec: cleanDuration,
      priority,
    };

    this.enqueueTransmission(customTx);
  }

  public showFieldLogToast(
    log: FieldLogEntry,
    durationSec = DEFAULT_LOG_TOAST_DURATION_SEC
  ): void {
    const cleanDuration =
      Number.isFinite(durationSec) && durationSec > 0
        ? durationSec
        : DEFAULT_LOG_TOAST_DURATION_SEC;

    if (this.activeLogToast?.id === log.id) {
      this.logToastTimer = cleanDuration;
      return;
    }
    if (this.logToastQueue.some((item) => item.log.id === log.id)) {
      return;
    }

    if (!this.activeLogToast) {
      this.activeLogToast = log;
      this.logToastTimer = cleanDuration;
    } else {
      this.logToastQueue.push({ log, durationSec: cleanDuration });
    }
  }

  public update(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;

    if (this.activeTransmission) {
      this.activeTimer -= dt;
      if (this.activeTimer <= 0) {
        this.advanceTransmissionQueue();
      }
    }

    if (this.activeLogToast) {
      this.logToastTimer -= dt;
      if (this.logToastTimer <= 0) {
        const nextToast = this.logToastQueue.shift();
        if (nextToast) {
          this.activeLogToast = nextToast.log;
          this.logToastTimer = nextToast.durationSec;
        } else {
          this.activeLogToast = null;
          this.logToastTimer = 0;
        }
      }
    }
  }

  public getActiveTransmission(): NarrativeTransmission | null {
    return this.activeTransmission;
  }

  public getActiveLogToast(): FieldLogEntry | null {
    return this.activeLogToast;
  }

  public dismissTransmission(): void {
    if (!this.activeTransmission) return;
    this.advanceTransmissionQueue();
  }

  private toTransmission(
    line: ScriptedRadioLine,
    trigger: TransmissionTrigger,
    idSuffix = ''
  ): NarrativeTransmission {
    return {
      id: `${line.id}${idSuffix}`,
      speaker: line.speaker,
      speakerTitle: line.speakerTitle,
      trigger,
      text: line.text,
      durationSec: line.durationSec,
      priority: line.priority,
    };
  }

  private resolveTransmission(
    trigger: TransmissionTrigger,
    waveNumber?: number
  ): NarrativeTransmission | null {
    const matches = NARRATIVE_TRANSMISSIONS.filter((tx) => tx.trigger === trigger);
    if (matches.length === 0) return null;

    // Special handling for dual low_beacon_hp thresholds (50% then 25%)
    if (trigger === 'low_beacon_hp') {
      if (waveNumber !== undefined) {
        const preferredId =
          waveNumber <= 25 ? 'aria_low_beacon_25' : 'aria_low_beacon_50';
        const targeted = matches.find((tx) => tx.id === preferredId);
        if (targeted && !this.firedIds.has(targeted.id)) {
          return targeted;
        }
      }
      return matches.find((tx) => !this.firedIds.has(tx.id)) ?? null;
    }

    // Wave-indexed triggers match exact waveNumber
    if (waveNumber !== undefined) {
      const exact = matches.find((tx) => tx.waveNumber === waveNumber);
      if (exact) return exact;
      // If a wave-specific trigger has no scripted line for this wave, stay quiet
      if (
        trigger === 'wave_start' ||
        trigger === 'wave_clear' ||
        trigger === 'endless_milestone'
      ) {
        return null;
      }
    }

    return matches.find((tx) => tx.waveNumber === undefined) ?? matches[0] ?? null;
  }

  private enqueueTransmission(tx: NarrativeTransmission): void {
    const duration =
      Number.isFinite(tx.durationSec) && tx.durationSec > 0
        ? tx.durationSec
        : DEFAULT_CUSTOM_DURATION_SEC;

    if (!this.activeTransmission) {
      this.activeTransmission = tx;
      this.activeTimer = duration;
      return;
    }

    // Urgent transmissions interrupt immediately
    if (tx.priority === 'urgent') {
      this.activeTransmission = tx;
      this.activeTimer = duration;
      return;
    }

    // Avoid duplicate queued normal transmissions
    if (
      this.activeTransmission.id === tx.id ||
      this.queue.some((queued) => queued.id === tx.id)
    ) {
      return;
    }

    if (this.queue.length >= MAX_TRANSMISSION_QUEUE) {
      this.queue.shift();
    }
    this.queue.push(tx);
  }

  private advanceTransmissionQueue(): void {
    const next = this.queue.shift();
    if (next) {
      this.activeTransmission = next;
      this.activeTimer =
        Number.isFinite(next.durationSec) && next.durationSec > 0
          ? next.durationSec
          : DEFAULT_CUSTOM_DURATION_SEC;
    } else {
      this.activeTransmission = null;
      this.activeTimer = 0;
    }
  }
}
