#!/usr/bin/env python3
"""Copy node guides (Markdown) from their GitHub repos into the website.

Reads data.json -> "guides": { "<id>": {"repo": "...", "branch": "main", "title": "..."} }
For each guide: clone/fetch the repo, and if it changed, publish its .md files to
WEB_DIR/guides/<id>/ together with an index.json the guide page reads.
Run by update-site.sh every 5 minutes.
"""
import json, os, re, shutil, subprocess, sys, time

REPO_DIR = os.environ.get("REPO_DIR", "/opt/vickypulsican-site")
WEB_DIR = os.environ.get("WEB_DIR", "/var/www/gl1infra")
CACHE = os.environ.get("GUIDE_CACHE", "/opt/vickypulsican-guides")
LOG = os.environ.get("LOG", "/var/log/vickypulsican-site.log")
FORCE = "--force" in sys.argv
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
                return line[2:].strip()
    return fallback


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

    pages = sorted((n for n in os.listdir(src) if n.lower().endswith(".md")), key=order_key)
    tmp = out + ".tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    for name in pages:
        shutil.copyfile(os.path.join(src, name), os.path.join(tmp, name))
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
    os.makedirs(os.path.join(WEB_DIR, "guides"), exist_ok=True)
    listing = []
    for gid, cfg in guides.items():
        try:
            sync(gid, cfg)
            listing.append({"id": gid, "title": cfg.get("title", gid), "network": cfg.get("network", "")})
        except Exception as e:  # one broken guide must not stop the others
            log(f"{gid}: ERROR {e}")
    with open(os.path.join(WEB_DIR, "guides", "list.json"), "w") as f:
        json.dump(listing, f, indent=1)
    os.chmod(os.path.join(WEB_DIR, "guides", "list.json"), 0o644)


if __name__ == "__main__":
    main()
