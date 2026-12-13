/**
 * @name outputs.ts
 * @functionality Output contracts shown to the user (SpokenLine, ResultCard, SmsPreview, FactsTableRow), PhraseKey list, StateName.
 * @layer domain (pure)
 * @see docs/data-model.md §4, D30
 */
import type { DataStatus, DerivedFactKey, FactKey, FactStatus, Lang, SchemeOutcome } from './types';

// Output contracts (docs/data-model.md §4-5). They live in the domain so ports and i18n,
// which may only import the domain, can share them (D30).

export type StateName = 'GREETING' | 'DESCRIBE' | 'CONFIRM_FACT' | 'READBACK' | 'RESULTS' | 'SMS_OFFER' | 'SMS_PREVIEW' | 'CLOSED';

export const STATE_NAMES: readonly StateName[] = ['GREETING', 'DESCRIBE', 'CONFIRM_FACT', 'READBACK', 'RESULTS', 'SMS_OFFER', 'SMS_PREVIEW', 'CLOSED'];

export const PHRASE_KEYS = [
  'greeting',
  'ask_age',
  'ask_maritalStatus',
  'ask_children',
  'ask_landAcres',
  'ask_monthlyIncome',
  'ask_rationCard',
  'reask_value',
  'reask_rephrase',
  'reask_child_age_close',
  'ack_thanks',
  'ack_got_it',
  'ack_okay',
  'readback_age',
  'readback_maritalStatus',
  'readback_children',
  'readback_landAcres',
  'readback_monthlyIncome',
  'readback_rationCard',
  'reask_one',
  'reask_marital_options',
  'reask_child_ages',
  'reask_child_ages_example',
  'reask_child_age_one',
  'reask_child_ages_rest',
  'reask_monthly',
  'low_confidence',
  'helpline_offer',
  'out_of_scope',
  'skip_ack',
  'result_qualifies',
  'result_may',
  'result_not',
  'ask_missing',
  'docs_office',
  'sample_notice',
  'sms_offer',
  'results_summary',
  'sms_shown',
  'opt_out_ack',
  'goodbye',
  'fact_age',
  'fact_maritalStatus',
  'fact_children',
  'fact_landAcres',
  'fact_monthlyIncome',
  'fact_rationCard',
  'fact_occupation',
  'value_widowed',
  'value_married',
  'value_single',
  'value_has_card',
  'value_no_card',
  'value_children',
  'value_children_one',
  'value_children_count',
  'value_mentioned',
  'outcome_qualifies',
  'outcome_may',
  'outcome_not',
  'sms_greeting',
  'sms_scheme_line',
  'sms_scheme_line_plain',
  'sms_documents',
  'sms_office',
  'sms_source',
  'sms_helpline',
  'sms_sample',
  'revised_ack',
  'value_income',
  'value_land',
  'value_land_one',
  'ui_app_name',
  'ui_language',
  'ui_start_over',
  'ui_sample_data',
  'ui_fallback_used',
  'ui_speaker_agent',
  'ui_speaker_user',
  'ui_mic_tap',
  'ui_mic_listening',
  'ui_mic_unavailable',
  'ui_send',
  'ui_documents',
  'ui_office',
  'ui_source',
  'ui_last_checked',
  'ui_not_verified',
  'ui_sms',
  'ui_sms_not_sent',
  'ui_sms_meta',
  'ui_footer',
  'ui_debug',
  'ui_data_error',
  'ui_tests_title',
  'ui_tests_run',
  'ui_tests_summary',
  'ui_tests_pass',
  'ui_tests_fail',
  'ui_tests_details',
  'ui_tests_expected',
  'ui_tests_actual',
  'ui_tests_back',
  'ui_or_type',
  'ui_type_placeholder',
  'ui_status_skipped',
  'ui_also_heard',
  'ui_transcript',
  'ui_speaking',
  'ui_start_call',
  'ui_landing_title',
  'ui_landing_rules',
  'ui_landing_confirm',
  'ui_landing_typing',
  'ui_landing_privacy',
  'ui_replay',
  'ui_say_or_tap',
  'chip_widowed',
  'chip_married',
  'chip_single',
  'chip_has_card',
  'chip_no_card',
  'chip_no_children',
  'chip_no_land',
  'chip_dont_know',
  'chip_sms_yes',
  'chip_sms_no',
  'chip_repeat',
  'ui_you_said',
  'ui_not_answered',
  'ui_how_decided',
  'ui_end_title',
  'ui_start_again',
  'ui_banner_strong',
  'ui_banner',
  'ui_step_talk',
  'ui_step_confirm',
  'ui_step_results',
  'ui_ai_disclosure',
  'ui_ai_tag',
  'ui_sessions_found',
  'ui_mode_basic',
  'ui_mode_basic_hint',
  'ui_no_voice',
  'ui_mode_ai',
  'ui_mode_ai_hint',
  'ui_internal_error',
  'ui_demo_note',
  'demo_happy',
  'demo_missing',
  'demo_failed',
  'demo_correction',
  'demo_selfcorrect',
  'demo_lowconf',
  'demo_hindi',
  'demo_hinglish',
  'demo_offtopic',
  'demo_mic_blocked',
  'demo_none',
  'ui_detected_lang',
  'ui_try_saying',
  'ui_mixed',
  'ui_facts_title',
  'ui_facts_hint',
  'ui_chip_missing',
  'ui_chip_asking',
  'ui_chip_heard',
  'ui_chip_confirmed',
  'ui_change',
  'ui_schemes_title',
  'ui_rules_note',
  'ui_results_empty',
  'ui_mic_off',
  'ui_mic_blocked',
  'ui_stop',
  'ui_echo_title',
  'ui_echo_quote',
  'ui_was_now',
  'ui_say_again',
  'ui_echo_hint',
  'ui_run_tests',
  'ui_stack',
  'ui_how_title',
  'ui_how_1',
  'ui_how_2',
  'ui_how_3',
  'ui_how_4',
  'ui_privacy_title',
  'ui_privacy_1',
  'ui_privacy_2',
  'ui_privacy_3',
  'ui_theme',
  'ui_tests_subtitle',
  'ui_tests_not_run',
  'ui_tests_col_case',
  'ui_tests_col_checks',
  'ui_tests_col_result',
  'ui_tests_not_run_badge',
  'ui_tests_footnote',
  'call_disclosure',
  'call_cant_hear',
  'call_time_up',
  'call_silence_close',
  'call_cap_reached',
  'call_result_qualifies',
  'call_result_not',
  'call_result_may',
  'call_reason',
  'call_helpline_offer',
  'call_service_down',
  'readback_intro',
  'readback_line',
  'readback_prompt',
  'readback_retry',
  'readback_which',
  'readback_limit',
  'value_not_given',
  'clarify_docs',
  'clarify_docs_sample',
  'clarify_none',
  'value_separated',
  'value_divorced',
  'chip_separated',
  'chip_divorced',
  'reask_age_years',
  'reask_own_children',
  'reask_not_ration',
  'reask_own_land',
  'chip_go_ahead',
  'ui_call_title',
  'ui_call_intro',
  'ui_call_start',
  'ui_call_connecting',
  'ui_call_live',
  'ui_call_agent_speaking',
  'ui_call_agent_listening',
  'ui_call_you_speaking',
  'ui_call_you_quiet',
  'ui_call_heard_empty',
  'ui_call_end',
  'ui_call_ended',
  'ui_call_needs_keys',
  'ui_call_error',
  'ui_call_dropped',
  'ui_call_turn_down',
  'ui_call_no_agent',
  'ui_call_mic_blocked',
  'ui_more',
  'ui_ai_first_sentence',
  'ui_facts_empty',
  'ui_more_examples',
  'ui_demo_scenarios',
  'ui_talk_title',
  'ui_call_back',
  'ui_call_open',
  'ui_mode_browser',
  'ui_mode_call',
  'ui_facts_hint_call',
  'demo_readback',
  // D111 Stitch labels (te/hi DRAFT until the owner rewords).
  'ui_thinking',
  'ui_still_working',
  'ui_progress',
  'ui_not_given',
  'ui_not_checked',
  'ui_continue_browser',
  'ui_mode_voice',
  'ui_mode_chat',
  'ui_voice_settings',
  'ui_voice_read_aloud',
  'ui_voice_pace',
  'ui_voice_slow',
  'ui_voice_normal',
  'ui_on',
  'ui_off',
  'ui_trust_rules',
  'ui_trust_value',
  'ui_trust_typing',
  'ui_trust_private',
] as const;

export type PhraseKey = (typeof PHRASE_KEYS)[number];

export type PhraseParams = Readonly<Record<string, string | number>>;

export interface SpokenLine {
  key: PhraseKey;
  lang: Lang;
  text: string;
  /** Template values, kept so the UI can show the same line in English as a gloss (D33). */
  params: PhraseParams;
  fallbackLanguageUsed: boolean;
}

export type PhraseFn = (key: PhraseKey, lang: Lang, params?: PhraseParams) => SpokenLine;

export interface FactsTableRow {
  fact: FactKey;
  status: FactStatus;
  heard: string | null;
  confirmed: string | null;
  overridden: boolean;
}

export interface RuleLine {
  id: string;
  description: string;
  /** The fact this rule reads, so the trace can show what she said. */
  fact: FactKey;
  /** Her confirmed answer for that fact, as display text; null while it is not confirmed. */
  value: string | null;
}

export interface ResultCard {
  schemeId: string;
  schemeName: string;
  outcome: SchemeOutcome;
  headline: SpokenLine;
  matchedRules: RuleLine[];
  failedRules: RuleLine[];
  /** Rules that cannot be checked yet because a fact is missing (only for MAY_QUALIFY). */
  unknownRules: RuleLine[];
  missingFacts: DerivedFactKey[];
  documents: string[];
  office: string;
  sourceUrl: string;
  dataStatus: DataStatus;
  lastChecked: string | null;
}

export interface SmsPreview {
  lang: Lang;
  text: string;
  charCount: number;
  encoding: 'GSM-7' | 'UNICODE';
  segments: number;
  sent: false;
}
