/**
 * @name useSession.ts
 * @functionality Session hook: wires ports to the reducer, shows effects, speaks, runs demo paths.
 * @layer app (UI composition root)
 * @see docs/system-design.md §2
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MemoryLogger } from '../../adapters/memoryLogger';
import type { ClipManifest } from '../../conversation/clips';
import { EMPTY_MANIFEST, readClipManifest } from '../../conversation/clips';
import type { Effect } from '../../conversation/effects';
import type { SessionEvent } from '../../conversation/events';
import type { MachineContext } from '../../conversation/machine';
import { reduce } from '../../conversation/machine';
import { foundAScheme } from '../../conversation/outputs';
import { phrase } from '../../conversation/phrases';
import type { SessionState } from '../../conversation/state';
import { initialState } from '../../conversation/state';
import type { SpokenLine, StateName } from '../../domain/outputs';
import type { FactKey, Lang, Scheme } from '../../domain/types';
import type { Lexicon } from '../../extraction/lexicon';
import { RuleBasedExtractor } from '../../extraction/ruleBasedExtractor';
import { extractWithModel, useServerFeatures } from '../aiExtraction';
import { createPorts, speakTurn } from './sessionPorts';
import { useBrowserVoice } from './useBrowserVoice';
import { createDemoTimers, demoAfterTyped, questionOf } from './demoRun';
import type { DemoState, SessionView, TranscriptEntry } from './sessionView';
import { emptyView, nextEcho } from './sessionView';
import { smoothEffects } from '../../conversation/smoothLines';
import type { DemoPathId } from '../../i18n/samples';
import { DEMO_PATHS } from '../../i18n/samples';
import type { SpeechInputError, Transcript } from '../../ports/speechInput';

// How long a scripted demo answer "listens" before it plays, so the mic states are visible.
const DEMO_LISTEN_MS = 1200;

export type { DemoState, Echo, SessionView, TranscriptEntry } from './sessionView';

export interface Session {
  view: SessionView;
  sessionsWithScheme: number;
  /** True when the optional key-gated model extractor is reachable (D2, D36). */
  aiExtraction: boolean;
  /** True when the optional server voice can speak languages this device has no voice for (D39). */
  serverSpeech: boolean;
  micAvailable: boolean;
  tapMic: () => void;
  submitText: (text: string) => void;
  startCall: () => void;
  stopCall: () => void;
  replay: () => void;
  reopen: (fact: FactKey) => void;
  chooseDemo: (path: DemoPathId | null) => void;
  toggleMicBlocked: () => void;
  /** Resets to the start screen; with autoStart the new call begins at once. */
  startOver: (lang: Lang, autoStart?: boolean) => void;
  /** Browser TTS on/off (D111); lines still show as text. */
  readAloud: boolean;
  setReadAloud: (on: boolean) => void;
  /** Browser voice pace Slow / Normal (D111). */
  setSpeechRate: (rate: number) => void;
}

function confirmedFact(effects: readonly Effect[]): FactKey | null {
  for (const effect of effects) {
    if (effect.type === 'LOG' && effect.event.type === 'fact_status' && effect.event.status === 'confirmed') return effect.event.fact;
  }
  return null;
}

/** States whose next transcript is the free description (the reducer sends both to describe()). */
const DESCRIBING: readonly StateName[] = ['GREETING', 'DESCRIBE'];

function isMicRefusal(error: SpeechInputError): boolean {
  return error.kind === 'not_allowed' || error.kind === 'unsupported';
}

/** Composition root for one conversation: wires the ports to the pure reducer and runs its effects. */
export function useSession(schemes: readonly Scheme[], lexicon: Lexicon, defaultLang: Lang): Session {
  const ports = useMemo(createPorts, []);
  const server = useServerFeatures();
  const aiExtraction = server.model;
  useEffect(() => {
    ports.voice.enable(server.speech);
  }, [ports, server.speech]);
  const clipManifest = useRef<ClipManifest>(EMPTY_MANIFEST);
  useEffect(() => {
    void ports.clips.loadManifest().then((raw) => (clipManifest.current = readClipManifest(raw)));
  }, [ports]);
  const ctx = useMemo<MachineContext>(() => ({ schemes, lexicon, extractor: new RuleBasedExtractor(lexicon), phrase, channel: 'web' }), [schemes, lexicon]);

  const noDemo: DemoState = { path: null, step: 0, micBlocked: false };
  const [view, setView] = useState<SessionView>(() => emptyView(defaultLang, noDemo));
  // Calls in this tab that found at least one scheme; memory only, gone with the tab (D19).
  const [sessionsWithScheme, setSessionsWithScheme] = useState(0);
  const countedRef = useRef(new Set<number>());
  const countFoundScheme = useCallback((session: number) => {
    if (countedRef.current.has(session)) return;
    countedRef.current.add(session);
    setSessionsWithScheme((n) => n + 1);
  }, []);
  const stateRef = useRef<SessionState>(initialState(defaultLang));
  const loggerRef = useRef(new MemoryLogger());
  const sessionRef = useRef(0);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  // Hands-free (D43): one tap on the mic, then it listens again after every reply until something stops it.
  const handsFreeRef = useRef(false);
  // A scripted answer still "listening" must never land on the next question (D109 (5)).
  const demoTimers = useRef(createDemoTimers((fn, ms) => window.setTimeout(fn, ms), (id) => { window.clearTimeout(id); })).current;
  const cancelDemo = useCallback((): boolean => {
    const inFlight = demoTimers.cancel();
    if (inFlight) ports.demoMic.stop();
    return inFlight;
  }, [demoTimers, ports]);
  // Her last typed answer, settled against the script once the reducer has taken it.
  const typedTurnRef = useRef<{ inFlight: boolean; before: string } | null>(null);
  const resumeRef = useRef<() => void>(() => undefined);
  const speechRef = useRef(0);
  const nextIdRef = useRef(0);

  const patch = useCallback((session: number, change: (v: SessionView) => SessionView) => {
    if (session === sessionRef.current) setView(change);
  }, []);

  const addEntry = useCallback(
    (session: number, who: TranscriptEntry['who'], text: string, lang: Lang) => {
      nextIdRef.current += 1;
      const entry: TranscriptEntry = { id: nextIdRef.current, who, text, lang };
      patch(session, (v) => ({ ...v, entries: [...v.entries, entry] }));
    },
    [patch],
  );

  /** Applies a turn's effects to the screen at once, in order, and returns the lines still to be spoken. */
  const apply = useCallback(
    (effects: readonly Effect[], session: number): SpokenLine[] => {
      const lines: SpokenLine[] = [];
      for (const effect of effects) {
        switch (effect.type) {
          case 'SPEAK':
            addEntry(session, 'agent', effect.line.text, effect.line.lang);
            if (effect.line.fallbackLanguageUsed) patch(session, (v) => ({ ...v, fallbackUsed: true }));
            lines.push(effect.line);
            break;
          case 'SHOW_FACTS':
            patch(session, (v) => ({ ...v, rows: effect.rows }));
            break;
          case 'SHOW_RESULTS':
            patch(session, (v) => ({ ...v, cards: effect.cards }));
            if (foundAScheme(effect.cards)) countFoundScheme(session);
            break;
          case 'SHOW_SMS':
            ports.sms.prepare(effect.preview);
            patch(session, (v) => ({ ...v, sms: effect.preview }));
            break;
          case 'SHOW_INPUT_HELP':
            patch(session, (v) => ({ ...v, inputHelp: true }));
            break;
          case 'LOG':
            loggerRef.current.log(effect.event);
            patch(session, (v) => ({ ...v, logs: [...loggerRef.current.events()] }));
            break;
          case 'STOP_LISTENING':
            ports.mic.stop();
            patch(session, (v) => ({ ...v, listening: false }));
            break;
        }
      }
      return lines;
    },
    [addEntry, countFoundScheme, patch, ports],
  );

  const { readAloud, setReadAloud, setSpeechRate, shouldSpeak } = useBrowserVoice(ports);

  /** Speaks one turn's lines in order. A newer turn or session silences what is left (the text stays on screen). */
  const speak = useCallback(
    async (lines: readonly SpokenLine[], session: number, asked = false): Promise<void> => {
      speechRef.current += 1;
      const generation = speechRef.current;
      const current = (): boolean => generation === speechRef.current && session === sessionRef.current;
      if (lines.length === 0) return;
      // Recognition stays off while the app talks, so it never hears itself (D15).
      ports.mic.stop();
      // Read aloud off: text stays on screen; listening can resume at once (D111). Her own Replay still plays.
      if (!asked && !shouldSpeak()) {
        patch(session, (v) => ({ ...v, speaking: false, listening: false }));
        resumeRef.current();
        return;
      }
      patch(session, (v) => ({ ...v, speaking: true, listening: false }));
      await speakTurn(ports, clipManifest.current, lines, current);
      if (!current()) return;
      patch(session, (v) => ({ ...v, speaking: false }));
      resumeRef.current();
    },
    [patch, ports, shouldSpeak],
  );

  const dispatch = useCallback(
    (event: SessionEvent) => {
      const session = sessionRef.current;
      let next: ReturnType<typeof reduce>;
      try {
        next = reduce(stateRef.current, event, ctx);
      } catch (error) {
        // A bug must never leave a silent, frozen call: say so on screen and keep the call where it was.
        console.error(error);
        patch(session, (v) => ({ ...v, failed: true, thinking: false }));
        return;
      }
      stateRef.current = next.state;
      const typed = event.type === 'USER_TRANSCRIPT' ? typedTurnRef.current : null;
      typedTurnRef.current = event.type === 'USER_TRANSCRIPT' ? null : typedTurnRef.current;
      const moved = typed !== null && questionOf(next.state.state, next.state.currentFact) !== typed.before;
      const confirmed = confirmedFact(next.effects);
      patch(session, (v) => ({
        ...v,
        failed: false,
        thinking: false,
        stateName: next.state.state,
        lang: next.state.lang,
        currentFact: next.state.currentFact,
        skipped: next.state.skipped,
        demo: typed === null ? v.demo : demoAfterTyped(v.demo, typed.inFlight, moved),
        echo: nextEcho(
          v.echo,
          confirmed !== null && event.type === 'USER_TRANSCRIPT' ? { fact: confirmed, quote: event.transcript.text } : null,
          event.type === 'REOPEN_FACT',
          next.state.state,
        ),
      }));
      // Acknowledgements and read-back sentences are added after the reducer, never inside it (D94).
      const lines = apply(smoothEffects(next.effects, ctx.phrase, next.state.lang), session);
      if (lines.length > 0) patch(session, (v) => ({ ...v, prompt: lines }));
      void speak(lines, session);
    },
    [apply, ctx, patch, speak],
  );

  const silence = useCallback(() => {
    speechRef.current += 1;
    ports.voice.cancel();
    ports.clips.cancel();
    setView((v) => ({ ...v, speaking: false }));
  }, [ports]);

  const onTranscript = useCallback(
    (transcript: Transcript) => {
      const session = sessionRef.current;
      silence();
      patch(session, (v) => ({ ...v, listening: false, interim: '', thinking: true }));
      if (transcript.text.trim() !== '') addEntry(session, 'user', transcript.text, stateRef.current.lang);
      // Answers are handled in order: one given while the model reads the description waits for it instead of being lost.
      queueRef.current = queueRef.current.then(async () => {
        if (sessionRef.current !== session) return;
        const before = stateRef.current;
        if (!aiExtraction || !DESCRIBING.includes(before.state)) {
          dispatch({ type: 'USER_TRANSCRIPT', transcript });
          return;
        }
        // Only the free description goes to the model, and only as `heard` facts.
        const { extraction } = await extractWithModel(transcript.text, before.lang, ctx.extractor);
        if (sessionRef.current === session) dispatch({ type: 'USER_TRANSCRIPT', transcript, extraction });
      });
    },
    [addEntry, aiExtraction, ctx, dispatch, patch, silence],
  );

  const onError = useCallback(
    (error: SpeechInputError) => {
      // Silence, a refusal or a network error ends hands-free, so it never loops on its own.
      handsFreeRef.current = false;
      setView((v) => ({ ...v, listening: false, interim: '', micBlocked: v.micBlocked || isMicRefusal(error) }));
      dispatch({ type: 'USER_ERROR', error });
    },
    [dispatch],
  );

  const startOver = useCallback(
    (lang: Lang, autoStart = false) => {
      sessionRef.current += 1;
      handsFreeRef.current = false;
      cancelDemo();
      typedTurnRef.current = null;
      silence();
      ports.mic.stop();
      loggerRef.current = new MemoryLogger();
      stateRef.current = initialState(lang);
      setView((v) => emptyView(lang, v.demo));
      if (autoStart) dispatch({ type: 'SESSION_START' });
    },
    [cancelDemo, dispatch, ports, silence],
  );

  const handlersRef = useRef({ onTranscript, onError });
  handlersRef.current = { onTranscript, onError };

  const wired = useRef(false);
  useEffect(() => {
    // Ports keep their listeners for the page's life (registered once, even under StrictMode);
    // the ref always points at the latest handlers.
    if (wired.current) return;
    wired.current = true;
    for (const input of [ports.mic, ports.demoMic, ports.keyboard]) {
      input.onTranscript((t) => {
        handlersRef.current.onTranscript(t);
      });
    }
    for (const input of [ports.mic, ports.demoMic]) {
      input.onError((e) => {
        handlersRef.current.onError(e);
      });
    }
    ports.mic.onInterim((text) => {
      setView((v) => (v.listening ? { ...v, interim: text } : v));
    });
  }, [ports]);

  // Started by a click, not on load: browsers only allow speech after a user gesture.
  const startCall = useCallback(() => {
    dispatch({ type: 'SESSION_START' });
  }, [dispatch]);

  const replay = useCallback(() => {
    void speak(view.prompt, sessionRef.current, true);
  }, [speak, view.prompt]);

  const playDemoStep = useCallback(() => {
    const path = DEMO_PATHS.find((p) => p.id === view.demo.path);
    const step = path?.steps[view.lang === 'te' ? 'te' : 'en'][view.demo.step];
    if (step === undefined) return;
    const session = sessionRef.current;
    setView((v) => ({ ...v, listening: true, demo: { ...v.demo, step: v.demo.step + 1 } }));
    ports.demoMic.start(stateRef.current.lang);
    // Reveal the scripted words one by one, as a live recogniser would, then deliver the final transcript.
    const words = step.text.split(/\s+/);
    words.forEach((_, i) => {
      demoTimers.schedule(() => {
        if (session === sessionRef.current) setView((v) => ({ ...v, interim: words.slice(0, i + 1).join(' ') }));
      }, (DEMO_LISTEN_MS * i) / words.length);
    });
    demoTimers.schedule(() => {
      demoTimers.done();
      if (session !== sessionRef.current) return;
      ports.demoMic.say(step.text, step.confidence ?? 0.9, 'speech');
      ports.demoMic.stop();
    }, DEMO_LISTEN_MS + 250);
  }, [demoTimers, ports, view.demo.path, view.demo.step, view.lang]);

  const tapMic = useCallback(() => {
    if (view.listening) {
      handsFreeRef.current = false;
      cancelDemo();
      ports.mic.stop();
      setView((v) => ({ ...v, listening: false, interim: '' }));
      return;
    }
    if (view.speaking || stateRef.current.state === 'CLOSED') return;
    if (view.demo.micBlocked) {
      ports.demoMic.fail('not_allowed');
      return;
    }
    handsFreeRef.current = true;
    if (view.demo.path !== null) {
      playDemoStep();
      return;
    }
    setView((v) => ({ ...v, listening: true }));
    ports.mic.start(stateRef.current.lang);
  }, [cancelDemo, playDemoStep, ports, view.demo.micBlocked, view.demo.path, view.listening, view.speaking]);

  // After each reply: listen again (or play the next scripted answer) while hands-free is on and the call is open.
  resumeRef.current = () => {
    if (!handsFreeRef.current || stateRef.current.state === 'CLOSED' || view.demo.micBlocked) {
      handsFreeRef.current = false;
      return;
    }
    if (view.demo.path !== null) {
      playDemoStep();
      return;
    }
    setView((v) => ({ ...v, listening: true }));
    ports.mic.start(stateRef.current.lang);
  };

  const submitText = useCallback(
    (text: string) => {
      if (stateRef.current.state === 'CLOSED') return;
      // Typing means she chose the keyboard: stop listening for her.
      handsFreeRef.current = false;
      typedTurnRef.current = { inFlight: cancelDemo(), before: questionOf(stateRef.current.state, stateRef.current.currentFact) };
      setView((v) => ({ ...v, listening: false, interim: '' }));
      ports.mic.stop();
      ports.keyboard.start(stateRef.current.lang);
      ports.keyboard.submit(text);
    },
    [cancelDemo, ports],
  );

  // Stop goes through the conversation like a spoken stop word, so it is logged and acknowledged the same way.
  const stopCall = useCallback(() => {
    submitText(phrase('ui_stop', stateRef.current.lang).text);
  }, [submitText]);

  const reopen = useCallback(
    (fact: FactKey) => {
      silence();
      dispatch({ type: 'REOPEN_FACT', fact });
    },
    [dispatch, silence],
  );

  const chooseDemo = useCallback(
    (path: DemoPathId | null) => {
      cancelDemo();
      setView((v) => ({ ...v, listening: false, interim: '', demo: { ...v.demo, path, step: 0 } }));
    },
    [cancelDemo],
  );

  const toggleMicBlocked = useCallback(() => {
    setView((v) => {
      const micBlocked = !v.demo.micBlocked;
      return { ...v, micBlocked, demo: { ...v.demo, micBlocked } };
    });
  }, []);

  return {
    view,
    sessionsWithScheme,
    aiExtraction,
    serverSpeech: server.speech,
    micAvailable: ports.mic.isAvailable() || view.demo.path !== null,
    tapMic,
    submitText,
    startCall,
    stopCall,
    replay,
    reopen,
    chooseDemo,
    toggleMicBlocked,
    startOver,
    readAloud,
    setReadAloud,
    setSpeechRate,
  };
}
