/**
 * @name VoiceSettings.tsx
 * @functionality Browser-only "Set the voice" panel: read aloud on/off and Slow / Normal pace (D111). Call pace stays in agent/.env.
 * @layer app (UI)
 * @see docs/decisions.md D90, D91, D111
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { BROWSER_SPEECH_RATE, BROWSER_SPEECH_RATE_SLOW } from '../../adapters/webSpeechOutput';
import { CrossIcon } from './Icons';
import { label } from './text';
import { cx } from './ui';

export type VoicePace = 'slow' | 'normal';

export function paceRate(pace: VoicePace): number {
  return pace === 'slow' ? BROWSER_SPEECH_RATE_SLOW : BROWSER_SPEECH_RATE;
}

interface VoiceSettingsProps {
  lang: Lang;
  readAloud: boolean;
  pace: VoicePace;
  onReadAloud: (on: boolean) => void;
  onPace: (pace: VoicePace) => void;
  onClose: () => void;
}

const row = 'flex items-center justify-between gap-3';
const group = 'inline-flex items-center gap-1 rounded-md bg-surface-2 p-1';
const seg = 'min-h-11 rounded-sm px-3 text-sm font-bold';
const onSeg = 'bg-primary-fill text-on-primary';
const offSeg = 'text-muted';

export function VoiceSettings({ lang, readAloud, pace, onReadAloud, onPace, onClose }: VoiceSettingsProps): JSX.Element {
  return (
    <section className="absolute top-[calc(100%+8px)] right-0 z-20 grid w-[min(380px,calc(100vw-32px))] gap-3 rounded-lg border border-line-strong bg-surface p-4 shadow-pop" role="dialog" aria-label={label('ui_voice_settings', lang)}>
      <header className="flex items-center justify-between border-b border-line pb-2">
        <h2 className="text-md font-extrabold">{label('ui_voice_settings', lang)}</h2>
        {/* No close word exists in all three languages yet: the button is the panel's own toggle, named after it. */}
        <button
          type="button"
          className="inline-flex size-11 items-center justify-center rounded-sm text-muted hover:bg-surface-2"
          aria-label={label('ui_voice_settings', lang)}
          aria-expanded={true}
          onClick={onClose}
        >
          <CrossIcon size={20} />
        </button>
      </header>
      <div className={row}>
        <span className="text-md">{label('ui_voice_read_aloud', lang)}</span>
        <div className={group} role="group" aria-label={label('ui_voice_read_aloud', lang)}>
          <button
            type="button"
            className={cx(seg, readAloud ? onSeg : offSeg)}
            aria-pressed={readAloud}
            onClick={() => {
              onReadAloud(true);
            }}
          >
            {label('ui_on', lang)}
          </button>
          <button
            type="button"
            className={cx(seg, !readAloud ? onSeg : offSeg)}
            aria-pressed={!readAloud}
            onClick={() => {
              onReadAloud(false);
            }}
          >
            {label('ui_off', lang)}
          </button>
        </div>
      </div>
      <div className={row}>
        <span className="text-md">{label('ui_voice_pace', lang)}</span>
        <div className={group} role="group" aria-label={label('ui_voice_pace', lang)}>
          <button
            type="button"
            className={cx(seg, pace === 'slow' ? onSeg : offSeg)}
            aria-pressed={pace === 'slow'}
            onClick={() => {
              onPace('slow');
            }}
          >
            {label('ui_voice_slow', lang)}
          </button>
          <button
            type="button"
            className={cx(seg, pace === 'normal' ? onSeg : offSeg)}
            aria-pressed={pace === 'normal'}
            onClick={() => {
              onPace('normal');
            }}
          >
            {label('ui_voice_normal', lang)}
          </button>
        </div>
      </div>
    </section>
  );
}
