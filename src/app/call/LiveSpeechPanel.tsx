/**
 * @name LiveSpeechPanel.tsx
 * @functionality Shows, during a call, whether Bharosa or she is speaking (words and an icon, not colour alone).
 * @layer app (UI)
 * @see docs/voice-call.md (Call page), docs/decisions.md D72
 */
import type { JSX } from 'react';
import type { Lang } from '../../domain/types';
import { label } from '../components/text';
import { MicIcon, SpeakerIcon } from '../components/Icons';
import type { LiveSpeech } from './liveSpeech';

interface Props {
  live: LiveSpeech;
  micOn: boolean;
  lang: Lang;
}

export function LiveSpeechPanel({ live, micOn, lang }: Props): JSX.Element {
  const { agentSpeaking, callerSpeaking } = live;
  return (
    <div className="live-speech">
      <div className="speakers" role="status">
        <p className={agentSpeaking ? 'speaker is-on' : 'speaker'}>
          <SpeakerIcon size={20} />
          <span>{label(agentSpeaking ? 'ui_call_agent_speaking' : 'ui_call_agent_listening', lang)}</span>
        </p>
        {micOn && (
          <p className={callerSpeaking ? 'speaker is-on' : 'speaker'}>
            <MicIcon size={20} />
            <span>{label(callerSpeaking ? 'ui_call_you_speaking' : 'ui_call_you_quiet', lang)}</span>
          </p>
        )}
      </div>
    </div>
  );
}
