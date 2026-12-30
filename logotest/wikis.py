from urllib.parse import urlsplit

from logotest.net import Cache, Problem, fetch

kept = Cache(86400, 1)


def read_matrix(data):
    found = {}
    for key, value in data["sitematrix"].items():
        if key == "count":
            continue
        special = key == "specials"
        for site in value if special else value["site"]:
            if site.get("private") or site.get("closed"):
                continue
            domain = urlsplit(site["url"]).netloc
            name = site["sitename"] if special else f"{value.get('localname') or value['name']} {site['sitename']}"
            found[domain] = {"domain": domain, "name": name, "id": site["dbname"],
                             "rtl": not special and value.get("dir") == "rtl"}
    return found


def every():
    return kept.get("all", lambda: read_matrix(
        fetch("https://meta.wikimedia.org/w/api.php", action="sitematrix", format="json", formatversion=2).json()))


def find(text):
    text = text.strip().lower()
    domain = (urlsplit(text).netloc if "//" in text else text.split("/")[0]).replace(".m.", ".")
    wikis = every()
    found = wikis.get(domain) or next((wiki for wiki in wikis.values() if wiki["id"] == text), None)
    if not found:
        raise Problem(f"There is no open Wikimedia project called {text}." if text else "Choose a project first.")
    return found
