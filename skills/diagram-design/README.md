# Diagram Design Skill

## Description

Creates editorial technical and product diagrams as standalone HTML with inline SVG and CSS. It supports branded architecture diagrams, flowcharts, sequence diagrams, data models, timelines, charts, and other structured visual formats. It can also redraw Mermaid and draw.io sources for a specific audience, size, and level of detail.

## Usage examples

- "Create an editorial architecture diagram of this service as standalone HTML."
- "Redraw this Mermaid sequence diagram for a 16:9 engineering presentation."
- "Create a branded database schema diagram using my saved client profile."
- "Turn this draw.io system map into a simplified executive diagram."

## Installation scope

This directory vendors the upstream `skills/diagram-design/` subtree plus the local patches documented below. It does not include the upstream Pi prompt templates, so `/export-diagram`, `/import-mermaid`, `/profile`, and `/doctor` are not installed as standalone commands. Invoke `/skill:diagram-design` and request those workflows in natural language instead.

When no branding is configured, the skill suggests the built-in `default` profile. Accept it for this project in the current conversation or decline to choose another style. Accepting doesn't write files.

Keep the committed vendor snapshot unchanged. The skill ships `blueprint`, `mono-print`, and `graphite` presets. Store profiles in `~/.diagram-design/profiles/` and select one with a project-level `.diagram-design` marker. Without a marker, an explicit `load` or `switch` overwrites the installed `references/style-guide.md`. See [`references/profiles.md`](references/profiles.md).

Upstream onboarding temporarily writes `references/style-guide.md` before saving a profile. After onboarding saves the profile and adds the project marker, restore the committed working copy from the `coding-harness` repository root:

```bash
git restore --source=HEAD -- skills/diagram-design/references/style-guide.md
git status --short -- skills/diagram-design
```

The status command should produce no output. The project marker then reads the saved profile directly without modifying the installed working copy.

## Origin

- Upstream skill: [`skills/diagram-design/`](https://github.com/cathrynlavery/diagram-design/tree/main/skills/diagram-design)
- Upstream repository: [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design)
- Live gallery: [cathrynlavery.github.io/diagram-design](https://cathrynlavery.github.io/diagram-design/)
- Vendored upstream commit: [`95425ddeaa260935288e498ac36f1a8a7cbd90e6`](https://github.com/cathrynlavery/diagram-design/commit/95425ddeaa260935288e498ac36f1a8a7cbd90e6)

## Credits

- Original author and maintainer: **Cathryn Lavery**
- Local packaging and documentation: `coding-harness`

## License

The upstream skill is distributed under the MIT License. See [`LICENSE`](LICENSE) for the retained notice and [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) for bundled asset attribution.

## Local patches

The local skill metadata stays at `2.7`. Use the vendored commit above to identify the upstream snapshot, not the upstream plugin version.

### Playwright discovery

[`local-patches/playwright-chromium-discovery.patch`](local-patches/playwright-chromium-discovery.patch) extends the upstream PNG exporter with discovery of:

1. Python Playwright in the active interpreter, project virtual environments, the shared `~/.venvs/diagram-design` environment, or another Python on `PATH`.
2. Playwright-managed Chromium.
3. A browser named by `DIAGRAM_DESIGN_CHROMIUM`.
4. Chrome, Chromium, or Edge in standard system locations.

The PNG CLI uses Python Playwright only. If no usable Python Playwright environment is found, it reports setup guidance and stops rather than switching to another backend. Managed and system Chromium-family browser discovery remains available through Python Playwright.

The patch preserves upstream's `rasterize(...)` API, positional scale argument, stalled-webfont fallback, and wide-SVG capture behavior. It also retains the local `--scale` and `--check` options. The exporter never installs packages or downloads browsers. Run its tests with:

```bash
PYTHONDONTWRITEBYTECODE=1 python3 scripts/test_export_png.py
PYTHONDONTWRITEBYTECODE=1 python3 scripts/test_self_check_links.py
```

#### Dedicated Python environment

If a preview or export needs Python Playwright and the skill can't find it, the agent offers to create `~/.venvs/diagram-design/`. One approval lets the agent install Playwright there, download Chromium only if needed, and retry. Decline to continue without browser rendering. This choice is separate from branding. See [Renderer setup](references/export.md#renderer-setup) and [the local setup patch](local-patches/setup-prompts.patch).

For manual setup, use a Playwright-supported Python 3.10+ interpreter. This example uses an already-installed `python3.13`:

```bash
VENV="$HOME/.venvs/diagram-design"
python3.13 -m venv "$VENV"
"$VENV/bin/python" -m pip install playwright
"$VENV/bin/python" -m playwright install chromium
"$VENV/bin/python" -m pip freeze > "$VENV/requirements.txt"
```

The PNG exporter discovers this environment after project virtual environments and before other interpreters on `PATH`, so activation or shell-configuration changes are unnecessary. From this skill directory, run `python3 scripts/export_png.py --check` to confirm the selected interpreter and managed browser.

For PDF export and the MCP server, explicitly invoke their scripts with `"$VENV/bin/python"`; PNG's interpreter discovery does not apply to those scripts. Keep the selected Playwright version and its matching managed Chromium together for reproducible rendering. The exporters themselves never install packages or browsers.

### Evidence links

[`local-patches/evidence-links.patch`](local-patches/evidence-links.patch) adds a taste-gate check for clickable requirement/source URLs and commit IDs in generated HTML evidence sections. It prefers confirmed, revision-pinned repository links over local paths and requires an explanation when a link cannot be established. When installed, `verify-and-show-evidence` supplies the detailed link rules. Check actual anchors and their targets; the PNG preview cannot establish clickability.

The patch includes [engineering report guidance](references/engineering-reports.md). It lets `self_check.py` accept HTTP(S) navigation links and embedded JSON downloads while rejecting local sidecar downloads, remote assets, and executable URLs. The link tests above cover these cases.

### Sequence activations

[`local-patches/sequence-activations.patch`](local-patches/sequence-activations.patch) requires visible callee activation bars for modeled synchronous call/return intervals, including nested/self-calls and branch-local execution. It adds an explicit taste-gate check and reinforces the rule for engineering reports. Queue residence and TTL waiting are not method execution; unknown completion must be stated rather than invented. This is an instruction-level correction: `self_check.py` still does not validate activation coverage, and the patch does not change import extractors or existing reports.

## Update from upstream

Updates are manual so each upstream change can be reviewed. From the `coding-harness` repository root, run:

```bash
set -euo pipefail

repo_root=$(git rev-parse --show-toplevel)
target="$repo_root/skills/diagram-design"
if [ -n "$(git -C "$repo_root" status --porcelain -- skills/diagram-design)" ]; then
  echo "Commit or restore local diagram-design changes before updating." >&2
  exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git clone --depth 1 --filter=blob:none --sparse \
  --branch main --single-branch \
  https://github.com/cathrynlavery/diagram-design.git \
  "$tmp/upstream"
git -C "$tmp/upstream" sparse-checkout set skills/diagram-design

rsync -a --delete \
  --exclude README.md \
  --exclude LICENSE \
  --exclude THIRD_PARTY_LICENSES.md \
  --exclude local-patches/ \
  "$tmp/upstream/skills/diagram-design/" \
  "$target/"
cp "$tmp/upstream/LICENSE" "$target/LICENSE"
cp "$tmp/upstream/THIRD_PARTY_LICENSES.md" "$target/THIRD_PARTY_LICENSES.md"

rsync -ainc --delete \
  --exclude README.md \
  --exclude LICENSE \
  --exclude THIRD_PARTY_LICENSES.md \
  --exclude local-patches/ \
  "$tmp/upstream/skills/diagram-design/" \
  "$target/"

for patch in "$target"/local-patches/*.patch; do
  git -C "$repo_root" apply --check "$patch"
  git -C "$repo_root" apply "$patch"
done

PYTHONDONTWRITEBYTECODE=1 python3 "$target/scripts/test_export_png.py"
PYTHONDONTWRITEBYTECODE=1 python3 "$target/scripts/test_self_check_links.py"
python3 "$target/scripts/self_check.py" \
  "$target/assets/example-flowchart.html"
printf '%s\n' 'flowchart LR' '    A[Start] --> B[End]' \
  > "$tmp/sample.mmd"
python3 "$target/scripts/mermaid_extract.py" "$tmp/sample.mmd"
python3 "$target/scripts/drawio_extract.py" --help >/dev/null

git -C "$tmp/upstream" rev-parse HEAD
```

The checksum-mode `rsync` command should produce no output, all local patches must apply cleanly, and the discovery tests and smoke checks should pass. If `git apply --check` fails, restore the committed snapshot and rebase the affected local patch against the new upstream commit; do not force-apply it.

Replace the vendored commit in this README with the printed commit hash, then inspect the update:

```bash
git diff --check
git diff -- skills/diagram-design
```

If the update should not be retained, restore the previously committed snapshot:

```bash
git restore --source=HEAD -- skills/diagram-design
```
