from bs4 import BeautifulSoup

from logotest.files import shrink
from logotest.net import Cache, fetch

parts = ("logo", "icon", "wordmark", "tagline")
skins = {
    "vector-2022": {"title": "Vector 2022", "uses": ("icon", "wordmark", "tagline"), "dark": True},
    "vector": {"title": "Vector legacy", "uses": ("logo",)},
    "monobook": {"title": "MonoBook", "uses": ("logo",)},
    "timeless": {"title": "Timeless", "uses": ("icon", "wordmark")},
    "minerva": {"title": "Minerva (mobile)", "uses": ("wordmark",), "dark": True, "mobile": True},
}
tops, pages = Cache(3600, 300), Cache(3600, 30)
scripts = "script, base, meta[http-equiv]"
# small previews only show the top, the rest makes them slow
rest = ("#mw-content-text, #siteNotice, #centralNotice, #catlinks, .interlanguage-link, "
         "footer, #footer, .mw-footer, .post-content")


def shown(files):
    return [{"key": key, "title": skin["title"], "dark": skin.get("dark", False), "mobile": skin.get("mobile", False)}
            for key, skin in skins.items() if not files or any(part in files for part in skin["uses"])]


def trim(text, full=False):
    soup = BeautifulSoup(text, "lxml")
    for old in soup.select(scripts if full else f"{scripts}, {rest}"):
        old.decompose()
    for old in soup.select("noscript"):
        if old.select_one('img[src*="CentralAutoLogin"]'):
            old.decompose()
    return str(soup)


def main_page(domain, skin, full=False):
    mobile = {"useformat": "mobile"} if skins[skin].get("mobile") else {}
    return (pages if full else tops).get((domain, skin), lambda: trim(fetch(f"https://{domain}/w/index.php", useskin=skin, **mobile).text, full))


def picture(soup, file, name=""):
    width, height = shrink(file)
    image = soup.new_tag("img", src=file["url"], alt="", width=width, height=height, style=f"width: {width / 16}em; height: {height / 16}em;")
    if name:
        image["class"] = f"mw-logo-{name}"
    return image


def fill(soup, selector, image):
    place = soup.select_one(selector)
    if place:
        place.clear()
        place.append(image)


def put_in(soup, skin, files):
    logo, icon, wordmark, tagline = (files.get(part) for part in parts)
    if skin == "vector-2022":
        link = soup.select_one("a.mw-logo")
        if not link:
            return
        if icon:
            for old in link.select(".mw-logo-icon"):
                old.decompose()
            link.insert(0, soup.new_tag("img", src=icon["url"], alt="", width=50, height=50, attrs={"class": "mw-logo-icon"}))
        # some wikis only have their name as text
        text = link.select_one(".mw-logo-container") or link
        for name, file in (("wordmark", wordmark), ("tagline", tagline)):
            if file:
                old = text.select_one(f".mw-logo-{name}")
                new = picture(soup, file, name)
                old.replace_with(new) if old else text.append(new)
    elif skin in ("vector", "monobook") and logo:
        style = soup.new_tag("style")
        style.string = f'.mw-wiki-logo {{ background-image: url("{logo["thumb"]}") !important; background-size: 135px auto !important; }}'
        soup.head.append(style)
    elif skin == "timeless":
        if icon:
            fill(soup, "a.timeless-logo", soup.new_tag("img", src=icon["url"], alt=""))
        if wordmark:
            width, height = shrink(wordmark)
            fill(soup, "a#p-banner", soup.new_tag("img", src=wordmark["url"], alt="", width=width, height=height))
    elif skin == "minerva" and wordmark:
        fill(soup, ".branding-box a > span" if soup.select_one(".branding-box a > span") else ".branding-box a", picture(soup, wordmark))


def preview(domain, skin, files, dark=False, full=False):
    soup = BeautifulSoup(main_page(domain, skin, full), "lxml")
    # so links do nothing in the frame
    soup.head.insert(0, soup.new_tag("base", href=f"https://{domain}/", target="_blank"))
    if dark and skins[skin].get("dark"):
        kinds = [kind for kind in soup.html.get("class", []) if not kind.startswith("skin-theme-clientpref")]
        soup.html["class"] = [*kinds, "skin-theme-clientpref-night"]
    put_in(soup, skin, files)
    return str(soup)
