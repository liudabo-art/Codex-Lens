"""Synthetic release metadata tests with no GitHub access."""
import io
import json
import unittest
from unittest.mock import Mock
from urllib.error import HTTPError, URLError

from relay_auditor import desktop_updates
from relay_auditor.transport import EndpointError


def release(version, *, notes='', prerelease=False, draft=False, omit=None):
    stem = f'Relay-Auditor-{version}'
    names = [
        'SHA256SUMS.txt',
        f'{stem}-windows-x64-Setup.exe', f'{stem}-windows-x64-portable.zip',
        f'{stem}-macos-x64.dmg', f'{stem}-macos-arm64.dmg',
        f'{stem}-linux-x64.deb', f'{stem}-linux-x64.tar.gz',
        f'{stem}-linux-arm64.deb', f'{stem}-linux-arm64.tar.gz',
    ]
    return {
        'tag_name': f'v{version}',
        'html_url': 'https://unrelated.invalid/private',
        'draft': draft,
        'prerelease': prerelease,
        'published_at': '2026-12-03T08:00:00Z',
        'assets': [{'name': name, 'state': 'uploaded', 'size': 42} for name in names if name != omit],
        'body': notes,
    }


class DesktopUpdateMetadataTests(unittest.TestCase):
    @staticmethod
    def fetch(entries, current='0.4.0'):
        opener = Mock(return_value=io.BytesIO(json.dumps(entries).encode('utf-8')))
        return desktop_updates.latest_release(current, opener=opener), opener

    def test_checks_only_public_release_metadata_using_fixed_get(self):
        update, opener = self.fetch([release('0.4.1', notes='Windows and Linux fixes')])
        self.assertEqual(update, {'version': '0.4.1', 'notes': 'Windows and Linux fixes'})
        request, = opener.call_args.args
        self.assertEqual(request.get_method(), 'GET')
        self.assertEqual(request.full_url, 'https://api.github.com/repos/liudabo-art/Codex-Lens/releases?per_page=30')
        self.assertIsNone(request.data)
        self.assertFalse({'authorization', 'cookie', 'referer'} & {name.lower() for name in request.headers})
        self.assertGreater(opener.call_args.kwargs['timeout'], 0)
        self.assertLessEqual(opener.call_args.kwargs['timeout'], 10)

    def test_selects_newest_complete_published_release_including_prereleases(self):
        nonfinal = release('9.0.0', draft=True)
        missing_asset = release('8.0.0', omit='SHA256SUMS.txt')
        not_uploaded = release('7.0.0')
        not_uploaded['assets'][0]['state'] = 'new'
        not_published = release('6.0.0')
        not_published['published_at'] = None
        malformed_publication = release('6.0.1')
        malformed_publication['published_at'] = True
        invalid_tag = release('5.0.0')
        invalid_tag['tag_name'] = 'v05.0.0'
        update, _ = self.fetch([
            nonfinal, missing_asset, not_uploaded, not_published, malformed_publication, invalid_tag, {},
            release('0.9.0'), release('0.10.0', prerelease=True), release('0.4.0'),
        ])
        self.assertEqual(update['version'], '0.10.0')
        self.assertIsNone(self.fetch([release('0.4.0'), release('0.3.9')])[0])

    def test_notes_and_release_page_are_bounded_and_never_use_metadata_urls(self):
        notes = '## 改进\n详情在 [发布页面](https://unrelated.invalid)\x00\n' + 'x' * 16_000
        update, _ = self.fetch([release('0.4.1', notes=notes)])
        self.assertTrue(update['notes'].startswith('改进\n详情在 发布页面'))
        self.assertTrue(update['notes'].endswith('…'))
        self.assertLessEqual(len(update['notes']), 6000)
        self.assertNotIn('\x00', update['notes'])
        self.assertEqual(desktop_updates.release_page('0.4.1'),
                         'https://github.com/liudabo-art/Codex-Lens/releases/tag/v0.4.1')
        with self.assertRaises(ValueError):
            desktop_updates.release_page('0.4.1/../../')

    def test_network_and_invalid_metadata_surface_a_fixed_error(self):
        for failure in (
            URLError('offline'),
            TimeoutError('slow network'),
            EndpointError('redirect_blocked'),
            HTTPError('https://api.github.com', 403, 'rate limited', {}, None),
        ):
            with self.subTest(failure=type(failure).__name__), self.assertRaisesRegex(
                desktop_updates.UpdateUnavailable, '^update_unavailable$'
            ):
                desktop_updates.latest_release('0.4.0', opener=Mock(side_effect=failure))
        for data in (b'not JSON', b'{}', b'[' * 10000, b' ' * (2 * 1024 * 1024 + 1)):
            with self.subTest(size=len(data)), self.assertRaises(desktop_updates.UpdateUnavailable):
                desktop_updates.latest_release('0.4.0', opener=Mock(return_value=io.BytesIO(data)))

    def test_invalid_local_version_never_checks_the_network(self):
        opener = Mock()
        with self.assertRaises(desktop_updates.UpdateUnavailable):
            desktop_updates.latest_release('0.4.0-dev', opener=opener)
        opener.assert_not_called()
