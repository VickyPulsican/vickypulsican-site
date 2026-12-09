#!/usr/bin/env python3
"""Copy node guides (Markdown) from their GitHub repos into the website.

Reads data.json -> "guides": { "<id>": {"repo": "...", "branch": "main", "title": "..."} }
For each guide: clone/fetch the repo, and if it changed, publish its .md files to
WEB_DIR/guides/<id>/ together with an index.json the guide page reads.
Run by update-site.sh every 5 minutes.
"""
import json, os, re, shutil, subprocess, sys, time, urllib.request

REPO_DIR = os.environ.get("REPO_DIR", "/opt/vickypulsican-site")
WEB_DIR = os.environ.get("WEB_DIR", "/var/www/gl1infra")
CACHE = os.environ.get("GUIDE_CACHE", "/opt/vickypulsican-guides")
LOG = os.environ.get("LOG", "/var/log/vickypulsican-site.log")
FORCE = "--force" in sys.argv
OWNER = os.environ.get("GUIDE_OWNER", "VickyPulsican")
TOPIC = os.environ.get("GUIDE_TOPIC", "vickypulsican-guide")
SKIP = {"vickypulsican-guide", "vickypulsican-site"}       # infra repos, not guides
DISCOVER_EVERY = 15 * 60                                   # GitHub API at most every 15 min
SAFE_ID = re.compile(r"^[a-z0-9-]{1,40}$")
SAFE_REPO = re.compile(r"^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$")


def log(msg):
    with open(LOG, "a") as f:
        f.write(time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()) + " guides: " + msg + "\n")


def git(*args, cwd=None):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def title_of(path, fallback):
    with open(path, encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("# "):
                return re.split(r"\s+[—–|]\s+", line[2:].strip())[0]
            m = re.search(r"<h1[^>]*>(.*?)</h1>", line, re.I)   # README with an HTML title
            if m and re.sub(r"<[^>]+>", "", m.group(1)).strip():
                return re.split(r"\s+[—–|]\s+", re.sub(r"<[^>]+>", "", m.group(1)).strip())[0]
    return fallback


def discover():
    """Public repos of OWNER with topic TOPIC -> {name: default_branch}. Cached; on error the cache is used."""
    cache = os.path.join(CACHE, ".discovered.json")
    try:
        if time.time() - os.path.getmtime(cache) < DISCOVER_EVERY and not FORCE:
            return json.load(open(cache))
    except OSError:
        pass
    try:
        found, page = {}, 1
        while page < 20:
            req = urllib.request.Request(
                f"https://api.github.com/users/{OWNER}/repos?per_page=100&page={page}&type=owner",
                headers={"Accept": "application/vnd.github+json", "User-Agent": "guide-sync"})
            data = json.load(urllib.request.urlopen(req, timeout=20))
            if not data:
                break
            for r in data:
                if TOPIC in r.get("topics", []) and r["name"] not in SKIP and not r.get("private") and not r.get("archived"):
                    found[r["name"]] = {"branch": r.get("default_branch") or "main", "topics": r.get("topics", [])}
            page += 1
        os.makedirs(CACHE, exist_ok=True)
        with open(cache, "w") as f:
            json.dump(found, f)
        return found
    except Exception as e:
        log(f"discover: GitHub API error {e}, using last list")
        try:
            return json.load(open(cache))
        except OSError:
            return {}


def order_key(name):
    return (0, "") if name.lower() == "readme.md" else (1, name.lower())


def sync(gid, cfg):
    repo = cfg.get("repo", "").rstrip("/")
    branch = cfg.get("branch", "main")
    if not SAFE_ID.match(gid) or not SAFE_REPO.match(repo + "/") or not re.match(r"^[A-Za-z0-9._/-]+$", branch):
        log(f"{gid}: skipped (bad id/repo/branch)")
        return
    src = os.path.join(CACHE, gid)
    if os.path.isdir(os.path.join(src, ".git")):
        before = git("rev-parse", "HEAD", cwd=src)
        git("fetch", "-q", "--depth", "1", "origin", branch, cwd=src)
        git("reset", "-q", "--hard", "FETCH_HEAD", cwd=src)
    else:
        before = ""
        os.makedirs(CACHE, exist_ok=True)
        git("clone", "-q", "--depth", "1", "-b", branch, repo + ".git", src)
    after = git("rev-parse", "HEAD", cwd=src)
    out = os.path.join(WEB_DIR, "guides", gid)
    if before == after and os.path.isfile(os.path.join(out, "index.json")) and not FORCE:
        return

    pages = sorted((n for n in os.listdir(src) if n.lower().endswith(".md") and n.lower() != "summary.md"), key=order_key)
    tmp = out + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    for name in pages:
        shutil.copyfile(os.path.join(src, name), os.path.join(tmp, name))
    if "README.md" in pages and not cfg.get("title"):
        cfg["title"] = title_of(os.path.join(src, "README.md"), gid)
    index = {
        "id": gid,
        "title": cfg.get("title", gid),
        "network": cfg.get("network", ""),
        "repo": repo,
        "branch": branch,
        "commit": after,
        "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "pages": [{"file": n, "title": title_of(os.path.join(src, n), n[:-3])} for n in pages],
    }
    with open(os.path.join(tmp, "index.json"), "w") as f:
        json.dump(index, f, indent=1)
    for root, dirs, files in os.walk(tmp):
        for fn in files:
            os.chmod(os.path.join(root, fn), 0o644)
    os.chmod(tmp, 0o755)
    shutil.rmtree(out, ignore_errors=True)
    os.rename(tmp, out)
    log(f"{gid}: published {after[:7]} ({len(pages)} pages)")


def main():
    with open(os.path.join(REPO_DIR, "data.json")) as f:
        guides = json.load(f).get("guides", {})
    # every repo with the topic is a guide too; data.json entries win (custom id/title/network)
    known = {c.get("repo", "").rstrip("/").lower() for c in guides.values()}
    with open(os.path.join(REPO_DIR, "data.json")) as f:
        networks = json.load(f).get("networks", [])
    norm = lambda x: re.sub(r"[^a-z0-9]", "", str(x).lower())
    def net_from_topics(topics):
        """a repo topic such as `genesisl1` or `luxa` names the network of the guide"""
        t = {norm(x) for x in topics}
        for n in networks:
            keys = {norm(n["name"]), norm(re.sub(r"(?i)\s+network$", "", n["name"]))}
            if keys & t:
                return n["name"]
        return ""
    for name, info in sorted(discover().items()):
        if isinstance(info, str):          # cache written by an older version
            info = {"branch": info, "topics": []}
        url = f"https://github.com/{OWNER}/{name}"
        gid = name.lower()
        if url.lower() not in known and gid not in guides:
            guides[gid] = {"repo": url, "branch": info["branch"], "network": net_from_topics(info.get("topics", []))}
    os.makedirs(os.path.join(WEB_DIR, "guides"), exist_ok=True)
    listing = []
    for gid, cfg in guides.items():
        try:
            sync(gid, cfg)
            idx_path = os.path.join(WEB_DIR, "guides", gid, "index.json")
            if cfg.get("network") and os.path.exists(idx_path):   # keep the network in an unchanged index up to date
                idx = json.load(open(idx_path))
                if idx.get("network") != cfg["network"]:
                    idx["network"] = cfg["network"]
                    json.dump(idx, open(idx_path, "w"), indent=1)
            if not cfg.get("title"):   # unchanged repo: take the title from its published index
                try:
                    cfg["title"] = json.load(open(os.path.join(WEB_DIR, "guides", gid, "index.json")))["title"]
                except Exception:
                    pass
            listing.append({"id": gid, "title": cfg.get("title", gid), "network": cfg.get("network", "")})
        except Exception as e:  # one broken guide must not stop the others
            log(f"{gid}: ERROR {e}")
    with open(os.path.join(WEB_DIR, "guides", "list.json"), "w") as f:
        json.dump(listing, f, indent=1)
    os.chmod(os.path.join(WEB_DIR, "guides", "list.json"), 0o644)


if __name__ == "__main__":
    main()
