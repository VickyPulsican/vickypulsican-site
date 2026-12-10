#!/usr/bin/env python3
"""Publish the guides from the single guides repo (vickypulsican-guide) on the website.

Source layout (same repo GitBook uses):
  guides/mainnet/<network>/<guide>/README.md + 01-....md ...
  guides/testnet/<network>/<guide>/...
  guides/<section>/<guide>/...          (other sections, e.g. wiki; no network)

Each guide folder becomes WEB_DIR/guides/<network>-<guide>/ with its pages, images and an index.json
that guide.html reads; guides/list.json lists them all. Runs from update-site.sh every 5 minutes and
only copies when the guides repo has a new commit (or with --force).
"""
import json, os, re, shutil, subprocess, sys, time

REPO_DIR = os.environ.get("REPO_DIR", "/opt/vickypulsican-site")
WEB_DIR = os.environ.get("WEB_DIR", "/var/www/gl1infra")
CACHE = os.environ.get("GUIDE_CACHE", "/opt/vickypulsican-guides")
LOG = os.environ.get("LOG", "/var/log/vickypulsican-site.log")
FORCE = "--force" in sys.argv
DEFAULT_SOURCE = {"repo": "https://github.com/VickyPulsican/vickypulsican-guide", "branch": "main", "dir": "guides"}
TYPES = ("mainnet", "testnet", "archive")
IMG = re.compile(r"\.(png|jpe?g|gif|svg|webp)$", re.I)
SAFE_REPO = re.compile(r"^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/?$")
SAFE_PART = re.compile(r"^[a-z0-9][a-z0-9-]{0,40}$")


def log(msg):
    with open(LOG, "a") as f:
        f.write(time.strftime("%Y-%m-%dT%H:%M:%SZ ", time.gmtime()) + "guides: " + msg + "\n")


def git(*args, cwd=None):
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


def title_of(path, fallback):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            for line in f:
                if line.startswith("# "):
                    return re.split(r"\s+[—–|]\s+", line[2:].strip())[0]
                m = re.search(r"<h1[^>]*>(.*?)</h1>", line, re.I)
                if m and re.sub(r"<[^>]+>", "", m.group(1)).strip():
                    return re.split(r"\s+[—–|]\s+", re.sub(r"<[^>]+>", "", m.group(1)).strip())[0]
    except OSError:
        pass
    return fallback


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", re.sub(r"(?i)\s+network$", "", name).lower()).strip("-")


def order_key(name):
    return (0, "") if name.lower() == "readme.md" else (1, name.lower())


def find_guides(root):
    """(id, folder, network-slug) for every guide folder"""
    out = []
    for top in sorted(os.listdir(root)):
        tdir = os.path.join(root, top)
        if not os.path.isdir(tdir) or top.startswith(".") or top == "images":
            continue
        if top in TYPES:
            for net in sorted(os.listdir(tdir)):
                ndir = os.path.join(tdir, net)
                if not os.path.isdir(ndir):
                    continue
                for g in sorted(os.listdir(ndir)):
                    if os.path.isfile(os.path.join(ndir, g, "README.md")) and SAFE_PART.match(net) and SAFE_PART.match(g):
                        out.append((f"{net}-{g}", os.path.join(ndir, g), net))
        else:
            for g in sorted(os.listdir(tdir)):
                if os.path.isfile(os.path.join(tdir, g, "README.md")) and SAFE_PART.match(top) and SAFE_PART.match(g):
                    out.append((f"{top}-{g}", os.path.join(tdir, g), ""))
    return out


def publish(gid, src, net_name, source, repo_root, commit):
    dest = os.path.join(WEB_DIR, "guides", gid)
    tmp = dest + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    pages = sorted((n for n in os.listdir(src) if n.lower().endswith(".md") and n.lower() != "summary.md"), key=order_key)
    for n in pages:
        shutil.copy2(os.path.join(src, n), os.path.join(tmp, n))
    for root, dirs, files in os.walk(src):
        for f in files:
            if IMG.search(f):
                r = os.path.relpath(os.path.join(root, f), src)
                os.makedirs(os.path.dirname(os.path.join(tmp, r)), exist_ok=True)
                shutil.copy2(os.path.join(root, f), os.path.join(tmp, r))
    index = {
        "id": gid,
        "title": title_of(os.path.join(src, "README.md"), gid),
        "network": net_name,
        "repo": source["repo"].rstrip("/"),
        "branch": source["branch"],
        "path": os.path.relpath(src, repo_root).replace(os.sep, "/"),
        "commit": commit[:7],
        "updated": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "pages": [{"file": n, "title": "Overview" if n.lower() == "readme.md" else title_of(os.path.join(src, n), n[:-3])} for n in pages],
    }
    with open(os.path.join(tmp, "index.json"), "w") as f:
        json.dump(index, f, indent=1)
    for root, dirs, files in os.walk(tmp):
        for f in files:
            os.chmod(os.path.join(root, f), 0o644)
    shutil.rmtree(dest, ignore_errors=True)
    os.rename(tmp, dest)
    return index


def main():
    with open(os.path.join(REPO_DIR, "data.json")) as f:
        data = json.load(f)
    source = {**DEFAULT_SOURCE, **(data.get("guides_source") or {})}
    if not SAFE_REPO.match(source["repo"]) or not re.match(r"^[A-Za-z0-9_./-]+$", source["branch"] + source["dir"]):
        log("bad guides_source in data.json")
        return
    nets = {slug(n["name"]): n["name"] for n in data.get("networks", [])}

    cache = os.path.join(CACHE, "source")
    if os.path.isdir(os.path.join(cache, ".git")):
        git("fetch", "-q", "--depth", "1", "origin", source["branch"], cwd=cache)
        git("reset", "-q", "--hard", "FETCH_HEAD", cwd=cache)
    else:
        shutil.rmtree(cache, ignore_errors=True)
        os.makedirs(CACHE, exist_ok=True)
        git("clone", "-q", "--depth", "1", "--branch", source["branch"], source["repo"], cache)
    commit = git("rev-parse", "HEAD", cwd=cache)
    stamp = os.path.join(CACHE, ".published")
    if not FORCE and os.path.exists(stamp) and open(stamp).read().strip() == commit:
        return

    root = os.path.join(cache, source["dir"])
    os.makedirs(os.path.join(WEB_DIR, "guides"), exist_ok=True)
    listing, ids = [], set()
    for gid, folder, net in find_guides(root):
        try:
            idx = publish(gid, folder, nets.get(net, ""), source, cache, commit)
            listing.append({"id": gid, "title": idx["title"], "network": idx["network"]})
            ids.add(gid)
        except Exception as e:                       # one broken guide never blocks the others
            log(f"{gid}: FAILED {e}")
    # remove guides that no longer exist in the repo
    gdir = os.path.join(WEB_DIR, "guides")
    for name in os.listdir(gdir):
        p = os.path.join(gdir, name)
        if os.path.isdir(p) and name not in ids and os.path.exists(os.path.join(p, "index.json")):
            shutil.rmtree(p, ignore_errors=True)
    with open(os.path.join(gdir, "list.json"), "w") as f:
        json.dump(listing, f, indent=1)
    os.chmod(os.path.join(gdir, "list.json"), 0o644)
    open(stamp, "w").write(commit)
    log(f"published {commit[:7]} ({len(listing)} guides)")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        log(f"ERROR {e}")
