import json
import unittest

from relay_auditor.protocol import Protocol, make_case
from relay_auditor.transport import APIClient, Target

from test_transport import Response


def _sse(*events):
    return b''.join(b'data: ' + json.dumps(event).encode() + b'\n\n' for event in events)


class _DelayedClose(Response):
    def read(self, size=-1):
        raise TimeoutError()

    def readline(self, size=-1):
        line = super().readline(size)
        if not line:
            raise TimeoutError()
        return line


class TransportEvidenceTests(unittest.TestCase):
    def _complete(self, wire, model, payload, *, stream=False, response=Response):
        target = Target('https://relay.example/v1', 'synthetic-key', model, Protocol(wire_api=wire, stream=stream))
        mime = 'text/event-stream' if stream else 'application/json'
        raw = payload if stream else json.dumps(payload).encode()
        return APIClient(target, lambda *args, **kwargs: response(raw, mime)).complete(make_case('digit', 0))

    def test_anthropic_refusal_is_unscored_even_when_it_contains_an_answer(self):
        result = self._complete('anthropic', 'claude-sonnet-5-5', {
            'model': 'claude-sonnet-5-5', 'stop_reason': 'refusal',
            'content': [{'type': 'text', 'text': '7'}],
            'stop_details': {'explanation': 'synthetic service detail'},
            'usage': {'input_tokens': 9, 'output_tokens': 1, 'speed': 'standard'},
        })
        self.assertFalse(result.complete)
        self.assertEqual(result.issue, 'response_refused')
        self.assertEqual(result.text, '')
        self.assertEqual(result.usage['total_tokens'], 10)
        self.assertEqual(result.model_report.tier, 'standard')

    def test_anthropic_fallback_stream_discards_mixed_answer_and_incomplete_usage(self):
        result = self._complete('anthropic', 'claude-sonnet-5-5', _sse(
            {'type': 'message_start', 'message': {'model': 'claude-sonnet-5-5', 'usage': {'input_tokens': 9}}},
            {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': 'partial '}},
            {'type': 'content_block_start', 'content_block': {
                'type': 'fallback', 'from': {'model': 'claude-sonnet-5-5'}, 'to': {'model': 'claude-haiku-5-5'},
            }},
            {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': '7'}},
            {'type': 'message_delta', 'delta': {'stop_reason': 'end_turn'}, 'usage': {
                'input_tokens': 12, 'output_tokens': 1,
                'iterations': [{'type': 'fallback_message', 'model': 'claude-haiku-5-5', 'speed': 'standard'}],
            }},
            {'type': 'message_stop'},
        ), stream=True, response=_DelayedClose)
        self.assertFalse(result.complete)
        self.assertEqual(result.issue, 'service_fallback')
        self.assertEqual(result.text, '')
        self.assertIsNone(result.usage)
        self.assertTrue(result.model_report.fallback)
        self.assertEqual(result.model_report.model, 'claude-haiku-5-5')

    def test_anthropic_fallback_with_unreviewed_destination_keeps_no_model_identifier(self):
        result = self._complete('anthropic', 'claude-sonnet-5-5', {
            'model': 'claude-sonnet-5-5', 'stop_reason': 'end_turn',
            'content': [
                {'type': 'fallback', 'to': {'model': 'relay-private-model'}},
                {'type': 'text', 'text': '7'},
            ],
        })
        self.assertEqual(result.issue, 'service_fallback')
        self.assertTrue(result.model_report.fallback)
        self.assertIsNone(result.model_report.model)

    def test_native_streams_require_protocol_specific_terminal_metadata(self):
        for wire, model, events in (
            ('anthropic', 'claude-sonnet-5-5', (
                {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': '7'}},
                {'type': 'message_delta', 'delta': {'stop_reason': 'end_turn'}},
            )),
            ('anthropic', 'claude-sonnet-5-5', (
                {'type': 'content_block_delta', 'delta': {'type': 'text_delta', 'text': '7'}},
                {'type': 'message_stop'},
            )),
            ('gemini', 'gemini-4-neon', ({'candidates': [{'content': {'parts': [{'text': '7'}]}}]},)),
        ):
            with self.subTest(wire=wire, events=events):
                result = self._complete(wire, model, _sse(*events) + b'data: {"partial"', stream=True)
                self.assertFalse(result.complete)
                self.assertEqual(result.issue, 'stream_interrupted')

    def test_gemini_unexpected_or_malformed_tool_call_is_not_a_wrong_answer(self):
        for finish in ('MALFORMED_FUNCTION_CALL', 'UNEXPECTED_TOOL_CALL'):
            with self.subTest(finish=finish):
                result = self._complete('gemini', 'gemini-4-neon', _sse({
                    'modelVersion': 'models/gemini-4-neon',
                    'usageMetadata': {'promptTokenCount': 5, 'candidatesTokenCount': 1, 'serviceTier': 'priority'},
                    'candidates': [{'finishReason': finish, 'content': {'parts': [{'text': '7'}]}}],
                }), stream=True, response=_DelayedClose)
                self.assertFalse(result.complete)
                self.assertEqual(result.issue, 'malformed_tool_call')
                self.assertEqual(result.text, '')
                self.assertEqual(result.model_report.model, 'gemini-4-neon')
                self.assertEqual(result.model_report.tier, 'priority')

    def test_native_explicit_output_limit_and_safety_block_keep_distinct_reasons(self):
        for wire, model, payload, reason in (
            ('anthropic', 'claude-sonnet-5-5', {'content': [], 'stop_reason': 'max_tokens'}, 'output_limit'),
            ('gemini', 'gemini-4-neon', {'candidates': [{'finishReason': 'MAX_TOKENS'}]}, 'output_limit'),
            ('gemini', 'gemini-4-neon', {'promptFeedback': {'blockReason': 'SAFETY'}}, 'response_filtered'),
        ):
            with self.subTest(wire=wire, reason=reason):
                result = self._complete(wire, model, payload)
                self.assertFalse(result.complete)
                self.assertEqual(result.issue, reason)

    def test_responses_stream_final_summary_adds_model_and_usage_without_adding_text_twice(self):
        result = self._complete('responses', 'gpt-6.2-sol', _sse(
            {'type': 'response.output_text.delta', 'delta': '7'},
            {'type': 'response.completed', 'response': {
                'status': 'completed', 'model': 'gpt-6.2-sol', 'service_tier': 'priority',
                'output': [{'type': 'message', 'content': [{'type': 'output_text', 'text': '7'}]}],
                'usage': {'input_tokens': 9, 'output_tokens': 2},
            }},
        ), stream=True)
        self.assertTrue(result.complete)
        self.assertEqual(result.text, '7')
        self.assertEqual(result.usage['total_tokens'], 11)
        self.assertEqual(result.model_report.model, 'gpt-6.2-sol')
        self.assertEqual(result.model_report.tier, 'priority')

    def test_responses_refusal_event_stays_unscored_even_if_the_summary_omits_it(self):
        result = self._complete('responses', 'gpt-6.2-sol', _sse(
            {'type': 'response.output_text.delta', 'delta': '7'},
            {'type': 'response.refusal.delta', 'delta': 'synthetic service detail'},
            {'type': 'response.completed', 'response': {'status': 'completed'}},
        ), stream=True)
        self.assertFalse(result.complete)
        self.assertEqual(result.issue, 'response_refused')
        self.assertEqual(result.text, '')

    def test_service_report_excludes_private_labels_and_keeps_conflicting_public_claims_unresolved(self):
        unknown = self._complete('chat', 'gpt-6.2-sol', {
            'model': 'https://relay.example/private', 'service_tier': 'relay-private-tier',
            'choices': [{'message': {'content': '7'}, 'finish_reason': 'stop'}],
        })
        self.assertTrue(unknown.complete)
        self.assertIsNone(unknown.model_report)

        for conflicting_model in ('gpt-6.2-astra', 'relay-private-model'):
            with self.subTest(conflicting_model=conflicting_model):
                conflict = self._complete('chat', 'gpt-6.2-sol', _sse(
                    {'model': 'gpt-6.2-sol', 'choices': [{'delta': {'content': '7'}}]},
                    {'model': conflicting_model, 'choices': [{'delta': {}, 'finish_reason': 'stop'}]},
                ) + b'data: [DONE]\n\n', stream=True)
                self.assertTrue(conflict.complete)
                self.assertTrue(conflict.model_report.multiple)
                self.assertIsNone(conflict.model_report.model)
