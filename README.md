# Dropout Big Picture

- **Author:** John Perry (Churchill College)
- **Profile:** `minimal`

## Getting Started

Install or sync dependencies with [uv](https://docs.astral.sh/uv/):

```bash
uv sync
```

Run a Python script:

```bash
uv run python code/<script>.py
```

Run tests:

```bash
uv run pytest
```
## Project Structure

```text
dropout_big_picture/
├── cad/                  # CAD models, drawings, parts, and manufacturing/G-code
│   ├── drawings/
│   ├── manufacturing/
│   │   └── gcode/
│   └── parts/
├── code/                 # Source code
├── docs/                 # Project documentation (Zensical / Markdown)
├── docs_latex/           # LaTeX reports and non-Markdown documents
│   └── research_documents/
├── ecad/                 # Electrical CAD schematics and PCB layouts
├── ots/                  # Off-the-shelf component files (gitignored)
├── tests/                # Automated pytest test suite
├── project_defaults.json # Project metadata defaults
└── pyproject.toml        # Project and dependency configuration
```

## Documentation

- **`docs/`**: Markdown documentation for this project, built with Zensical.
- **`docs_latex/`**: LaTeX source files, reports, and reference documents (`docs_latex/research_documents/`) that do not fit into Markdown.
