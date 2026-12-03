"""Bounded, service-reported generation metadata; never an identity assertion."""
from dataclasses import dataclass


PUBLIC_TIERS = frozenset(('default', 'standard', 'priority', 'flex', 'fast', 'ultrafast', 'scale', 'batch'))


@dataclass(frozen=True)
class ModelReport:
    model: str | None = None
    tier: str | None = None
    fallback: bool = False
    multiple: bool = False


def public_model(value):
    if not isinstance(value, str):
        return None
    from .model_capabilities import reviewed_model
    from .model_lifecycle import published_versions

    candidate = value.removeprefix('models/') if value.startswith('models/gemini-') else value
    return candidate if reviewed_model(candidate) or candidate in published_versions() else None


def public_tier(value):
    if not isinstance(value, str) or len(value) > 16:
        return None
    value = value.lower()
    return value if value in PUBLIC_TIERS else None


def merge_model_report(previous, *, model=None, tier=None, fallback=False):
    """Collect only known categorical metadata across a bounded response stream."""
    claimed_model, tier = public_model(model), public_tier(tier)
    if previous is None:
        return ModelReport(claimed_model, tier, fallback) if claimed_model or tier or fallback else None
    if fallback:
        # The explicit handoff identifies a new serving attempt. An unknown
        # destination cannot inherit the model named when the stream started.
        return ModelReport(claimed_model, tier, True, previous.multiple)
    # An explicit unreviewed claim cannot be displayed, but should not make the
    # earlier reviewed model look like the only service-reported model.
    models_conflict = bool(isinstance(model, str) and model and previous.model and claimed_model != previous.model)
    tiers_conflict = bool(tier and previous.tier and tier != previous.tier)
    if previous.multiple or models_conflict or tiers_conflict:
        return ModelReport(fallback=previous.fallback, multiple=True)
    return ModelReport(claimed_model or previous.model, tier or previous.tier, previous.fallback)
