import math
import re
from urllib.parse import parse_qs, unquote, urlsplit

from logotest.net import Cache, Problem, fetch

kept = Cache(300, 200)
projects = ("wikimedia", "wikipedia", "wiktionary", "wikibooks", "wikinews", "wikiquote", "wikisource",
            "wikiversity", "wikivoyage", "wikidata", "mediawiki", "wikifunctions")


def tidy(text):
    text = text.strip()
    if "//" in text:
        address = urlsplit(text)
        if address.hostname not in ("commons.wikimedia.org", "commons.m.wikimedia.org"):
            raise Problem("Only files from Commons work here.")
        text = parse_qs(address.query).get("title", [""])[0] or unquote(address.path).removeprefix("/wiki/")
    name = re.sub(r"^\s*(file|image)\s*:", "", text.replace("_", " "), flags=re.I).strip()
    if not name or len(name) > 240 or re.search(r"[\[\]{}|#<>\n]", name):
        raise Problem(f"{text[:100] or 'This'} is not a file name.")
    return "File:" + name


def look_up(title):
    pages = fetch("https://commons.wikimedia.org/w/api.php", action="query", format="json", formatversion=2, prop="imageinfo",
                  titles=title, redirects=1, iiprop="url|size|mime", iiurlwidth=270).json()["query"]["pages"]
    info = (pages[0].get("imageinfo") or [None])[0]
    if not info:
        raise Problem(f"{title} does not exist on Commons.")
    if not info["width"] or not info["height"]:
        raise Problem(f"{title} has no size.")
    return {"title": pages[0]["title"], "url": info["url"], "thumb": info.get("thumburl") or info["url"],
            "width": info["width"], "height": info["height"], "svg": info["mime"] == "image/svg+xml"}


# files from the computer, like mine:280x60:name.svg
def mine(text, part):
    found = re.fullmatch(r"mine:([1-9]\d{0,4})x([1-9]\d{0,4}):(.{1,255})", text)
    if not found:
        raise Problem("This file could not be read.")
    address = f"https://mine.invalid/{part}"
    return {"title": found[3], "url": address, "thumb": address, "width": int(found[1]), "height": int(found[2]),
            "svg": found[3].lower().endswith(".svg")}


def get(text):
    title = tidy(text)
    return kept.get(title, lambda: look_up(title))


# same sizes as logos/manage.py in mediawiki-config
def shrink(file):
    width, height = file["width"], file["height"]
    scale = min(1, 140 / width, 40 / height)
    return math.ceil(width * scale), math.ceil(height * scale)


def only_svg(file):
    if not file["svg"]:
        raise Problem(f"{file['title']} is not an SVG file. Logos have to be SVG files.")
    return file


def problems(files):
    found = []
    logo = files.get("logo")
    if logo:
        height = round(logo["height"] * 135 / logo["width"])
        if height > 155:
            found.append(f"{logo['title']} is {height} px tall when it is 135 px wide. The limit is 155 px.")
    return found


def image(text):
    address = urlsplit(text.strip())
    host = address.hostname or ""
    if address.scheme == "https" and host.endswith(tuple(f".{name}.org" for name in projects)) and "File:" not in unquote(text):
        return {"title": unquote(address.path).rsplit("/", 1)[-1], "small": text.strip(), "large": text.strip()}
    file = get(text)
    return {"title": file["title"], "small": file["thumb"], "large": file["url"]}
