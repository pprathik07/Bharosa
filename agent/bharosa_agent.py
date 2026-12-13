"""
@name bharosa_agent.py
@functionality LiveKit worker: joins a room, hears her with Sarvam, sends each turn to /turn, and says only the lines /turn returns (Cartesia, Sarvam Bulbul backup, or an approved clip). No LLM.
@layer agent (speech adapter only)
@see docs/voice-call.md, docs/decisions.md D46, D47, D49, D50, D51, D61, D115, D121

Run (after `npm run turn`):  python bharosa_agent.py start
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import sys
import time
from pathlib import Path
from typing import Any, AsyncIterator, Optional

from livekit import rtc
from livekit.agents import Agent, AgentSession, AudioConfig, BackgroundAudioPlayer, BuiltinAudioClip, JobContext, JobProcess, StopResponse, WorkerOptions, cli
from livekit.agents import stt as lk_stt
from livekit.agents import tts as lk_tts
from livekit.agents.llm import ChatContext, ChatMessage
from livekit.plugins import cartesia, sarvam, silero

from bharosa_call.caps import OneShotTimer, TtsBudget, silence_counts
from bharosa_call.clips import PcmClip, read_clip
from bharosa_call.echo import EchoGuard
from bharosa_call.config import AGENT_LOG_LEVEL, DEFAULT_SARVAM_PACE, SARVAM_LANG, AgentConfig, load_env_file, startup_problem
from bharosa_call.flow import CallFlow, Plan, Utterance
from bharosa_call.recogniser import build_stt
from bharosa_call.speaking import queue_lines
from bharosa_call.timing import CallTimings, TurnClock, turn_line
from bharosa_call.turn_client import TurnClient

VIEW_TOPIC = "bharosa.view"
TYPED_TOPIC = "bharosa.typed"
RUN_COMMANDS = frozenset({"dev", "start", "console", "connect"})

# Logs say what happened, never what she said (N8).
log = logging.getLogger("bharosa.agent")
load_env_file(Path(__file__).with_name(".env"))


def message_text(message: ChatMessage) -> str:
    return " ".join(part for part in message.content if isinstance(part, str)).strip()


def start_lang(metadata: str, default: str) -> str:
    """The /call page puts her chosen language in the token; the Playground sends none."""
    try:
        lang = json.loads(metadata).get("lang") if metadata else None
    except (ValueError, AttributeError):
        lang = None
    return lang if lang in SARVAM_LANG else default


async def wait_for_handles(handles: list[Any]) -> None:
    for handle in handles:
        await handle


async def clip_frames(clip: PcmClip) -> AsyncIterator[rtc.AudioFrame]:
    for chunk in clip.chunks:
        yield rtc.AudioFrame(chunk, clip.sample_rate, clip.channels, clip.samples_per_channel(chunk))


class Voices:
    """Cartesia first, Sarvam Bulbul if Cartesia fails (D61); both switch to the line's language."""

    def __init__(self, cfg: AgentConfig, lang: str) -> None:
        self._cfg = cfg
        self._lang = lang
        # Pace settings are passed only when set, so empty settings keep each provider's own pace (D91).
        pace: dict[str, Any] = {} if cfg.cartesia_speed is None else {"speed": cfg.cartesia_speed}
        self.cartesia = cartesia.TTS(model=cfg.cartesia_model, voice=cfg.voice_for(lang), language=lang, **pace)
        speaker = cfg.sarvam_speakers.get(lang)
        bulbul_options: dict[str, Any] = {"model": cfg.sarvam_tts_model, "target_language_code": SARVAM_LANG[lang]}
        if speaker:
            bulbul_options["speaker"] = speaker
        if cfg.sarvam_pace != DEFAULT_SARVAM_PACE:
            bulbul_options["pace"] = cfg.sarvam_pace
        self.bulbul = sarvam.TTS(**bulbul_options)
        self.adapter = lk_tts.FallbackAdapter([self.cartesia, self.bulbul])

    @property
    def lang(self) -> str:
        return self._lang

    def use(self, lang: str) -> None:
        if lang == self._lang or lang not in SARVAM_LANG:
            return
        self._lang = lang
        self.cartesia.update_options(language=lang, voice=self._cfg.voice_for(lang))
        bulbul_update: dict[str, Any] = {"target_language_code": SARVAM_LANG[lang]}
        if self._cfg.sarvam_speakers.get(lang):
            bulbul_update["speaker"] = self._cfg.sarvam_speakers[lang]
        self.bulbul.update_options(**bulbul_update)


class Call:
    """Runs one room: plans from the flow become speech, a published view, and finally leaving."""

    def __init__(self, ctx: JobContext, cfg: AgentConfig, session: AgentSession, voices: Voices, flow: CallFlow, lang: str, clock: TurnClock) -> None:
        self.ctx = ctx
        self.lang = lang
        self.leaving = False
        self.cfg = cfg
        self.session = session
        self.voices = voices
        self.flow = flow
        self.silence = OneShotTimer(cfg.silence_seconds, self.on_silence)
        self.clock = clock
        self.timings = CallTimings()
        self.listen_lang = lang
        self.echo = EchoGuard(time.monotonic)
        # Bharosa's lines still playing or waiting to play, stopped when she is heard (D104).
        self.live_lines: list[Any] = []
        # Whether her current turn began while Bharosa was speaking (D76).
        self.began_over_agent = False
        # When her current turn began, on the echo guard's clock: echo is judged as of then (D121).
        self.turn_began_at: Optional[float] = None
        # LiveKit's own resolved endpointing; a language with no setting goes back to it (D63).
        self.endpointing_default = dict(session.options.endpointing)

    async def run(self, plan: Plan) -> None:
        if plan.message is not None:
            payload = json.dumps(plan.message).encode("utf-8")
            await self.ctx.room.local_participant.publish_data(payload, reliable=True, topic=VIEW_TOPIC)
            self.follow_language(plan.message)
        # Queued in the background: a language change waits for the old lines to play (speaking.py),
        # and that wait must not hold up the next turn.
        queued = asyncio.get_running_loop().create_task(
            queue_lines(plan.utterances, self.voices.lang, self.voices.use, self.say, wait_for_handles)
        )
        if plan.end and not self.leaving:
            self.leaving = True
            asyncio.get_running_loop().create_task(self.leave(queued))

    def follow_language(self, message: dict[str, Any]) -> None:
        """Listening follows her language: each language may have its own endpointing delays (D63)."""
        lang = message.get("view", {}).get("lang") if message.get("kind") == "view" else None
        if lang in SARVAM_LANG and lang != self.listen_lang:
            self.listen_lang = lang
            self.session.update_options(endpointing_opts={**self.endpointing_default, **self.cfg.endpointing_for(lang)})

    def audio_started(self) -> None:
        values = self.clock.audio_started()
        if values is not None:
            self.timings.add(values)
            log.info(turn_line(values))

    def turn_answered(self, ms: int) -> None:
        # A reply queued behind a line still playing has no first-audio time of its own (D73).
        values = self.clock.turn_answered(ms, speaking=self.session.agent_state == "speaking")
        if values is not None:
            self.timings.add(values)
            log.info(turn_line(values))

    def report_timings(self) -> None:
        """Printed when the call ends; LiveKit's shutdown callback asks again, but it prints once (D73)."""
        if (line := self.timings.summary_once()) is not None:
            log.info(line)

    async def report_timings_at_shutdown(self) -> None:
        self.report_timings()

    def say(self, line: Utterance) -> Any:
        clip = read_clip(self.cfg.clips_dir, line.clip)
        if clip is not None:
            handle = self.session.say(line.text, audio=clip_frames(clip), allow_interruptions=line.interruptible)
        else:
            handle = self.session.say(line.text, allow_interruptions=line.interruptible)
        # Its words can be echo only while it actually plays and just after (D104).
        spoken = self.echo.spoke(line.text, started=lambda: bool(handle.scheduled))
        handle.add_done_callback(lambda _done: spoken.finish())
        self.live_lines.append(handle)
        return handle

    def drop_stale_lines(self) -> None:
        """She has just been heard: the rest of Bharosa's earlier lines would only delay the reply (D104)."""
        for handle in self.live_lines:
            if not handle.done() and handle.allow_interruptions:
                handle.interrupt()
        self.live_lines = [handle for handle in self.live_lines if not handle.done()]

    async def leave(self, queued: "asyncio.Task[list[Any]]") -> None:
        self.silence.disarm()
        await wait_for_handles(await queued)
        self.report_timings()
        self.ctx.shutdown(reason="call ended")

    async def on_speech(self, text: str) -> None:
        """Her spoken turn, unless it is only Bharosa's own words coming back through her speaker (D76)."""
        if self.echo.is_echo(text, self.began_over_agent, self.turn_began_at):
            log.info("echo turn dropped")
            if self.session.agent_state == "listening":
                self.silence.arm()
            return
        await self.on_text(text, "speech")

    async def on_text(self, text: str, channel: str) -> None:
        self.silence.disarm()
        if text:
            self.drop_stale_lines()
            await self.run(await self.flow.transcript(text, channel))

    async def on_silence(self) -> None:
        await self.run(await self.flow.silence())

    async def on_time_up(self) -> None:
        await self.run(await self.flow.time_up())

    async def on_stt_failed(self) -> None:
        await self.run(await self.flow.stt_failed())


class BharosaAgent(Agent):
    """No LLM: with none set, LiveKit never generates a reply; this hook answers from /turn (D61)."""

    def __init__(self, call: Optional[Call] = None) -> None:
        super().__init__(instructions="Speak only the lines the Bharosa turn service returns.")
        self.call = call

    async def on_enter(self) -> None:
        if self.call is not None:
            await self.call.run(await self.call.flow.start(self.call.lang))

    async def on_user_turn_completed(self, turn_ctx: ChatContext, new_message: ChatMessage) -> None:
        if self.call is not None:
            await self.call.on_speech(message_text(new_message))
        raise StopResponse()


def caller_has_mic(participant: rtc.RemoteParticipant) -> bool:
    """True once she publishes a microphone; a browser that refused it leaves her typing (D68)."""
    return any(pub.source == rtc.TrackSource.SOURCE_MICROPHONE for pub in participant.track_publications.values())


def prewarm(proc: JobProcess) -> None:
    proc.userdata["vad"] = silero.VAD.load()


async def entrypoint(ctx: JobContext) -> None:
    cfg = AgentConfig.from_env(os.environ)
    await ctx.connect()
    participant = await ctx.wait_for_participant()
    lang = start_lang(participant.metadata, cfg.default_lang)
    voices = Voices(cfg, lang)
    turn_handling = cfg.turn_handling_for(lang)
    session = AgentSession(
        stt=build_stt(cfg, lang),
        tts=voices.adapter,
        vad=ctx.proc.userdata["vad"],
        **({"turn_handling": turn_handling} if turn_handling else {}),
    )
    client = TurnClient(cfg.turn_url, cfg.turn_token, cfg.turn_timeout_seconds)
    clock = TurnClock(time.time)
    flow = CallFlow(ctx.room.name, client.post, TtsBudget(cfg.max_tts_chars), on_turn_ms=lambda ms: call.turn_answered(ms))
    call = Call(ctx, cfg, session, voices, flow, lang, clock)
    loop = asyncio.get_running_loop()

    @session.on("agent_state_changed")
    def _agent_state(ev: Any) -> None:
        # The silence clock starts only once Bharosa has finished speaking and is listening, and
        # never for a caller with no microphone, who answers by typing (D68).
        if silence_counts(ev.new_state, flow.ended, caller_has_mic(participant)):
            call.silence.arm()
        else:
            call.silence.disarm()
        if ev.new_state == "speaking":
            call.audio_started()

    @session.on("user_state_changed")
    def _user_state(ev: Any) -> None:
        if ev.new_state == "speaking":
            call.silence.disarm()
            call.began_over_agent = session.agent_state == "speaking"
            call.turn_began_at = time.monotonic()
        if ev.old_state == "speaking" and ev.new_state == "listening":
            call.clock.speech_ended(getattr(ev, "speech_timestamp", None))
            # If no turn follows her speech, the silence re-ask speaks instead of dead air (D115).
            if silence_counts(session.agent_state, flow.ended, caller_has_mic(participant)):
                call.silence.arm()

    @session.on("user_input_transcribed")
    def _transcribed(ev: Any) -> None:
        if ev.is_final:
            call.clock.transcript_final()

    @session.on("error")
    def _error(ev: Any) -> None:
        # A failed voice is already on the page as text; only a failed recogniser is a turn.
        if isinstance(getattr(ev, "source", None), lk_stt.STT):
            loop.create_task(call.on_stt_failed())
        log.warning("provider error: %s", type(getattr(ev, "source", None)).__name__)

    @ctx.room.on("data_received")
    def _typed(packet: rtc.DataPacket) -> None:
        if packet.topic != TYPED_TOPIC:
            return
        try:
            text = str(json.loads(packet.data.decode("utf-8")).get("text", ""))
        except (ValueError, AttributeError):
            return
        loop.create_task(call.on_text(text, "typed"))

    @ctx.room.on("participant_disconnected")
    def _left(_participant: rtc.RemoteParticipant) -> None:
        call.report_timings()
        loop.create_task(flow.hang_up())
        # LiveKit uploads the recording only at job shutdown; waiting for the empty room to close
        # (about 20 s) loses it if the worker stops first (D75).
        ctx.shutdown(reason="caller left")

    ctx.add_shutdown_callback(flow.hang_up)
    ctx.add_shutdown_callback(call.report_timings_at_shutdown)
    loop.call_later(cfg.max_call_seconds, lambda: loop.create_task(call.on_time_up()))
    log.info("call started")
    # The owner's switch (D74): true keeps the call's audio and transcript in the owner's LiveKit project.
    await session.start(agent=BharosaAgent(call), room=ctx.room, record=cfg.record_calls)
    if cfg.thinking_sound:
        # Off by default (D91): a soft keyboard clip while a reply is prepared, so a pause never sounds dead.
        player = BackgroundAudioPlayer(thinking_sound=[AudioConfig(BuiltinAudioClip.KEYBOARD_TYPING, volume=0.5)])
        await player.start(room=ctx.room, agent_session=session)


if __name__ == "__main__":
    # Commands that join LiveKit need every key; --help and download-files do not.
    if len(sys.argv) > 1 and sys.argv[1] in RUN_COMMANDS and (problem := startup_problem(os.environ)):
        print(f"Bharosa agent cannot start: {problem}", file=sys.stderr)
        sys.exit(1)
    cli.run_app(WorkerOptions(entrypoint_fnc=entrypoint, prewarm_fnc=prewarm, log_level=AGENT_LOG_LEVEL))
