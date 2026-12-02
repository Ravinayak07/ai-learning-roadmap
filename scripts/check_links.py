#!/usr/bin/env python3
"""Check every link in content/ (or only in the files you name).

    python3 scripts/check_links.py                      # all files
    python3 scripts/check_links.py content/16-week/2-retrieval-rag.yaml
    python3 scripts/check_links.py --report report.md   # also write a Markdown report

Results:
  broken     404/410, unknown host, or a YouTube video that no longer exists. Exits with status 1.
  unverified the site refused an automated check (401/403/429, 5xx, timeout). Open these by hand.
  moved      a permanent redirect to a different address. Worth updating, not urgent.
"""
import argparse
import concurrent.futures
import json
import pathlib
import re
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

try:
    import yaml
except ImportError:
    sys.exit("PyYAML is missing. Install it with:  pip install -r requirements.txt")

ROOT = pathlib.Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
UA = "Mozilla/5.0 (compatible; ai-learning-roadmap-link-check)"
MD_LINK = re.compile(r"\]\((https?://[^)\s]+)\)")


def collect(files):
    """Map each URL to the places it appears: 'file > field path'."""
    found = {}

    def walk(v, where):
        if isinstance(v, dict):
            for k, x in v.items():
                if k == "url" and isinstance(x, str):
                    found.setdefault(x, []).append(where)
                else:
                    walk(x, "%s > %s" % (where, k))
        elif isinstance(v, list):
            for i, x in enumerate(v):
                walk(x, "%s[%d]" % (where, i + 1))
        elif isinstance(v, str):
            for u in MD_LINK.findall(v):
                found.setdefault(u, []).append(where)

    for f in files:
        walk(yaml.safe_load(f.read_text(encoding="utf-8")), f.relative_to(ROOT).as_posix())
    return found


class Redirects(urllib.request.HTTPRedirectHandler):
    """Follow 308 redirects too: urllib only does so from Python 3.11."""
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, 307 if code == 308 else code, msg, headers, newurl)

    http_error_308 = urllib.request.HTTPRedirectHandler.http_error_302


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


OPENER = urllib.request.build_opener(Redirects)


def same_place(a, b):
    n = lambda u: re.sub(r"^https?://(www\.)?", "", u).rstrip("/").lower()
    return n(a) == n(b)


def fetch(url, method):
    req = urllib.request.Request(url, method=method, headers={"User-Agent": UA, "Accept": "text/html,*/*;q=0.8"})
    with OPENER.open(req, timeout=20) as r:
        if method == "GET":
            r.read(2048)
        return r.status, r.geturl()


def youtube_video(url):
    u = urllib.parse.urlparse(url)
    host = u.netloc.lower().removeprefix("www.").removeprefix("m.")
    if host == "youtu.be" or (host == "youtube.com" and (u.path == "/watch" or u.path == "/playlist")):
        return url
    return None


HOST_SLOTS, HOST_LOCK = {}, threading.Lock()


def check(url):
    """Return (status, detail). At most two requests at a time per site, and one retry when a site says "too many requests"."""
    host = urllib.parse.urlparse(url).netloc
    with HOST_LOCK:
        slot = HOST_SLOTS.setdefault(host, threading.Semaphore(2))
    with slot:
        result = check_once(url)
        if result == ("unverified", "HTTP 429"):
            time.sleep(10)
            result = check_once(url)
    return result


def check_once(url):
    try:
        yt = youtube_video(url)
        if yt:
            try:
                fetch("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(yt, safe=""), "GET")
                return "ok", ""
            except urllib.error.HTTPError as e:
                if e.code in (400, 404):
                    return "broken", "YouTube says this video or playlist doesn't exist"
                if e.code == 401:
                    return "ok", ""  # exists, embedding disabled
                raise
        try:
            code, final = fetch(url, "HEAD")
        except urllib.error.HTTPError as e:
            if e.code in (403, 404, 405, 429, 400, 501):  # many servers answer HEAD badly; ask again with GET
                code, final = fetch(url, "GET")
            else:
                raise
        # Was the first hop a permanent redirect to somewhere else?
        opener = urllib.request.build_opener(NoRedirect)
        try:
            opener.open(urllib.request.Request(url, method="HEAD", headers={"User-Agent": UA}), timeout=20)
        except urllib.error.HTTPError as e:
            loc = e.headers.get("Location")
            if e.code in (301, 308) and loc:
                loc = urllib.parse.urljoin(url, loc)
                a, b = urllib.parse.urlparse(url), urllib.parse.urlparse(loc)
                downgrade = a.scheme == "https" and b.scheme == "http"
                # A site's root that redirects deeper on the same site is still the right link to keep.
                root_deeper = a.path in ("", "/") and a.netloc.removeprefix("www.") == b.netloc.removeprefix("www.")
                if not same_place(url, loc) and not downgrade and not root_deeper:
                    to_home = b.path in ("", "/") and not b.query and len([x for x in a.path.split("/") if x]) >= 2
                    return "moved", loc + (" (the home page: the page itself may be gone)" if to_home else "")
        except Exception:
            pass
        return "ok", ""
    except urllib.error.HTTPError as e:
        if e.code in (404, 410):
            return "broken", "HTTP %d" % e.code
        return "unverified", "HTTP %d" % e.code
    except urllib.error.URLError as e:
        reason = e.reason
        if isinstance(reason, socket.gaierror):
            return "broken", "unknown host"
        if isinstance(reason, ssl.SSLCertVerificationError):
            return "broken", "bad TLS certificate"
        return "unverified", str(reason)[:80]
    except (socket.timeout, TimeoutError):
        return "unverified", "timed out"
    except Exception as e:  # noqa: BLE001
        return "unverified", "%s: %s" % (type(e).__name__, str(e)[:80])


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="*", help="YAML files to check (default: everything in content/)")
    ap.add_argument("--report", help="write a Markdown report here when anything is broken, unverified or moved")
    ap.add_argument("--workers", type=int, default=12)
    args = ap.parse_args()

    files = [pathlib.Path(f).resolve() for f in args.files] or sorted(CONTENT.rglob("*.yaml"))
    found = collect(files)
    print("Checking %d links in %d files..." % (len(found), len(files)), flush=True)
    results = {}
    with concurrent.futures.ThreadPoolExecutor(args.workers) as pool:
        for url, res in zip(found, pool.map(check, found)):
            results[url] = res

    groups = {k: sorted(u for u, (s, _) in results.items() if s == k) for k in ("broken", "unverified", "moved")}
    ok = sum(1 for s, _ in results.values() if s == "ok")
    print("%d ok, %d broken, %d unverified, %d moved" % (ok, len(groups["broken"]), len(groups["unverified"]), len(groups["moved"])))

    lines = []
    titles = {"broken": "Broken: fix or replace these", "unverified": "Unverified: the site refused an automated check; open these by hand",
              "moved": "Moved: permanent redirect; consider updating"}
    for k in ("broken", "unverified", "moved"):
        if not groups[k]:
            continue
        lines += ["", "## %s (%d)" % (titles[k], len(groups[k])), ""]
        for u in groups[k]:
            detail = results[u][1]
            lines.append("- %s %s" % (u, ("→ " + detail) if k == "moved" else "(%s)" % detail))
            lines += ["  - in `%s`" % w for w in found[u][:3]]
    if lines:
        print("\n".join(lines))
    if args.report and lines:
        pathlib.Path(args.report).write_text("Link check of `content/`: %d links, %d ok.\n%s\n" % (len(results), ok, "\n".join(lines)),
                                             encoding="utf-8")
    sys.exit(1 if groups["broken"] else 0)


if __name__ == "__main__":
    main()
