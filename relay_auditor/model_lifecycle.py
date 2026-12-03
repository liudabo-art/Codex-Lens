"""Reviewed official model changes. A relay may still serve a different deployment."""
from dataclasses import dataclass
from datetime import date, datetime, timezone


LIFECYCLE_VERSION = '2026-12-03-v1'
_GOOGLE = 'https://aistudio.google.com/docs/changelog#12-01-2026'
_ANTHROPIC = 'https://platform.claude.com/docs/en/about-claude/model-deprecations'
_DEEPSEEK = 'https://api-docs.deepseek.com/quick_start/pricing/'
_OPENAI = 'https://developers.openai.com/api/docs/changelog'


@dataclass(frozen=True)
class _Event:
    effective_on: str
    state: str
    source: str
    replacement: str | None = None
    revision: str | None = None


_SONNET_45 = _Event('2026-11-30', 'retired', _ANTHROPIC, 'claude-sonnet-5-5')
_OPUS_45 = _Event('2027-01-22', 'retired', _ANTHROPIC, 'claude-opus-5-5')
_FLASH_LEGACY = _Event('2026-09-10', 'retired', _DEEPSEEK, 'deepseek-flash')
_EVENTS = {
    ('google', 'gemini-2.5-pro'): (_Event('2026-12-01', 'rerouted', _GOOGLE, 'gemini-3.8-flash'),),
    ('google', 'gemini-2.5-flash'): (_Event('2026-12-01', 'rerouted', _GOOGLE, 'gemini-3.5-flash-lite'),),
    ('google', 'gemini-4-argon'): (_Event('2026-12-15', 'rerouted', _GOOGLE, 'gemini-4-carbon'),),
    ('anthropic', 'claude-sonnet-4-5'): (_SONNET_45,),
    ('anthropic', 'claude-sonnet-4-5-20250929'): (_SONNET_45,),
    ('anthropic', 'claude-opus-4-5'): (_OPUS_45,),
    ('anthropic', 'claude-opus-4-5-20251101'): (_OPUS_45,),
    ('deepseek', 'deepseek-v4-flash'): (_FLASH_LEGACY,),
    ('deepseek', 'deepseek-v4-flash-vision-exp'): (_FLASH_LEGACY,),
    ('deepseek', 'deepseek-flash'): (
        _Event('2026-09-10', 'published_revision', 'https://api-docs.deepseek.com/updates/',
               revision='DeepSeek-V4.1-Flash'),
        _Event('2026-10-17', 'published_revision', _DEEPSEEK, revision='DeepSeek-V4.1-Flash-1017'),
    ),
    ('deepseek', 'deepseek-v4-pro'): (
        _Event('2026-08-13', 'published_revision', _DEEPSEEK, revision='DeepSeek-V4-Pro-0813'),
    ),
    ('openai', 'chat-latest'): (_Event('2026-11-24', 'rolling_alias', _OPENAI),),
}

LIFECYCLE_BLOCKERS = frozenset(('reference_model_retired', 'reference_model_rerouted'))


def _utc_today():
    return datetime.now(timezone.utc).date()


def lifecycle_for(preset_id, model, *, as_of=None):
    """Describe an official event using a UTC date, never an inferred relay revision."""
    if not isinstance(model, str) or not isinstance(preset_id, str):
        return None
    if preset_id == 'google':
        model = model.removeprefix('models/')
    events = _EVENTS.get((preset_id, model))
    if not events:
        return None
    if as_of is None:
        as_of = _utc_today()
    elif isinstance(as_of, str):
        as_of = date.fromisoformat(as_of)
    day = as_of.isoformat()
    event = next((entry for entry in reversed(events) if entry.effective_on <= day), events[0])
    result = {'state':event.state, 'effective_on':event.effective_on,
              'effective':event.effective_on <= day, 'source':event.source}
    if event.replacement:
        result['replacement'] = event.replacement
    if event.revision:
        result['revision'] = event.revision
    return result


def lifecycle_issue(preset_id, model, *, as_of=None):
    """Return the fixed blocker for an unusable same-model official reference."""
    event = lifecycle_for(preset_id, model, as_of=as_of)
    if event and event['effective'] and event['state'] in ('retired', 'rerouted'):
        return 'reference_model_' + event['state']
    return None


def published_versions(preset_id=None):
    return frozenset(event.revision for (provider, _), events in _EVENTS.items()
                     if preset_id is None or provider == preset_id
                     for event in events if event.revision)
