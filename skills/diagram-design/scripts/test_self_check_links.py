#!/usr/bin/env python3
"""Check that citation navigation does not weaken single-file resource checks."""

from __future__ import annotations

import tempfile
import unittest
from pathlib import Path

import self_check as subject


class EvidenceLinkTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory(prefix="diagram-link-test-")
        self.addCleanup(directory.cleanup)
        self.path = Path(directory.name) / "links.html"

    def document(self, footer="", head="", svg=""):
        self.path.write_text(
            '<!doctype html><html lang="en"><head><meta charset="UTF-8">'
            '<title>Evidence</title>' + head + '</head><body><h1>Evidence</h1>'
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 60" '
            'role="img" aria-labelledby="links-title links-desc">'
            '<title id="links-title">Evidence</title>'
            '<desc id="links-desc">A diagram with source evidence.</desc>'
            '<rect width="100" height="60" fill="white"/>' + svg + '</svg>'
            '<footer>' + footer + '</footer></body></html>',
            encoding="utf-8",
        )
        return self.path

    def test_http_and_https_citations_pass_including_offline_mode(self):
        path = self.document(
            '<a href="https://example.org/repo/-/commit/123">Commit</a>'
            '<a href="http://example.org/docs">Documentation</a>'
        )
        self.assertEqual(subject.verify(path), [])
        self.assertEqual(subject.verify(path, offline=True), [])

    def test_citing_google_fonts_is_not_the_same_as_loading_it(self):
        path = self.document('<a href="https://fonts.googleapis.com/css2?family=Geist">Font source</a>')
        self.assertEqual(subject.verify(path, offline=True), [])

    def test_remote_images_scripts_and_stylesheets_remain_rejected(self):
        for markup in (
            '<img src="https://example.org/image.png">',
            '<script src="https://example.org/script.js"></script>',
            '<link rel="stylesheet" href="https://example.org/style.css">',
        ):
            with self.subTest(markup=markup):
                findings = subject.verify(self.document(footer=markup))
                self.assertTrue(any("remote" in finding for finding in findings), findings)
        findings = subject.verify(self.document(svg='<image href="https://example.org/image.svg"/>'))
        self.assertTrue(any("remote reference on <image>" in finding for finding in findings), findings)

    def test_executable_links_and_attributes_remain_rejected(self):
        for url in ("javascript:alert(1)", "data:text/html,executable"):
            with self.subTest(url=url):
                findings = subject.verify(self.document(f'<a href="{url}">Source</a>'))
                self.assertTrue(any("executable URL" in finding for finding in findings), findings)
        findings = subject.verify(self.document('<a href="https://example.org" onclick="alert(1)">Source</a>'))
        self.assertTrue(any("executable attribute" in finding for finding in findings), findings)

    def test_embedded_json_evidence_download_passes_offline(self):
        path = self.document(
            '<a download="evidence.json" '
            'href="data:application/json;base64,eyJwYXNzZWQiOjI0fQ==">Evidence</a>'
        )
        self.assertEqual(subject.verify(path, offline=True), [])

    def test_local_download_dependencies_are_not_portable(self):
        for url in ('evidence.json', '/tmp/evidence.json', 'file:///tmp/evidence.json'):
            with self.subTest(url=url):
                findings = subject.verify(self.document(f'<a download="evidence.json" href="{url}">Evidence</a>'))
                self.assertTrue(any('local download is not portable' in finding for finding in findings), findings)

    def test_json_data_is_not_a_rendering_resource(self):
        findings = subject.verify(self.document('<img src="data:application/json;base64,e30=">'))
        self.assertTrue(any('non-image data URL' in finding for finding in findings), findings)

    def test_remote_css_images_remain_rejected(self):
        findings = subject.verify(self.document(head='<style>rect { fill: url(https://example.org/image.svg); }</style>'))
        self.assertIn("non-fragment CSS url() is not allowed", findings)

    def test_offline_mode_still_rejects_google_fonts_stylesheet(self):
        path = self.document(head='<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist">')
        self.assertEqual(subject.verify(path), [])
        self.assertTrue(any("offline: file loads Google Fonts" in finding for finding in subject.verify(path, offline=True)))


if __name__ == "__main__":
    unittest.main()
