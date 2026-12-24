"""Run from the workspace root with ../apex/venv/bin/python -B apps/gateway/db/verify-publishers.py.

Requires a local sibling Apex checkout for its reviewed HTML parsers and audit manifest.
Only publisher HTML supplies article text. The manifest supplies candidate URLs,
stable IDs, and identity checks. No connections to Apex or a database are made.
Reruns skip existing verified articles and hosts in publishers-paused.json.
Review each publisher's restrictions before manually resuming a paused host.
publishers-unresolved.json contains only IDs, including excluded and unfetched rows.
"""

import argparse
import csv
import hashlib
import json
import os
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import urlsplit

import httpx

GATEWAY = Path(__file__).resolve().parents[1]
OUTPUT = GATEWAY / ".catalog"
APEX = GATEWAY.parents[2] / "apex"
MANIFEST = (
    APEX
    / "data/press_release_backfill/20260924/main_v9_catalog_invocation9/catalog.csv"
)
HOSTS = frozenset(
    [
        "al.usembassy.gov",
        "archives.hud.gov",
        "cg.usembassy.gov",
        "fiscal.treasury.gov",
        "home.treasury.gov",
        "news.va.gov",
        "nida.nih.gov",
        "oig.hhs.gov",
        "oig.usaid.gov",
        "paemaritime.navy.mil",
        "ph.usembassy.gov",
        "www.army.mil",
        "www.ars.usda.gov",
        "www.bea.gov",
        "www.bia.gov",
        "www.boem.gov",
        "www.bsee.gov",
        "www.cancer.gov",
        "www.cdc.gov",
        "www.cdfifund.gov",
        "www.cisa.gov",
        "www.cms.gov",
        "www.dhs.gov",
        "www.doi.gov",
        "www.ed.gov",
        "www.eia.gov",
        "www.energy.gov",
        "www.epa.gov",
        "www.faa.gov",
        "www.fda.gov",
        "www.fema.gov",
        "www.financialresearch.gov",
        "www.fincen.gov",
        "www.fna.usda.gov",
        "www.fs.usda.gov",
        "www.fsa.usda.gov",
        "www.fws.gov",
        "www.genome.gov",
        "www.gsa.gov",
        "www.hud.gov",
        "www.ice.gov",
        "www.ihs.gov",
        "www.irs.gov",
        "www.jpl.nasa.gov",
        "www.justice.gov",
        "www.nagb.gov",
        "www.nasa.gov",
        "www.nass.usda.gov",
        "www.nccih.nih.gov",
        "www.nhlbi.nih.gov",
        "www.nih.gov",
        "www.nps.gov",
        "www.nrc.gov",
        "www.nrcs.usda.gov",
        "www.nsf.gov",
        "www.occ.gov",
        "www.opm.gov",
        "www.osmre.gov",
        "www.secretservice.gov",
        "www.ssa.gov",
        "www.state.gov",
        "www.trade.gov",
        "www.tsa.gov",
        "www.ttb.gov",
        "www.usbr.gov",
        "www.uscis.gov",
        "www.usgs.gov",
        "www.uspto.gov",
        "www.va.gov",
        "www.vaoig.gov",
    ]
)

# The parser registry imports Apex settings. Keep dotenv and external DB
# credentials out of this standalone process. The engine is never connected.
with (
    patch.object(sys, "path", [str(APEX), *sys.path]),
    patch("dotenv.load_dotenv", return_value=False),
    patch.dict(
        os.environ, {"APEX_DATABASE_URL": "postgresql://localhost/unused"}, clear=True
    ),
):
    from backend.services.cfo_press_release_ingestion import (
        extract_verified,
        load_sources,
    )

    sources, metadata = load_sources()
PARSERS = {
    (s.agency_code, s.source_key): s for group in sources.values() for s in group
}


def eligible(row):
    url = row["canonical_url"]
    parts = urlsplit(url)
    source = PARSERS.get((row["agency_code"], row["source_key"]))
    return (
        row["quality_status"] == "no_catalogued_unresolved_issue"
        and parts.scheme == "https"
        and parts.netloc in HOSTS
        and not parts.query
        and not parts.fragment
        and "\\" not in url
        and not any(c.isspace() for c in url)
        and source is not None
        and (
            parts.netloc == urlsplit(source.start_url).netloc
            or parts.netloc in getattr(source.parser, "official_hosts", ())
        )
        and source.parser._is_allowed(url)
    )


def verify(row, html):
    if not eligible(row):
        raise ValueError("Release is outside the reviewed publisher scope")
    url = row["canonical_url"]
    source = PARSERS[row["agency_code"], row["source_key"]]
    result = SimpleNamespace(
        url=url, text=html, content_type="text/html", body_bytes=None
    )
    article, _ = extract_verified(result, source, metadata.get(source.source_key))
    digest = hashlib.sha256(article.body_text.encode()).hexdigest()
    if (
        article.url != url
        or article.published_at != row["publication_date"]
        or article.title.split() != row["title"].split()
        or not article.body_text.strip()
        or digest != row["body_sha256"]
    ):
        raise ValueError("Article identity or digest mismatch")
    return {
        "id": int(row["id"]),
        "source": source.agency_code.lower(),
        "url": article.url,
        "title": article.title,
        "published_at": article.published_at,
        "body_text": article.body_text,
        "verified_url": url,
        "sha256": digest,
    }


def batch(host, rows, deadline):
    stop = None
    articles, stats = [], Counter()
    with httpx.Client(
        timeout=5,
        follow_redirects=False,
        headers={"User-Agent": "USAGoalsLabs-PublisherVerifier/1.0"},
    ) as client:
        for i, row in enumerate(rows):
            if time.monotonic() > deadline:
                break
            if not eligible(row) or urlsplit(row["canonical_url"]).netloc != host:
                raise ValueError("Candidate outside publisher scope")
            if i:
                time.sleep(1.25)
            try:
                with client.stream("GET", row["canonical_url"]) as response:
                    if response.status_code != 200:
                        stats[response.status_code] += 1
                        if response.status_code != 404:
                            stop = "http_" + str(response.status_code)
                            break
                        continue
                    if (
                        response.headers.get("content-type", "").split(";")[0]
                        != "text/html"
                    ):
                        stop = "non_html"
                        stats[stop] += 1
                        break
                    raw = bytearray()
                    for chunk in response.iter_bytes(chunk_size=65536):
                        raw.extend(chunk)
                        if len(raw) > 4_000_000:
                            raise ValueError("Page too large")
                    html = raw.decode(response.encoding or "utf-8")
                    articles.append(verify(row, html))
            except httpx.HTTPError:
                stop = "transport_error"
                stats[stop] += 1
                break
            except (ValueError, LookupError) as exc:
                stats[type(exc).__name__] += 1
                if sum(stats.values()) >= 3:
                    stop = "verification_failures"
                    break
    print(host, len(articles), dict(stats), flush=True)
    return articles, stop


def save(name, data):
    target = OUTPUT / (name + ".json")
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf8")
    tmp.replace(target)


def load(name, default):
    path = OUTPUT / (name + ".json")
    return json.loads(path.read_text(encoding="utf8")) if path.exists() else default


def validate_cached(article, row):
    if not (
        set(article)
        == {
            "id",
            "source",
            "url",
            "title",
            "published_at",
            "body_text",
            "verified_url",
            "sha256",
        }
        and article["id"] == int(row["id"])
        and eligible(row)
        and article["source"] == row["agency_code"].lower()
        and article["url"] == article["verified_url"] == row["canonical_url"]
        and article["title"].split() == row["title"].split()
        and article["published_at"] == row["publication_date"]
        and hashlib.sha256(article["body_text"].encode()).hexdigest()
        == article["sha256"]
        == row["body_sha256"]
    ):
        raise ValueError(
            "Existing publisher entry no longer matches the audited manifest"
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--per-host", type=int, default=12)
    parser.add_argument("--seconds", type=int, default=120)
    parser.add_argument(
        "--host",
        action="append",
        choices=sorted(HOSTS),
        metavar="HOST",
        help="Limit the batch to this approved host. Repeat for multiple hosts.",
    )
    args = parser.parse_args()
    if args.per_host < 0 or args.seconds < 0:
        parser.error("Batch limits must be nonnegative")
    deadline = time.monotonic() + args.seconds
    public = load("public/press-releases", [])
    if not public:
        raise ValueError("Capture the public press releases before verifying additions")
    ids, urls = {r["id"] for r in public}, {r["url"] for r in public}
    articles = load("publishers", [])
    paused = load("publishers-paused", {})
    with MANIFEST.open(encoding="utf8") as f:
        rows = {int(row["id"]): row for row in csv.DictReader(f)}
    for article in articles:
        validate_cached(article, rows[article["id"]])
        if article["id"] in ids or article["url"] in urls:
            raise ValueError(
                "Existing publisher entry would duplicate a public release"
            )
        ids.add(article["id"])
        urls.add(article["url"])
    unresolved, groups = {}, defaultdict(list)
    for id_, row in rows.items():
        if id_ in ids or row["canonical_url"] in urls:
            continue
        if row["quality_status"] != "no_catalogued_unresolved_issue":
            unresolved[id_] = "unresolved_qualification"
        elif not eligible(row):
            unresolved[id_] = "unsupported"
        else:
            host = urlsplit(row["canonical_url"]).netloc
            unresolved[id_] = host
            if host not in paused and (not args.host or host in args.host):
                groups[host].append(row)
    with ThreadPoolExecutor(max_workers=8) as pool:
        futures = {}
        for host, candidates in sorted(groups.items(), key=lambda pair: -len(pair[1])):
            candidates.sort(key=lambda r: r["publication_date"], reverse=True)
            future = pool.submit(batch, host, candidates[: args.per_host], deadline)
            futures[future] = host
        for task in as_completed(futures):
            matches, stop = task.result()
            if stop:
                paused[futures[task]] = stop
                save("publishers-paused", paused)
            for article in matches:
                if article["id"] in unresolved and article["url"] not in urls:
                    articles.append(article)
                    del unresolved[article["id"]]
                    urls.add(article["url"])
            if matches:
                save("publishers", sorted(articles, key=lambda a: a["id"]))
                save("publishers-unresolved", sorted(unresolved))
    save("publishers", sorted(articles, key=lambda a: a["id"]))
    save("publishers-unresolved", sorted(unresolved))
    print(len(articles), "verified,", len(unresolved), "unresolved")
    reasons = Counter(
        paused.get(reason, reason if reason not in HOSTS else "remaining")
        for reason in unresolved.values()
    )
    print("Unresolved IDs by eligibility or publisher pause reason", dict(reasons))


if __name__ == "__main__":
    main()
