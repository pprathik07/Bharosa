/**
 * @name sessionPorts.ts
 * @functionality Builds the adapters one call uses, and speaks a turn: approved clips for the whole turn, else one utterance per language.
 * @layer app (UI)
 * @see docs/architecture.md §Ports, docs/decisions.md D39, D48
 */
import { ClipSpeechOutput } from '../../adapters/clipSpeechOutput';
import { AudioElementPlayer, CloudSpeechOutput } from '../../adapters/cloudSpeechOutput';
import { SimulatedInput } from '../../adapters/simulatedInput';
import { SmsPreviewSender } from '../../adapters/smsPreviewSender';
import { TextOnlyOutput } from '../../adapters/textOnlyOutput';
import { TypedInput } from '../../adapters/typedInput';
import { WebSpeechInput } from '../../adapters/webSpeechInput';
import { WebSpeechOutput } from '../../adapters/webSpeechOutput';
import type { ClipManifest } from '../../conversation/clips';
import { clipsForTurn } from '../../conversation/clips';
import type { SpokenLine } from '../../domain/outputs';

export interface SessionPorts {
  mic: WebSpeechInput;
  demoMic: SimulatedInput;
  keyboard: TypedInput;
  voice: CloudSpeechOutput;
  clips: ClipSpeechOutput;
  sms: SmsPreviewSender;
  /** Present when the device has speechSynthesis; used only to set browser pace (D111). */
  deviceVoice: WebSpeechOutput | null;
}

export function createPorts(): SessionPorts {
  const deviceVoice = 'speechSynthesis' in globalThis ? new WebSpeechOutput() : null;
  const local = deviceVoice ?? new TextOnlyOutput();
  return {
    mic: new WebSpeechInput(),
    demoMic: new SimulatedInput(),
    keyboard: new TypedInput(),
    voice: new CloudSpeechOutput(local, new AudioElementPlayer()),
    clips: new ClipSpeechOutput(new AudioElementPlayer()),
    sms: new SmsPreviewSender(),
    deviceVoice,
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

/** Approved clips when every line of the turn has one (D48); otherwise the device or server voice. */
export async function speakTurn(ports: SessionPorts, manifest: ClipManifest, lines: readonly SpokenLine[], isCurrent: () => boolean): Promise<void> {
  const clips = clipsForTurn(lines, manifest);
  if (clips !== null && (await ports.clips.playAll(clips.map((clip) => clip.file), isCurrent))) return;
  for (const line of oneUtterancePerLanguage(lines)) {
    if (!isCurrent()) return;
    await ports.voice.speak(line);
  }
}
