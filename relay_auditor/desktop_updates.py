"""Read public release metadata from the official Codex Lens repository."""

from http.client import HTTPException
import json
import re
from urllib.error import HTTPError
from urllib.request import ProxyHandler, Request, build_opener

from .transport import EndpointError, NoRedirect


_REPOSITORY = 'liudabo-art/Codex-Lens'
_RELEASES = f'https://api.github.com/repos/{_REPOSITORY}/releases?per_page=30'
_VERSION = re.compile(r'(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}')
_MAX_BODY = 2 * 1024 * 1024
_MAX_NOTES = 6000
_TIMEOUT = 5
_PACKAGE_SUFFIXES = (
    'windows-x64-Setup.exe', 'windows-x64-portable.zip', 'macos-x64.dmg', 'macos-arm64.dmg',
    'linux-x64.deb', 'linux-x64.tar.gz', 'linux-arm64.deb', 'linux-arm64.tar.gz',
)


class UpdateUnavailable(ValueError):
    def __init__(self):
        super().__init__('update_unavailable')


def _version_tuple(version):
    if not isinstance(version, str) or not _VERSION.fullmatch(version):
        return None
    parts = tuple(map(int, version.split('.')))
    return parts if max(parts) <= 65535 else None


def release_page(version):
    if _version_tuple(version) is None:
        raise ValueError('invalid_release_version')
    return f'https://github.com/{_REPOSITORY}/releases/tag/v{version}'


def _published_version(entry):
    if (not isinstance(entry, dict) or entry.get('draft') is not False
            or not isinstance(entry.get('published_at'), str) or not entry['published_at']
            or not isinstance(entry.get('assets'), list)):
        return None
    tag = entry.get('tag_name')
    if not isinstance(tag, str) or not tag.startswith('v') or _version_tuple(tag[1:]) is None:
        return None
    version = tag[1:]
    assets = {
        asset['name'] for asset in entry['assets']
        if isinstance(asset, dict) and isinstance(asset.get('name'), str)
        and asset.get('state') == 'uploaded' and type(asset.get('size')) is int and asset['size'] > 0
    }
    required = {f'Relay-Auditor-{version}-{suffix}' for suffix in _PACKAGE_SUFFIXES}
    if {'SHA256SUMS.txt', *required} <= assets:
        return version
    return None


def _plain_notes(value):
    if not isinstance(value, str):
        return ''
    value = value.replace('\r\n', '\n').replace('\r', '\n')
    value = re.sub(r'^#{1,6}[ \t]+', '', value, flags=re.MULTILINE)
    value = re.sub(r'\[([^\]\n]+)\]\(https?://[^)\s]+\)', r'\1', value)
    value = ''.join(char for char in value if char.isprintable() or char in '\n\t').strip()
    return value[:_MAX_NOTES - 1].rstrip() + '…' if len(value) > _MAX_NOTES else value


def latest_release(current_version, *, opener=None):
    """Return the highest newer packaged version and its notes, including prereleases."""
    highest = _version_tuple(current_version)
    if highest is None:
        raise UpdateUnavailable()
    if opener is None:
        opener = build_opener(ProxyHandler({}), NoRedirect()).open
    request = Request(_RELEASES, method='GET', headers={
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'Codex-Lens',
    })
    try:
        with opener(request, timeout=_TIMEOUT) as response:
            raw = response.read(_MAX_BODY + 1)
        if len(raw) > _MAX_BODY:
            raise UpdateUnavailable()
        entries = json.loads(raw)
    except HTTPError as error:
        error.close()
        raise UpdateUnavailable() from None
    except (OSError, HTTPException, EndpointError, ValueError, RecursionError):
        raise UpdateUnavailable() from None
    if not isinstance(entries, list):
        raise UpdateUnavailable()
    latest = None
    for entry in entries:
        version = _published_version(entry)
        if version is None:
            continue
        parts = _version_tuple(version)
        if parts > highest:
            highest, latest = parts, {'version': version, 'notes': _plain_notes(entry.get('body'))}
    return latest
