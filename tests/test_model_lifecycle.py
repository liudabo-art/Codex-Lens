"""Dated official matching and current-model text parameters, without live requests."""
from datetime import date, timedelta
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from relay_auditor.controller import Service
from relay_auditor.model_capabilities import allowed_reasoning_efforts
from relay_auditor.model_lifecycle import lifecycle_for, lifecycle_issue
from relay_auditor.official import official_model, reference_target
from relay_auditor.profiles import Profiles
from relay_auditor.protocol import Protocol
from relay_auditor.storage import Store
from relay_auditor.transport import APIClient, EndpointError, Target
from test_official import ANTHROPIC, CASE, CHAT, GEMINI, Response
from test_sdk_exports import FakeVault
from test_service import FakeClient


class LifecycleDatesTests(unittest.TestCase):
    def test_official_match_is_blocked_starting_on_each_effective_date(self):
        cases = (
            ('google', 'gemini-2.5-pro', '2026-12-01', 'rerouted', 'gemini-3.8-flash'),
            ('google', 'gemini-2.5-flash', '2026-12-01', 'rerouted', 'gemini-3.5-flash-lite'),
            ('google', 'gemini-4-argon', '2026-12-15', 'rerouted', 'gemini-4-carbon'),
            ('anthropic', 'claude-sonnet-4-5', '2026-11-30', 'retired', 'claude-sonnet-5-5'),
            ('anthropic', 'claude-sonnet-4-5-20250929', '2026-11-30', 'retired', 'claude-sonnet-5-5'),
            ('anthropic', 'claude-opus-4-5', '2027-01-22', 'retired', 'claude-opus-5-5'),
            ('anthropic', 'claude-opus-4-5-20251101', '2027-01-22', 'retired', 'claude-opus-5-5'),
        )
        for provider, model, day, state, replacement in cases:
            with self.subTest(provider=provider, model=model):
                declared = f'models/{model}' if provider == 'google' else model
                effective_on = date.fromisoformat(day)
                prior_day = effective_on - timedelta(days=1)
                self.assertEqual(official_model(provider, declared, as_of=prior_day), model)
                self.assertEqual(lifecycle_for(provider, declared, as_of=prior_day), {
                    'state': state, 'effective_on': day, 'effective': False,
                    'replacement': replacement,
                    'source': lifecycle_for(provider, model, as_of=day)['source'],
                })
                for when in (effective_on, effective_on + timedelta(days=1)):
                    event = lifecycle_for(provider, declared, as_of=when)
                    self.assertIs(event['effective'], True)
                    self.assertEqual(event['replacement'], replacement)
                    self.assertTrue(event['source'].startswith('https://'))
                    with self.assertRaisesRegex(ValueError, f'^reference_model_{state}$'):
                        official_model(provider, declared, as_of=when)
        self.assertEqual(official_model('google', 'gemini-2.5-flash-lite', as_of='2026-12-15'),
                         'gemini-2.5-flash-lite')

    def test_revision_observations_keep_the_exact_id_available(self):
        for day, revision in (('2026-10-16', 'DeepSeek-V4.1-Flash'),
                              ('2026-10-17', 'DeepSeek-V4.1-Flash-1017')):
            with self.subTest(day=day):
                info = lifecycle_for('deepseek', 'deepseek-flash', as_of=day)
                self.assertEqual((info['state'], info['revision']), ('published_revision', revision))
                self.assertTrue(info['effective'])
                self.assertEqual(official_model('deepseek', 'deepseek-flash', as_of=day), 'deepseek-flash')
        info = lifecycle_for('openai', 'chat-latest', as_of='2026-11-24')
        self.assertEqual((info['state'], info['effective_on']), ('rolling_alias', '2026-11-24'))
        self.assertNotIn('revision', info)
        self.assertIsNone(lifecycle_issue('openai', 'chat-latest', as_of='2026-11-24'))
        self.assertEqual(official_model('openai', 'chat-latest', as_of='2026-11-24'), 'chat-latest')


class _LifecycleClient(FakeClient):
    calls = []

    def list_models(self):
        return [self.target.model]


class LifecycleRunTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.store = Store(Path(temp.name) / 'store')
        self.addCleanup(self.store.close)
        self.vault = FakeVault()
        self.profiles = Profiles(Path(temp.name) / 'profiles', vault=self.vault)
        self.clients = Mock(side_effect=_LifecycleClient)
        _LifecycleClient.calls = []
        self.service = self.new_service()
        self.alias = self.service.configure('https://relay.invalid/v1', 'synthetic-relay',
                                            'gemini-2.5-pro', Protocol('gemini'), save_credentials=True)
        self.target_id = self.service.monitors[self.alias].target_id
        self.utc_today = self.enterContext(patch('relay_auditor.model_lifecycle._utc_today'))
        self.utc_today.return_value = date(2026, 11, 30)

    def new_service(self):
        service = Service(self.store, profiles=self.profiles, client_factory=self.clients)
        self.addCleanup(service.stop)
        return service

    def attach(self):
        return self.service.set_official_reference(self.target_id, 'google', 'synthetic-reference',
                                                   save_credentials=True)

    def test_new_match_after_cutover_stops_before_model_catalog(self):
        self.utc_today.return_value = date(2026, 12, 1)
        with self.assertRaisesRegex(ValueError, '^reference_model_rerouted$'):
            self.attach()
        self.clients.assert_not_called()
        self.assertEqual(self.service.estimate(self.alias, 'assessment')['required_requests'], 10)

    def test_saved_pair_restores_relay_and_history_but_does_not_restore_rerouted_reference(self):
        self.assertEqual(self.attach()['reference_model'], 'gemini-2.5-pro')
        first = self.service.run(self.alias, 'assessment', seed=42)
        self.assertEqual(first['paired_result']['valid_pairs'], 10)
        saved_keys = self.vault.read(self.target_id).copy()
        self.clients.reset_mock()
        _LifecycleClient.calls.clear()
        self.utc_today.return_value = date(2026, 12, 1)
        restarted = self.new_service()
        snapshot = restarted.ui_snapshot()
        row = snapshot['targets'][0]
        self.assertEqual((row['target_id'], row['reference_model']), (self.target_id, 'gemini-2.5-pro'))
        self.assertEqual(row['reference_error'], 'reference_model_rerouted')
        self.assertTrue(restarted.monitors[self.alias].credential_ready)
        self.assertIsNone(restarted.monitors[self.alias].reference)
        self.assertEqual(snapshot['history'][0]['record_id'], first['record_id'])
        self.assertEqual(snapshot['model_lifecycles'][self.alias]['reference']['replacement'], 'gemini-3.8-flash')
        self.assertEqual(self.vault.read(self.target_id), saved_keys)
        self.clients.assert_not_called()

        solo_plan = restarted.estimate(self.alias, 'assessment')
        self.assertEqual((solo_plan['target_requests'], solo_plan['reference_requests']), (10, 0))
        solo = restarted.run(self.alias, 'assessment', seed=53)
        self.assertEqual((solo['status'], solo['capability_correct']), ('ok', 10))
        self.assertEqual(solo['reference_error'], 'reference_model_rerouted')
        self.assertEqual([role for role, _ in _LifecycleClient.calls], ['relay'] * 10)
        self.assertEqual(self.store.usage()['reference_requests'], 10)

    def test_waiting_assessment_and_exam_recheck_cutover_before_spending(self):
        self.attach()
        self.store.set_limits(500, 5_000_000)
        preview = self.service.estimate(self.alias, 'capability_exam', comparison='paired')
        self.clients.reset_mock()
        with patch.object(self.service, '_drain'):
            assessment = self.service.submit(self.alias, 'assessment', expected_requests=20)
            exam = self.service.submit(self.alias, 'capability_exam', exam_plan_id=preview['exam_plan_id'])
        self.assertEqual([self.service.jobs[job]['state'] for job in (assessment, exam)], ['queued', 'queued'])

        self.utc_today.return_value = date(2026, 12, 1)
        with patch('relay_auditor.controller.threading') as scheduler:
            self.service._drain()
        scheduler.Thread.assert_not_called()
        self.clients.assert_not_called()
        self.assertEqual(self.service.jobs[assessment]['state'], 'reference_unavailable')
        self.assertEqual(self.service.jobs[assessment]['error_code'], 'reference_model_rerouted')
        self.assertEqual(self.service.jobs[exam]['state'], 'reference_unavailable')
        self.assertEqual(self.service.jobs[exam]['error_code'], 'reference_model_rerouted')
        self.assertEqual(self.store.budget()['requests'], 0)
        self.assertEqual(self.store.budget()['held_requests'], 0)


class CurrentModelWireTests(unittest.TestCase):
    def target(self, model, wire, effort=None):
        return Target('https://relay.invalid/v1', 'synthetic-key', model,
                      Protocol(wire, reasoning_effort=effort))

    def request_body(self, target, response):
        send = Mock(side_effect=lambda request, timeout: Response(response))
        self.assertEqual(APIClient(target, send).complete(CASE).text, 'answer')
        send.assert_called_once()
        request = send.call_args.args[0]
        return request.full_url, json.loads(request.data)

    def rejects_without_http(self, target):
        send = Mock()
        with self.assertRaisesRegex(EndpointError, '^unsupported_parameters$'):
            APIClient(target, send).complete(CASE)
        send.assert_not_called()

    def test_gpt_62_responses_and_chat_preserve_exact_model_and_reasoning(self):
        for model in ('gpt-6.2-astra', 'gpt-6.2-sol'):
            for wire, route, reason_field, limit, response in (
                ('responses', '/responses', 'reasoning', 'max_output_tokens', {'output_text': 'answer'}),
                ('chat', '/chat/completions', 'reasoning_effort', 'max_completion_tokens', CHAT),
            ):
                with self.subTest(model=model, wire=wire):
                    efforts = ('low', 'medium', 'high', 'xhigh', 'max')
                    self.assertEqual(allowed_reasoning_efforts(model, wire), efforts)
                    for effort in (*efforts, None):
                        relay = self.target(model, wire, effort)
                        reference = reference_target('openai', relay, 'synthetic-reference', model)
                        relay_url, body = self.request_body(relay, response)
                        reference_url, reference_body = self.request_body(reference, response)
                        self.assertEqual(relay_url, 'https://relay.invalid/v1' + route)
                        self.assertEqual(reference_url, 'https://api.openai.com/v1' + route)
                        self.assertEqual((body['model'], body[limit]), (model, 2048))
                        self.assertEqual(reference_body, body)
                        if effort is None:
                            self.assertNotIn(reason_field, body)
                        else:
                            expected = {'effort': effort} if wire == 'responses' else effort
                            self.assertEqual(body[reason_field], expected)
                    self.rejects_without_http(self.target(model, wire, 'none'))

    def test_claude_55_exact_settings_leave_default_thinking_implicit(self):
        for model in ('claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'):
            with self.subTest(model=model):
                _, default = self.request_body(self.target(model, 'anthropic'), ANTHROPIC)
                self.assertNotIn('thinking', default)
                self.assertNotIn('output_config', default)
                _, explicit = self.request_body(self.target(model, 'anthropic', 'xhigh'), ANTHROPIC)
                self.assertNotIn('thinking', explicit)
                self.assertEqual(explicit['output_config'], {'effort': 'xhigh'})
        _, disabled = self.request_body(self.target('claude-haiku-5-5', 'anthropic', 'none'), ANTHROPIC)
        self.assertEqual(disabled['thinking'], {'type': 'disabled'})
        self.assertNotIn('output_config', disabled)
        for model in ('claude-opus-5-5', 'claude-sonnet-5-5'):
            self.rejects_without_http(self.target(model, 'anthropic', 'none'))

    def test_neon_native_levels_are_sent_unchanged_and_invalid_levels_are_rejected(self):
        model = 'models/gemini-4-neon'
        efforts = ('low', 'medium', 'high', 'xhigh')
        self.assertEqual(allowed_reasoning_efforts(model, 'gemini'), efforts)
        for effort in (*efforts, None):
            with self.subTest(effort=effort):
                url, body = self.request_body(self.target(model, 'gemini', effort), GEMINI)
                self.assertTrue(url.endswith('/models/gemini-4-neon:generateContent'))
                config = body['generationConfig']
                if effort is None:
                    self.assertNotIn('thinkingConfig', config)
                else:
                    self.assertEqual(config['thinkingConfig'], {'thinkingLevel': effort.upper()})
        for effort in ('none', 'minimal', 'max'):
            self.rejects_without_http(self.target(model, 'gemini', effort))
