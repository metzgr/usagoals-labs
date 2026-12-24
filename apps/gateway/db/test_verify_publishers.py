"""Offline checks using the sibling Apex virtual environment and fictional HTML."""

import csv
import hashlib
import importlib.util
import sys
import time
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main
from unittest.mock import Mock, patch

import httpx

spec = importlib.util.spec_from_file_location(
    "publishers", Path(__file__).with_name("verify-publishers.py")
)
publishers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publishers)

URL = "https://www.faa.gov/newsroom/sample-release"
BODY = (
    "This is a fictional article used for a verification test. It contains enough "
    "words for the parser to recognize a full paragraph and does not report any real event."
)
HTML = f"""
<html>
<head><link rel="canonical" href="{URL}"></head>
<body>
<div id="content"><article><div class="node__content">
    <h1 class="page__title">Sample release</h1>
    <div class="mb-4">Thursday, April 2, 2026</div>
    <div class="mb-4 clearfix"><p>{BODY}</p></div>
</div></article></div>
</body>
</html>
"""
ROW = {
    "id": "10",
    "source_key": "dot_faa",
    "agency_code": "DOT",
    "quality_status": "no_catalogued_unresolved_issue",
    "title": "Sample release",
    "canonical_url": URL,
    "publication_date": "2026-04-02",
    "body_sha256": hashlib.sha256(BODY.encode()).hexdigest(),
}


class PublisherTests(TestCase):
    def test_verified_publisher_fields_only(self):
        article = publishers.verify(ROW, HTML)
        self.assertEqual(
            article,
            {
                "id": 10,
                "source": "dot",
                "url": URL,
                "verified_url": URL,
                "published_at": "2026-04-02",
                "title": "Sample release",
                "body_text": BODY,
                "sha256": ROW["body_sha256"],
            },
        )
        publishers.validate_cached(article, ROW)

    def test_rejects_changed_article_identity_or_body(self):
        for old, new in (
            ("April 2", "April 3"),
            ("Sample release", "Updated release"),
            (URL, URL + "-other"),
            (BODY, BODY + " More content."),
        ):
            with self.subTest(old=old), self.assertRaises(ValueError):
                publishers.verify(ROW, HTML.replace(old, new))

    def test_rejects_tampered_cached_entry(self):
        article = publishers.verify(ROW, HTML)
        for change in ({"body_text": BODY + "!"}, {"id": 20}, {"extra": "field"}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                publishers.validate_cached(article | change, ROW)

    def test_checks_publisher_domain_and_audit_status_before_network_io(self):
        for override in (
            {"canonical_url": URL.replace("https:", "http:")},
            {"canonical_url": URL.replace("gov", "gov@evil.example")},
            {"canonical_url": URL.replace("gov", "gov:8080")},
            {"canonical_url": URL.replace("gov", "gov.example")},
            {"canonical_url": URL + "?other=1"},
            {"agency_code": "NASA"},
            {"quality_status": "unresolved_qualification"},
        ):
            with self.subTest(override=override):
                self.assertFalse(publishers.eligible(ROW | override))

    def test_never_follows_redirects_or_retries_blocked_hosts(self):
        for status in (301, 403, 429, 503):
            request = Mock(
                return_value=httpx.Response(
                    status, headers={"Location": URL + "-other"}
                )
            )

            client = httpx.Client(transport=httpx.MockTransport(request))
            with (
                self.subTest(status=status),
                patch.object(publishers.httpx, "Client", return_value=client),
            ):
                articles, paused = publishers.batch(
                    "www.faa.gov", [ROW, ROW], time.monotonic() + 5
                )
                self.assertEqual(articles, [])
                self.assertEqual(paused, f"http_{status}")
                request.assert_called_once()

    def test_preserves_prior_verifications_and_skips_paused_publishers(self):
        with TemporaryDirectory() as directory:
            folder = Path(directory)
            manifest = folder / "catalog.csv"
            with manifest.open("w", newline="") as file:
                writer = csv.DictWriter(file, fieldnames=list(ROW))
                writer.writeheader()
                writer.writerow(ROW)
                writer.writerow(ROW | {"id": "11", "canonical_url": URL + "-pending"})
                writer.writerow(
                    ROW
                    | {
                        "id": "12",
                        "quality_status": "unresolved_qualification",
                        "canonical_url": URL + "-excluded",
                    }
                )
            article = publishers.verify(ROW, HTML)
            (folder / "public").mkdir()
            with (
                patch.object(publishers, "OUTPUT", folder),
                patch.object(publishers, "MANIFEST", manifest),
                patch.object(sys, "argv", ["verify-publishers.py"]),
                patch.object(publishers.httpx, "Client") as client,
            ):
                publishers.save(
                    "public/press-releases",
                    [{"id": 1, "url": "https://www.faa.gov/newsroom/earlier"}],
                )
                publishers.save("publishers", [article])
                publishers.save("publishers-paused", {"www.faa.gov": "http_403"})
                publishers.main()
                client.assert_not_called()
                self.assertEqual(publishers.load("publishers", []), [article])
                self.assertEqual(publishers.load("publishers-unresolved", []), [11, 12])


if __name__ == "__main__":
    main()
