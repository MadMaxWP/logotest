import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent.parent))

from bs4 import BeautifulSoup

import app
from logotest import files, skins, wikis
from logotest.net import Cache, Problem

matrix = {"sitematrix": {
    "count": 4,
    "0": {"code": "hi", "name": "हिन्दी", "localname": "Hindi", "dir": "ltr", "site": [
        {"url": "https://hi.wikipedia.org", "dbname": "hiwiki", "sitename": "विकिपीडिया"},
        {"url": "https://hi.wikinews.org", "dbname": "hiwikinews", "sitename": "x", "closed": True}]},
    "1": {"code": "ar", "name": "العربية", "localname": "Arabic", "dir": "rtl", "site": [
        {"url": "https://ar.wikipedia.org", "dbname": "arwiki", "sitename": "ويكيبيديا"}]},
    "specials": [
        {"url": "https://meta.wikimedia.org", "dbname": "metawiki", "sitename": "Meta"},
        {"url": "https://office.wikimedia.org", "dbname": "officewiki", "sitename": "Office", "private": True}],
}}
pages = {
    "vector-2022": '<a class="mw-logo" href="/"><img class="mw-logo-icon" src="/old.svg"><span class="mw-logo-container skin-invert"><img class="mw-logo-wordmark" src="/old.svg"></span></a>',
    "vector": '<div id="p-logo"><a class="mw-wiki-logo"></a></div>',
    "monobook": '<div id="p-logo"><a class="mw-wiki-logo"></a></div>',
    "timeless": '<a id="p-banner">Name</a><a class="mw-wiki-logo timeless-logo"></a>',
    "minerva": '<div class="branding-box"><a href="/"><span>Name</span></a></div>',
}


def file(name, width=200, height=100, svg=True):
    return {"title": f"File:{name}", "url": f"https://upload.wikimedia.org/{name}", "thumb": f"https://upload.wikimedia.org/thumb/{name}.png",
            "width": width, "height": height, "svg": svg}


def fake_page(domain, skin, full=False):
    return f'<!doctype html><html class="a skin-theme-clientpref-day"><head><script>1</script></head><body>{pages[skin]}</body></html>'


class Wikis(unittest.TestCase):
    def setUp(self):
        patch = mock.patch.object(wikis, "every", lambda: wikis.read_matrix(matrix))
        patch.start()
        self.addCleanup(patch.stop)

    def test_all_ways_to_write_a_wiki(self):
        for text in ("hi.wikipedia.org", "hiwiki", " HI.wikipedia.org ", "https://hi.wikipedia.org/wiki/X", "hi.m.wikipedia.org", "hi.wikipedia.org/wiki/X"):
            self.assertEqual(wikis.find(text)["id"], "hiwiki", text)

    def test_others_are_refused(self):
        for text in ("", "example.com", "https://localhost:8000/", "hi.wikinews.org", "office.wikimedia.org", "hi.wikipedia.org.example.com", "https://hi.wikipedia.org@example.com/"):
            with self.assertRaises(Problem, msg=text):
                wikis.find(text)


class Files(unittest.TestCase):
    def test_names(self):
        for text in ("File:A b.svg", "A_b.svg", "file:A b.svg", "Image:A b.svg", "https://commons.wikimedia.org/wiki/File:A_b.svg", "https://commons.wikimedia.org/w/index.php?title=File:A_b.svg&action=edit"):
            self.assertEqual(files.tidy(text), "File:A b.svg", text)
        for text in ("", "File:", "A|B.svg", "<b>.svg"):
            with self.assertRaises(Problem, msg=text):
                files.tidy(text)

    def test_sizes(self):
        self.assertEqual(files.shrink(file("a", 120, 28)), (120, 28))
        self.assertEqual(files.shrink(file("a", 280, 44)), (140, 22))
        self.assertEqual(files.shrink(file("a", 100, 100)), (40, 40))

    def test_problems(self):
        self.assertEqual(files.problems({"logo": file("a", 135, 155)}), [])
        self.assertEqual(len(files.problems({"logo": file("a", 135, 170)})), 1)
        with self.assertRaises(Problem):
            files.only_svg(file("a", svg=False))

    def test_files_from_the_computer(self):
        found = files.mine("mine:280x60:My: file.svg", "icon")
        self.assertEqual((found["width"], found["title"], found["url"]), (280, "My: file.svg", "https://mine.invalid/icon"))
        for text in ("mine:", "mine:0x5:a.svg", "mine:5x5:", 'mine:5x5"x:a.svg'):
            with self.assertRaises(Problem, msg=text):
                files.mine(text, "icon")

    def test_compare_addresses(self):
        address = "https://en.wikipedia.org/static/images/project-logos/enwiki.png"
        self.assertEqual(files.image(address)["small"], address)
        with mock.patch.object(files, "look_up", side_effect=Problem("no")), self.assertRaises(Problem):
            files.image("https://example.com/a.png")


class Skins(unittest.TestCase):
    def show(self, skin, dark=False, **parts):
        with mock.patch.object(skins, "main_page", lambda *page: skins.trim(fake_page(*page))):
            return BeautifulSoup(skins.preview("hi.wikipedia.org", skin, parts, dark), "lxml")

    def test_only_skins_that_change(self):
        self.assertEqual([skin["key"] for skin in skins.shown({"logo": 1})], ["vector", "monobook"])
        self.assertEqual([skin["key"] for skin in skins.shown({"tagline": 1})], ["vector-2022"])
        self.assertEqual(len(skins.shown({})), 5)

    def test_vector_2022(self):
        page = self.show("vector-2022", icon=file("i"), wordmark=file("w"), tagline=file("t"))
        self.assertEqual([image["src"].rsplit("/", 1)[-1] for image in page.select("a.mw-logo img")], ["i", "w", "t"])
        self.assertEqual(page.select_one("base")["href"], "https://hi.wikipedia.org/")
        self.assertFalse(page.select("script"))

    def test_other_skins(self):
        for skin in ("vector", "monobook"):
            self.assertIn("thumb/l.png", self.show(skin, logo=file("l")).style.string)
        self.assertEqual(len(self.show("timeless", icon=file("i"), wordmark=file("w")).select("a.timeless-logo img, #p-banner img")), 2)
        self.assertEqual(self.show("minerva", wordmark=file("w")).select_one(".branding-box a").get_text(), "")

    def test_trim(self):
        page = skins.trim('<html><body><a class="mw-logo"></a><div id="mw-content-text">long</div><footer>x</footer></body></html>')
        self.assertIn("mw-logo", page)
        self.assertNotIn("long", page)

    def test_full_page(self):
        page = skins.trim('<html><body><script>1</script><div id="mw-content-text">long</div></body></html>', full=True)
        self.assertIn("long", page)
        self.assertNotIn("script", page)

    def test_dark(self):
        self.assertIn("skin-theme-clientpref-night", self.show("minerva", dark=True).html["class"])
        self.assertNotIn("skin-theme-clientpref-night", self.show("vector", dark=True).html["class"])


class Pages(unittest.TestCase):
    def setUp(self):
        for patch in (mock.patch.object(wikis, "every", lambda: wikis.read_matrix(matrix)), mock.patch.object(skins, "main_page", fake_page), mock.patch.object(files, "get", lambda text: file("x"))):
            patch.start()
            self.addCleanup(patch.stop)
        self.web = app.app.test_client()

    def test_old_links(self):
        self.assertEqual(self.web.get("/test?wiki=hi.wikipedia.org&logo=File:X.svg&useskin=vector").location, "/?wiki=hi.wikipedia.org&logo=File:X.svg&useskin=vector")
        self.assertEqual(self.web.get("/diff?logo1=a&logo2=b").location, "/compare?logo1=a&logo2=b")
        self.assertEqual(self.web.get("/?wiki=hi.wikipedia.org&logo=File:X.svg").status_code, 200)

    def test_preview_is_locked_down(self):
        answer = self.web.get("/preview?skin=vector&wiki=hiwiki&logo=x")
        self.assertEqual(answer.status_code, 200)
        self.assertTrue(answer.headers["Content-Security-Policy"].startswith("sandbox; default-src 'none'"))
        self.assertEqual(self.web.get("/preview?skin=cologne&wiki=hiwiki").status_code, 404)
        self.assertEqual(self.web.get("/preview?skin=vector&wiki=example.com").status_code, 400)

    def test_api(self):
        self.assertEqual(self.web.get("/api/test?wiki=hiwiki&logo=x").json["skins"][0]["key"], "vector")
        self.assertEqual(self.web.get("/api/test?wiki=hiwiki&logo=x&icon=mine:9x9:a.svg").json["files"], {"logo": "File:x", "icon": "a.svg"})
        self.assertIn("error", self.web.get("/api/test?wiki=nope").json)
        for path in ("/api/test", "/preview"):
            self.assertEqual(self.web.get(path + "?wiki=hiwiki&skin=vector&logo=mine:9x9:a.png").status_code, 400)


class Safety(unittest.TestCase):
    def test_wrong_names_do_not_pile_up(self):
        cache = Cache(60, 5)
        for name in range(50):
            with self.assertRaises(Problem):
                cache.get(name, mock.Mock(side_effect=Problem("no")))
        self.assertEqual(len(cache.locks), 0)

    def test_page_only_runs_its_own_scripts(self):
        answer = app.app.test_client().get("/")
        rules = answer.headers["Content-Security-Policy"]
        nonce = rules.split("'nonce-")[1].split("'")[0]
        self.assertNotIn("unsafe-inline", rules.split("style-src")[0])
        self.assertEqual(answer.get_data(as_text=True).count(f'nonce="{nonce}"'), 2)

    def test_other_addresses(self):
        for text in ("https://example.com/File:A.svg", "//example.com/A.svg", "A" * 300 + ".svg"):
            with self.assertRaises(Problem, msg=text):
                files.tidy(text)


class Kept(unittest.TestCase):
    def test_old_answer_when_the_wiki_is_away(self):
        cache = Cache(0, 5)
        cache.get("a", lambda: 1)
        self.assertEqual(cache.get("a", mock.Mock(side_effect=Problem("away"))), 1)
        with self.assertRaises(Problem):
            cache.get("b", mock.Mock(side_effect=Problem("away")))


if __name__ == "__main__":
    unittest.main()
