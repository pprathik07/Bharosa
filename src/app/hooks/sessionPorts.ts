/**
 * @name sessionPorts.ts
 * @functionality Builds the adapters one call uses, and joins a turn's reply lines into one utterance per language.
 * @layer app (UI)
 * @see docs/architecture.md §Ports, docs/decisions.md D39
 */
import { AudioElementPlayer, CloudSpeechOutput } from '../../adapters/cloudSpeechOutput';
import { SimulatedInput } from '../../adapters/simulatedInput';
import { SmsPreviewSender } from '../../adapters/smsPreviewSender';
import { TextOnlyOutput } from '../../adapters/textOnlyOutput';
import { TypedInput } from '../../adapters/typedInput';
import { WebSpeechInput } from '../../adapters/webSpeechInput';
import { WebSpeechOutput } from '../../adapters/webSpeechOutput';
import type { SpokenLine } from '../../domain/outputs';

export interface SessionPorts {
  mic: WebSpeechInput;
  demoMic: SimulatedInput;
  keyboard: TypedInput;
  voice: CloudSpeechOutput;
  sms: SmsPreviewSender;
}

export function createPorts(): SessionPorts {
  const local = 'speechSynthesis' in globalThis ? new WebSpeechOutput() : new TextOnlyOutput();
  return {
    mic: new WebSpeechInput(),
    demoMic: new SimulatedInput(),
    keyboard: new TypedInput(),
    voice: new CloudSpeechOutput(local, new AudioElementPlayer()),
    sms: new SmsPreviewSender(),
  };
}

/**
 * One utterance per turn sounds natural and, for server voices, costs one request instead of one
 * per line (the free Gemini tier allows a few per minute). A language change starts a new utterance.
 */
export function oneUtterancePerLanguage(lines: readonly SpokenLine[]): SpokenLine[] {
  return lines.reduce<SpokenLine[]>((joined, line) => {
    const last = joined.at(-1);
    if (last !== undefined && last.lang === line.lang) joined[joined.length - 1] = { ...last, text: `${last.text} ${line.text}` };
    else joined.push(line);
    return joined;
  }, []);
}
