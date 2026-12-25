"""Starter smoke tests for Dropout Big Picture."""

import json
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def test_project_defaults_valid():
    defaults_path = PROJECT_ROOT / "project_defaults.json"
    assert defaults_path.is_file()
    data = json.loads(defaults_path.read_text(encoding="utf-8"))
    assert data["project_slug"] == "dropout_big_picture"
