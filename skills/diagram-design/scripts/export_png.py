#!/usr/bin/env python3
"""Export a Diagram Design HTML file to PNG with local runtime discovery."""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Iterable, Mapping, Sequence

PYTHON_OVERRIDE = "DIAGRAM_DESIGN_PYTHON"
BROWSER_OVERRIDE = "DIAGRAM_DESIGN_CHROMIUM"
REEXEC_MARKER = "DIAGRAM_DESIGN_PLAYWRIGHT_REEXEC"
NETWORK_IDLE_TIMEOUT_MS = 15_000
FALLBACK_SETTLE_MS = 4_000
PLAYWRIGHT_PROBE = (
    "import sys; from playwright.sync_api import sync_playwright; "
    "raise SystemExit(0 if sys.version_info >= (3, 10) else 2)"
)
BROWSER_COMMANDS = (
    "chromium",
    "chromium-browser",
    "google-chrome",
    "google-chrome-stable",
    "chrome",
    "microsoft-edge",
    "msedge",
)


class DiscoveryError(RuntimeError):
    """Raised when no usable Playwright runtime or Chromium browser is found."""


@dataclass(frozen=True)
class BrowserCandidate:
    label: str
    executable: Path | None


def unique_paths(paths: Iterable[Path]) -> list[Path]:
    result: list[Path] = []
    seen: set[str] = set()
    for path in paths:
        expanded = path.expanduser()
        key = str(expanded.absolute())
        if key in seen:
            continue
        seen.add(key)
        result.append(expanded)
    return result


def resolve_command(value: str, which: Callable[[str], str | None]) -> Path:
    expanded = Path(value).expanduser()
    if expanded.is_absolute() or "/" in value or "\\" in value:
        return expanded
    resolved = which(value)
    return Path(resolved) if resolved else expanded


def python_candidates(
    source: Path | None = None,
    *,
    environ: Mapping[str, str] = os.environ,
    which: Callable[[str], str | None] = shutil.which,
    current_executable: str = sys.executable,
    cwd: Path | None = None,
) -> list[Path]:
    """Return Python interpreters in deterministic discovery order."""
    candidates: list[Path] = []
    override = environ.get(PYTHON_OVERRIDE)
    if override:
        candidates.append(resolve_command(override, which))

    candidates.append(Path(current_executable))

    for variable in ("VIRTUAL_ENV", "CONDA_PREFIX"):
        prefix = environ.get(variable)
        if prefix:
            candidates.extend(
                (
                    Path(prefix) / "bin/python3",
                    Path(prefix) / "bin/python",
                    Path(prefix) / "Scripts/python.exe",
                )
            )

    roots = [cwd or Path.cwd()]
    if source is not None:
        roots.append(source.resolve().parent)
    for root in unique_paths(roots):
        for directory in (".venv", "venv"):
            candidates.extend(
                (
                    root / directory / "bin/python3",
                    root / directory / "bin/python",
                    root / directory / "Scripts/python.exe",
                )
            )

    for command in ("python3", "python"):
        resolved = which(command)
        if resolved:
            candidates.append(Path(resolved))

    return unique_paths(candidates)


def interpreter_has_playwright(python: Path) -> bool:
    if not python.is_file():
        return False
    try:
        result = subprocess.run(
            [str(python), "-c", PLAYWRIGHT_PROBE],
            capture_output=True,
            check=False,
            text=True,
            timeout=10,
        )
    except (OSError, subprocess.TimeoutExpired):
        return False
    return result.returncode == 0


def find_playwright_python(
    candidates: Sequence[Path],
    probe: Callable[[Path], bool] = interpreter_has_playwright,
) -> Path | None:
    return next((candidate for candidate in candidates if probe(candidate)), None)


def import_playwright_or_reexec(source: Path | None) -> None:
    try:
        from playwright.sync_api import sync_playwright  # noqa: F401

        return
    except ImportError as error:
        import_error = error

    if os.environ.get(REEXEC_MARKER) != "1":
        candidates = python_candidates(source)
        discovered = find_playwright_python(candidates)
        if discovered is not None and discovered.absolute() != Path(sys.executable).absolute():
            environment = dict(os.environ)
            environment[REEXEC_MARKER] = "1"
            os.execve(
                str(discovered),
                [str(discovered), str(Path(__file__).resolve()), *sys.argv[1:]],
                environment,
            )

    raise DiscoveryError(
        "Python Playwright was not found in the active interpreter, project virtual "
        "environments, or PATH. Install it with:\n"
        f"  {sys.executable} -m pip install playwright\n"
        f"  {sys.executable} -m playwright install chromium"
    ) from import_error


def run_node_fallback(source: Path | None, output: Path | None, scale: float, check: bool) -> int:
    node = shutil.which("node")
    if node is None:
        raise DiscoveryError("Node.js is not available for the JavaScript Playwright fallback.")

    environment = dict(os.environ)
    npm = shutil.which("npm")
    if npm is not None:
        try:
            result = subprocess.run(
                [npm, "root", "-g"], capture_output=True, text=True, check=False, timeout=10
            )
            if result.returncode == 0 and result.stdout.strip():
                roots = [environment.get("NODE_PATH", ""), result.stdout.strip()]
                environment["NODE_PATH"] = os.pathsep.join(filter(None, roots))
        except (OSError, subprocess.TimeoutExpired):
            pass  # Project packages and NODE_PATH can still work without npm.

    command = [node, str(Path(__file__).with_name("export_png_node.cjs")), "--scale", str(scale)]
    if check:
        command.append("--check")
    if source is not None:
        command.extend(("--source", str(source)))
    if output is not None:
        command.extend(("--output", str(output)))
    for candidate in system_browser_candidates():
        if candidate.executable is not None:
            command.extend(("--browser", str(candidate.executable.expanduser())))
    try:
        return subprocess.run(command, env=environment, check=False).returncode
    except OSError as error:
        raise DiscoveryError(f"Could not start Node.js Playwright fallback: {error}") from error


def platform_browser_paths(
    *,
    platform_name: str = sys.platform,
    environ: Mapping[str, str] = os.environ,
    home: Path | None = None,
) -> list[Path]:
    user_home = home or Path.home()
    if platform_name == "darwin":
        application_roots = (Path("/Applications"), user_home / "Applications")
        relative_paths = (
            "Google Chrome.app/Contents/MacOS/Google Chrome",
            "Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
            "Chromium.app/Contents/MacOS/Chromium",
            "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        )
        return [root / relative for root in application_roots for relative in relative_paths]

    if platform_name.startswith("win"):
        roots = [
            Path(value)
            for variable in ("LOCALAPPDATA", "PROGRAMFILES", "PROGRAMFILES(X86)")
            if (value := environ.get(variable))
        ]
        relative_paths = (
            "Google/Chrome/Application/chrome.exe",
            "Chromium/Application/chrome.exe",
            "Microsoft/Edge/Application/msedge.exe",
        )
        return [root / relative for root in roots for relative in relative_paths]

    return [
        Path("/usr/bin/chromium"),
        Path("/usr/bin/chromium-browser"),
        Path("/usr/bin/google-chrome"),
        Path("/usr/bin/google-chrome-stable"),
        Path("/usr/bin/microsoft-edge"),
        Path("/snap/bin/chromium"),
    ]


def system_browser_candidates(
    *,
    environ: Mapping[str, str] = os.environ,
    which: Callable[[str], str | None] = shutil.which,
    platform_name: str = sys.platform,
    home: Path | None = None,
) -> list[BrowserCandidate]:
    candidates: list[BrowserCandidate] = []
    override = environ.get(BROWSER_OVERRIDE)
    if override:
        candidates.append(
            BrowserCandidate(
                f"{BROWSER_OVERRIDE} override",
                resolve_command(override, which),
            )
        )

    paths: list[Path] = []
    for command in BROWSER_COMMANDS:
        resolved = which(command)
        if resolved:
            paths.append(Path(resolved))
    paths.extend(
        platform_browser_paths(
            platform_name=platform_name,
            environ=environ,
            home=home,
        )
    )

    existing_labels = {
        str(candidate.executable.expanduser().absolute())
        for candidate in candidates
        if candidate.executable is not None
    }
    for path in unique_paths(paths):
        key = str(path.expanduser().absolute())
        if key not in existing_labels and path.is_file():
            candidates.append(BrowserCandidate(path.name, path))
            existing_labels.add(key)
    return candidates


def launch_browser(playwright, candidates: Sequence[BrowserCandidate] | None = None):
    """Launch managed Chromium, then explicit and discovered system browsers."""
    attempts: list[str] = []
    managed_path = Path(playwright.chromium.executable_path)
    try:
        return playwright.chromium.launch(), f"Playwright Chromium ({managed_path})"
    except Exception as error:  # The default may use a headless-shell-only install.
        attempts.append(f"Playwright Chromium: {error}")

    resolved_candidates = (
        list(candidates) if candidates is not None else system_browser_candidates()
    )
    for candidate in resolved_candidates:
        executable = candidate.executable
        if executable is None or not executable.expanduser().is_file():
            attempts.append(f"{candidate.label}: executable not found at {executable}")
            continue
        try:
            browser = playwright.chromium.launch(executable_path=str(executable.expanduser()))
            return browser, f"{candidate.label} ({executable.expanduser()})"
        except Exception as error:  # Continue to the next installed Chromium-family browser.
            attempts.append(f"{candidate.label}: {error}")

    detail = "\n  - ".join(attempts) if attempts else "No browser candidates were found."
    raise DiscoveryError(
        "Playwright is installed, but no usable Chromium-family browser was found. "
        f"Discovery attempts:\n  - {detail}\n"
        f"Install the managed browser with:\n  {sys.executable} -m playwright install chromium\n"
        f"Or set {BROWSER_OVERRIDE} to a Chrome, Chromium, or Edge executable."
    )


def scale_value(value: str) -> float:
    try:
        scale = float(value)
    except ValueError as error:
        raise argparse.ArgumentTypeError("scale must be a number from 1 through 4") from error
    if not 1 <= scale <= 4:
        raise argparse.ArgumentTypeError("scale must be from 1 through 4")
    return scale


def rasterize(
    src: Path,
    out: Path,
    scale: float = 2,
    *,
    network_idle_timeout_ms: int = NETWORK_IDLE_TIMEOUT_MS,
    fallback_settle_ms: int = FALLBACK_SETTLE_MS,
) -> tuple[str, str]:
    from playwright.sync_api import TimeoutError as PlaywrightTimeoutError, sync_playwright

    src = src.expanduser().resolve()
    out = out.expanduser().resolve()
    if not src.is_file():
        raise DiscoveryError(f"Source HTML file not found: {src}")
    if src.name == "index.html" and src.parent.name == "assets":
        raise DiscoveryError("Refusing to export the multi-diagram assets/index.html gallery.")
    out.parent.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser, browser_description = launch_browser(playwright)
        try:
            page = browser.new_page(device_scale_factor=scale)
            page.goto(
                src.resolve().as_uri() + "?motion=static",
                wait_until="domcontentloaded",
            )
            try:
                page.wait_for_load_state("networkidle", timeout=network_idle_timeout_ms)
            except PlaywrightTimeoutError:
                # Proxied networks may stall webfont subrequests past any deadline.
                # Cancel the outstanding load so capture cannot block on it again.
                page.evaluate("window.stop()")
                page.wait_for_timeout(fallback_settle_ms)
                print(
                    "warning: webfont request stalled - captured with fallback "
                    "typography; the PNG may not match the intended fonts",
                    file=sys.stderr,
                )
            page.evaluate("document.fonts.ready")
            if not page.locator("[data-motion-root]").evaluate_all(
                "roots => roots.every(root => root.dataset.frame === 'static')"
            ):
                raise RuntimeError("motion export requires a complete static frame")
            svg = page.locator("svg").first
            # Capture at one CSS pixel per viewBox unit before applying the multiplier.
            svg.evaluate(
                """el => {
                    const box = el.viewBox.baseVal;
                    if (![box.width, box.height].every(n => Number.isFinite(n) && n > 0))
                        throw new Error('PNG export requires a nonzero finite viewBox');
                    for (const [axis, size] of [['width', box.width], ['height', box.height]])
                        for (const prefix of ['', 'min-', 'max-'])
                            el.style.setProperty(prefix + axis, size + 'px', 'important');
                }"""
            )
            # Release every clipping ancestor so a wide SVG is captured whole.
            svg.evaluate(
                "el => { for (let a = el.parentElement; a; a = a.parentElement) "
                "a.style.setProperty('overflow', 'visible', 'important'); }"
            )
            svg.screenshot(path=out, omit_background=True)
            return browser_description, browser.version
        finally:
            browser.close()


def check_environment() -> tuple[str, str]:
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        browser, browser_description = launch_browser(playwright)
        try:
            return browser_description, browser.version
        finally:
            browser.close()


def parser() -> argparse.ArgumentParser:
    argument_parser = argparse.ArgumentParser(
        description=(
            "Export a Diagram Design HTML file to PNG using discovered "
            "Playwright and Chromium."
        ),
    )
    argument_parser.add_argument("source", nargs="?", type=Path, help="source diagram HTML")
    argument_parser.add_argument("output", nargs="?", type=Path, help="output PNG path")
    argument_parser.add_argument("scale", nargs="?", type=scale_value, default=2.0)
    argument_parser.add_argument("--scale", dest="scale_override", type=scale_value)
    argument_parser.add_argument(
        "--check",
        action="store_true",
        help="discover and launch a browser without exporting",
    )
    return argument_parser


def main(argv: Sequence[str] | None = None) -> int:
    arguments = parser().parse_args(argv)
    if not arguments.check and arguments.source is None:
        parser().error("source is required unless --check is used")

    source = arguments.source.expanduser() if arguments.source is not None else None
    try:
        try:
            import_playwright_or_reexec(source)
        except DiscoveryError as error:
            print(f"{error}\nTrying already-installed Node.js Playwright instead.", file=sys.stderr)
            scale = arguments.scale_override if arguments.scale_override is not None else arguments.scale
            return run_node_fallback(source, arguments.output, scale, arguments.check)
        if arguments.check:
            browser_description, browser_version = check_environment()
            print(
                f"Playwright ready: python={sys.executable}; "
                f"browser={browser_description}; version={browser_version}"
            )
            return 0

        assert source is not None
        output = arguments.output or source.with_suffix(".png")
        scale = arguments.scale_override if arguments.scale_override is not None else arguments.scale
        browser_description, browser_version = rasterize(source, output, scale)
        print(
            f"PNG written to {output.expanduser().resolve()} using "
            f"{browser_description}; version={browser_version}; scale={scale:g}"
        )
        return 0
    except DiscoveryError as error:
        print(f"export_png: {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
