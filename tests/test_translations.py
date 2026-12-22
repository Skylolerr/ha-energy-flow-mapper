"""Every translation has the same keys and placeholders as strings.json."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pytest

from custom_components.energy_flow_mapper.solar_setup import Blocked

BASE = Path(__file__).parent.parent / "custom_components" / "energy_flow_mapper"
PLACEHOLDER = re.compile(r"\{(\w+)\}")


def flatten(data: dict[str, Any], prefix: str = "") -> dict[str, str]:
    """Return a flat {dotted.key: text} mapping."""
    flat: dict[str, str] = {}
    for key, value in data.items():
        if isinstance(value, dict):
            flat |= flatten(value, f"{prefix}{key}.")
        else:
            flat[prefix + key] = value
    return flat


def load(path: Path) -> dict[str, str]:
    return flatten(json.loads(path.read_text(encoding="utf-8")))


STRINGS = load(BASE / "strings.json")


@pytest.mark.parametrize("language", ["en", "de", "fr", "it"])
def test_translation_matches_strings(language: str) -> None:
    translation = load(BASE / "translations" / f"{language}.json")
    assert translation.keys() == STRINGS.keys()
    for key, text in STRINGS.items():
        assert sorted(PLACEHOLDER.findall(translation[key])) == sorted(
            PLACEHOLDER.findall(text)
        ), key


def test_english_translation_is_strings() -> None:
    assert load(BASE / "translations" / "en.json") == STRINGS


@pytest.mark.parametrize(
    ("language", "word"),
    [("en", "groups"), ("de", "Gruppen"), ("fr", "groupes"), ("it", "gruppi")],
)
def test_conflict_mentions_groups(language: str, word: str) -> None:
    # A concurrent save of groups alone is a conflict too.
    translation = load(BASE / "translations" / f"{language}.json")
    assert word in translation["exceptions.conflict.message"]


@pytest.mark.parametrize(
    ("language", "word"),
    [("en", "devices"), ("de", "Geräte"), ("fr", "appareils"), ("it", "dispositivi")],
)
def test_group_loop_mentions_devices(language: str, word: str) -> None:
    # move_group below one of the group's own devices is a loop too.
    translation = load(BASE / "translations" / f"{language}.json")
    assert word in translation["exceptions.group_loop.message"]


def test_every_setup_reason_has_a_message() -> None:
    # Each reason the solar setup is blocked for is also an exception key.
    missing = [r for r in Blocked if f"exceptions.{r}.message" not in STRINGS]
    assert missing == []


def test_every_rest_refusal_has_a_message() -> None:
    # The refusals of rest devices, read from the module that raises them.
    source = (BASE / "untracked_meter.py").read_text(encoding="utf-8")
    keys = set(re.findall(r'_refused\("(\w+)"\)', source))
    assert "rest_not_removed" in keys
    missing = [key for key in keys if f"exceptions.{key}.message" not in STRINGS]
    assert missing == []
