"""Bounded supporting evidence for matching conditions, not model identities."""
from datetime import date, datetime, timezone
import re

from .model_evidence import PUBLIC_TIERS, public_model
from .model_lifecycle import lifecycle_for


SOURCE_KINDS = ('relay', 'reference', 'official_api')
CONFLICTS = frozenset(('reported_model_mismatch', 'reported_version_mismatch', 'reported_settings_changed',
                       'reported_tier_mismatch', 'service_fallback'))
SIDE_FLAGS = ('reported_model_mismatch', 'reported_settings_changed', 'service_fallback')
FAMILY_PRESETS = {'gpt': 'openai', 'claude': 'anthropic', 'gemini': 'google', 'deepseek': 'deepseek'}


def clean_evidence(value):
    """Only persist official public model vocabulary, tier enums and fixed flags."""
    if not isinstance(value, dict):
        return None
    result = {}
    for source in SOURCE_KINDS:
        side = value.get(source)
        if not isinstance(side, dict):
            continue
        clean = {flag: True for flag in SIDE_FLAGS if side.get(flag) is True}
        if not clean.get('reported_settings_changed'):
            model = public_model(side.get('reported_model'))
            if model:
                clean['reported_model'] = model
            tier = side.get('service_tier')
            if isinstance(tier, str) and tier in PUBLIC_TIERS:
                clean['service_tier'] = tier
        result[source] = clean
    return result or None


def reported_matches(requested, reported, lifecycle):
    if requested == reported or reported == lifecycle.get('revision'):
        return True
    # A public dated snapshot can be the provider's concrete answer to an alias.
    return reported.startswith(requested + '-') and bool(
        re.fullmatch(r'(?:20\d{2}-\d{2}-\d{2}|\d{8})', reported[len(requested) + 1:]))


def observe_response(result, source, response):
    report = getattr(response, 'model_report', None)
    if not report or source not in SOURCE_KINDS:
        return
    evidence = result['comparison_evidence'][source]
    if report.fallback:
        evidence['service_fallback'] = True
    model = public_model(report.model)
    requested = public_model(result.get('reference_model' if source == 'reference' else 'model'))
    lifecycle = public_lifecycle(result, source)
    if model and requested and not reported_matches(requested, model, lifecycle):
        # A rolling alias has no published mapping to a concrete version in
        # our catalog; keep the version for segmentation without asserting it.
        if lifecycle.get('state') != 'rolling_alias':
            evidence['reported_model_mismatch'] = True
    if report.multiple:
        evidence['reported_settings_changed'] = True
    observed = {'reported_model': model, 'service_tier': report.tier}
    for key, value in observed.items():
        if value is None:
            continue
        if key in evidence and evidence[key] != value:
            evidence['reported_settings_changed'] = True
        evidence[key] = value
    if evidence.get('reported_settings_changed'):
        for key in observed:
            evidence.pop(key, None)


def comparison_conflict(record):
    evidence = record.get('comparison_evidence') or {}
    if 'reference' not in evidence:
        return None
    for flag in SIDE_FLAGS:
        if any(side.get(flag) for side in evidence.values()):
            return flag
    relay_side, official_side = evidence.get('relay') or {}, evidence['reference']
    relay_version, official_version = relay_side.get('reported_model'), official_side.get('reported_model')
    if (relay_version and official_version and relay_version != official_version
            and relay_version != public_model(record.get('model'))
            and official_version != public_model(record.get('reference_model'))):
        return 'reported_version_mismatch'
    target, reference = relay_side.get('service_tier'), official_side.get('service_tier')
    if target and reference and target != reference and {target, reference} != {'default', 'standard'}:
        return 'reported_tier_mismatch'
    return None


def public_lifecycle(record, source):
    stamp = record.get('evaluated_at')
    try:
        day = date.fromisoformat(stamp[:10]) if isinstance(stamp, str) else None
    except ValueError:
        return {}
    if day is None:
        return {}
    if source == 'reference':
        preset, model = record.get('reference_preset'), record.get('reference_model')
    else:
        preset, model = None, record.get('model')
    if not preset and isinstance(model, str):
        from .families import family_for
        preset = FAMILY_PRESETS.get(family_for(model))
    return lifecycle_for(preset, model, as_of=day) or {}


def historical_conditions(record):
    """Compare recorded settings and responses against the reviewed event timeline."""
    binding = tuple(record.get(field) for field in (
        'target_id', 'model', 'protocol_id', 'suite_version', 'mode', 'reference_model',
        'reference_preset', 'reference_protocol_id', 'sample_count',
        'comparison_conditions', 'reference_comparison_conditions'))
    evidence = record.get('comparison_evidence') or {}
    sides = []
    for source in (record.get('source_kind') or 'relay', 'reference'):
        event = public_lifecycle(record, source)
        epoch = (event.get('state'), event.get('effective_on'), event.get('revision')) if event.get('effective') else None
        side = evidence.get(source) or {}
        sides.append((epoch, side.get('reported_model'), side.get('service_tier')))
    return binding, tuple(sides)


def evidence_unstable(record):
    return any(any(side.get(flag) for flag in SIDE_FLAGS)
               for side in (record.get('comparison_evidence') or {}).values()) or bool(record.get('comparison_conflict'))


def same_lifecycle_window(record, *, today=None):
    today = today or datetime.now(timezone.utc).date()
    current = dict(record, evaluated_at=today.isoformat())
    return not evidence_unstable(record) and historical_conditions(record) == historical_conditions(current)
