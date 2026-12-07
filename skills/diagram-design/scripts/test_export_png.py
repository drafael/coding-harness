#!/usr/bin/env python3
"""Tests for export_png.py runtime and Chromium discovery."""

from __future__ import annotations

import argparse
import importlib.util
import sys
import tempfile
from io import StringIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

SCRIPT = Path(__file__).with_name("export_png.py")


def load_module():
    sys.dont_write_bytecode = True
    spec = importlib.util.spec_from_file_location("diagram_design_export_png", SCRIPT)
    if spec is None or spec.loader is None:
        raise AssertionError("could not load export_png.py")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def touch(path: Path) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("placeholder\n", encoding="utf-8")
    path.chmod(0o755)
    return path


class FakeBrowser:
    version = "123.0"

    def close(self) -> None:
        return None


class FakeChromium:
    def __init__(self, executable_path: Path, outcomes: list[object]) -> None:
        self.executable_path = str(executable_path)
        self.outcomes = outcomes
        self.launches: list[dict[str, str]] = []

    def launch(self, **kwargs):
        self.launches.append(kwargs)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


class FakePlaywright:
    def __init__(self, chromium: FakeChromium) -> None:
        self.chromium = chromium


def main() -> int:
    module = load_module()

    with tempfile.TemporaryDirectory(prefix="export-png-test-") as temp_dir:
        root = Path(temp_dir)
        override = touch(root / "override/python")
        current = touch(root / "current/python")
        path_python = touch(root / "path/python3")
        project_python = touch(root / "project/.venv/bin/python3")

        def which_python(command: str) -> str | None:
            return str(path_python) if command == "python3" else None

        candidates = module.python_candidates(
            root / "project/diagram.html",
            environ={module.PYTHON_OVERRIDE: str(override)},
            which=which_python,
            current_executable=str(current),
            cwd=root / "project",
        )
        if candidates[:3] != [override, current, project_python]:
            raise AssertionError(f"unexpected Python candidate order: {candidates[:3]}")
        if candidates.count(path_python) != 1:
            raise AssertionError("PATH Python was not discovered exactly once")
        print("OK: Python discovery prioritizes override, active runtime, and project virtualenv")

        shared_python = touch(root / "home/.venvs/diagram-design/bin/python3")
        with patch.object(module.Path, "home", return_value=root / "home"):
            shared_candidates = module.python_candidates(
                root / "project/diagram.html",
                environ={},
                which=which_python,
                current_executable=str(current),
                cwd=root / "project",
            )
        if not shared_candidates.index(project_python) < shared_candidates.index(shared_python) < shared_candidates.index(path_python):
            raise AssertionError("shared skill environment must follow project environments and precede PATH")
        if root / "home/.venvs/diagram-design/Scripts/python.exe" not in shared_candidates:
            raise AssertionError("shared environment discovery omitted the Windows interpreter")
        print("OK: shared skill virtualenv is discovered after project environments and before PATH")

        venv_link = root / "symlink-venv/python"
        venv_link.parent.mkdir(parents=True)
        try:
            venv_link.symlink_to(current)
        except OSError as error:
            print(f"SKIP: virtualenv symlink identity check unavailable: {error}")
        else:
            distinct_invocations = module.unique_paths([venv_link, current])
            if distinct_invocations != [venv_link, current]:
                raise AssertionError(
                    "virtualenv interpreter symlink was collapsed into its base Python"
                )
            print("OK: virtualenv interpreter remains distinct from its base Python binary")

        unexpected_lookup = False

        def reject_lookup(_command: str) -> str | None:
            nonlocal unexpected_lookup
            unexpected_lookup = True
            return None

        relative_override = module.resolve_command("./custom-python", reject_lookup)
        if relative_override != Path("custom-python") or unexpected_lookup:
            raise AssertionError(
                "relative executable override was incorrectly resolved through PATH"
            )
        print("OK: explicit relative executable paths bypass PATH lookup")

        probed: list[Path] = []

        def probe(candidate: Path) -> bool:
            probed.append(candidate)
            return candidate == project_python

        discovered = module.find_playwright_python(candidates, probe)
        if discovered != project_python or probed[-1] != project_python:
            raise AssertionError("Playwright interpreter probing did not stop at the first match")
        print("OK: Playwright interpreter probe selects the first usable runtime")

        browser_override = touch(root / "browsers/override-chrome")
        path_browser = touch(root / "browsers/chromium")

        def which_browser(command: str) -> str | None:
            return str(path_browser) if command == "chromium" else None

        browsers = module.system_browser_candidates(
            environ={module.BROWSER_OVERRIDE: str(browser_override)},
            which=which_browser,
            platform_name="linux",
            home=root,
        )
        if [candidate.executable for candidate in browsers[:2]] != [
            browser_override,
            path_browser,
        ]:
            raise AssertionError(f"unexpected browser candidate order: {browsers}")
        print("OK: browser discovery prioritizes explicit override before PATH")

        managed = touch(root / "managed/chrome")
        managed_chromium = FakeChromium(managed, [FakeBrowser()])
        browser, description = module.launch_browser(FakePlaywright(managed_chromium), [])
        if not isinstance(browser, FakeBrowser) or managed_chromium.launches != [{}]:
            raise AssertionError("managed Chromium was not launched first")
        if "Playwright Chromium" not in description:
            raise AssertionError(f"managed browser description missing: {description}")
        print("OK: Playwright-managed Chromium is preferred")

        missing_managed = root / "missing/chrome"
        fallback_chromium = FakeChromium(
            missing_managed,
            [RuntimeError("missing managed browser"), RuntimeError("broken override"), FakeBrowser()],
        )
        first = module.BrowserCandidate("override", browser_override)
        second = module.BrowserCandidate("PATH Chromium", path_browser)
        browser, description = module.launch_browser(
            FakePlaywright(fallback_chromium),
            [first, second],
        )
        if not isinstance(browser, FakeBrowser):
            raise AssertionError("system browser fallback did not return a browser")
        if fallback_chromium.launches != [
            {},
            {"executable_path": str(browser_override)},
            {"executable_path": str(path_browser)},
        ]:
            raise AssertionError(f"unexpected fallback launches: {fallback_chromium.launches}")
        if "PATH Chromium" not in description:
            raise AssertionError(f"fallback description missing: {description}")
        print("OK: failed browser candidates fall through to the next installed browser")

        headless_chromium = FakeChromium(missing_managed, [FakeBrowser()])
        module.launch_browser(FakePlaywright(headless_chromium), [])
        if headless_chromium.launches != [{}]:
            raise AssertionError("headless-shell-only installation was not tried")
        print("OK: default launch supports a headless-shell-only installation")

        no_browser = FakeChromium(missing_managed, [RuntimeError("missing browser")])
        try:
            module.launch_browser(FakePlaywright(no_browser), [])
        except module.DiscoveryError as error:
            if "playwright install chromium" not in str(error):
                raise AssertionError(f"missing remediation in discovery error: {error}")
        else:
            raise AssertionError("missing browsers did not raise DiscoveryError")
        print("OK: missing browser reports actionable remediation")

    for value in ("1", "1.25", "2", "4"):
        module.scale_value(value)
    for value in ("0.5", "4.1", "invalid"):
        try:
            module.scale_value(value)
        except argparse.ArgumentTypeError:
            continue
        raise AssertionError(f"invalid scale accepted: {value}")
    print("OK: export scale accepts the documented 1 through 4 range")

    for args, expected in (
        (["in.html", "out.png"], 2.0),
        (["in.html", "out.png", "1.25"], 1.25),
        (["in.html", "out.png", "--scale", "3"], 3.0),
    ):
        parsed = module.parser().parse_args(args)
        actual = parsed.scale_override if parsed.scale_override is not None else parsed.scale
        if actual != expected:
            raise AssertionError(f"scale argument mismatch: {args}")
    print("OK: upstream positional scale and local --scale remain supported")

    with tempfile.TemporaryDirectory(prefix="export-png-render-test-") as temp_dir:
        source = Path(temp_dir) / "diagram #1%.html"
        source.write_text('<svg viewBox="0 0 1280 720"></svg>', encoding="utf-8")
        output = Path(temp_dir) / "out.png"

        for stalled, static in ((False, True), (True, True), (False, False)):
            page = MagicMock()
            motion = MagicMock()
            motion.evaluate_all.return_value = static
            diagram = MagicMock()
            page.locator.side_effect = lambda selector: motion if selector == "[data-motion-root]" else SimpleNamespace(first=diagram)
            if stalled:
                page.wait_for_load_state.side_effect = TimeoutError("stalled font")
            browser = MagicMock()
            browser.version = "123.0"
            browser.new_page.return_value = page
            context = MagicMock()
            api = SimpleNamespace(
                sync_playwright=lambda: context,
                TimeoutError=TimeoutError,
            )
            with patch.dict(sys.modules, {"playwright.sync_api": api}), patch.object(
                module, "launch_browser", return_value=(browser, "test browser")
            ):
                if static:
                    result = module.rasterize(source, output, 1.25)
                    if result != ("test browser", "123.0"):
                        raise AssertionError("browser diagnostics were lost")
                    diagram.screenshot.assert_called_once_with(path=output.resolve(), omit_background=True)
                else:
                    try:
                        module.rasterize(source, output)
                    except RuntimeError:
                        pass
                    else:
                        raise AssertionError("incomplete static frame was accepted")
                    diagram.screenshot.assert_not_called()
            browser.close.assert_called_once()
            page.goto.assert_called_once_with(
                source.resolve().as_uri() + "?motion=static",
                wait_until="domcontentloaded",
            )
            if stalled:
                page.evaluate.assert_any_call("window.stop()")
                page.wait_for_timeout.assert_called_once_with(module.FALLBACK_SETTLE_MS)
            if static:
                expressions = [call.args[0] for call in diagram.evaluate.call_args_list]
                if not any("min-" in expression and "max-" in expression for expression in expressions):
                    raise AssertionError("upstream exact viewBox sizing was lost")
                if not any("overflow" in expression for expression in expressions):
                    raise AssertionError("upstream clipping release was lost")
    print("OK: rasterize preserves static-frame validation, font fallback, sizing, and cleanup")

    with patch.object(module, "import_playwright_or_reexec", side_effect=module.DiscoveryError("missing Python Playwright")), patch.object(
        module.subprocess, "run"
    ) as run, patch.object(module.sys, "stderr", new_callable=StringIO) as stderr:
        if module.main(["source.html", "output.png", "--scale", "1.25"]) != 2:
            raise AssertionError("missing Python Playwright did not fail")
        if "missing Python Playwright" not in stderr.getvalue():
            raise AssertionError("Python setup diagnostics were lost")
        run.assert_not_called()

    with patch.object(module, "import_playwright_or_reexec"), patch.object(
        module, "check_environment", return_value=("Python browser", "123")
    ) as check:
        if module.main(["--check"]) != 0:
            raise AssertionError("Python environment check failed")
        check.assert_called_once_with()
    print("OK: Python-only export reports missing runtimes without invoking another backend")

    print("All export PNG discovery tests passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
