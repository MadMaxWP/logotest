import gzip
import hashlib
import os
import re
import secrets
from pathlib import Path

from flask import Flask, abort, jsonify, redirect, render_template, request, send_from_directory
from werkzeug.exceptions import HTTPException
from werkzeug.middleware.proxy_fix import ProxyFix

from logotest import files, skins, wikis
from logotest.net import Problem

folder = Path(__file__).parent
cdn = os.environ.get("LOGOTEST_CDN", "https://tools-static.wmflabs.org/cdnjs/ajax/libs")
assets = {
    "vue": f"{cdn}/vue/3.5.44/vue.esm-browser.prod.min.js",
    "codex": f"{cdn}/codex/2.7.0/codex.min.js",
    "codex_css": f"{cdn}/codex/2.7.0/codex.style.css",
    "icons": f"{cdn}/codex-icons/2.7.0/codex-icons.min.js",
    "tokens": f"{cdn}/codex-design-tokens/2.7.0/theme-wikimedia-ui.css",
    "dark": f"{cdn}/codex-design-tokens/2.7.0/theme-wikimedia-ui-mode-dark.css",
}
wikimedia = " ".join(f"https://{name}.org https://*.{name}.org" for name in files.projects)
# no scripts in previews
preview_rules = "; ".join((
    "sandbox", "default-src 'none'", f"style-src {wikimedia} 'unsafe-inline'", f"img-src {wikimedia} data:", f"font-src {wikimedia} data:",
    "form-action 'none'", "frame-ancestors 'self'",
))
cdn_host = "/".join(cdn.split("/")[:3])
# vue needs unsafe-eval for templates. wikimedia styles and base are for previews with files from the computer
page_rules = "; ".join((
    "default-src 'none'", f"script-src 'self' {cdn_host} 'unsafe-eval' 'nonce-{{nonce}}'", f"style-src 'self' {cdn_host} {wikimedia} 'unsafe-inline'",
    f"img-src 'self' {wikimedia} data:", f"font-src {wikimedia} data:", "connect-src 'self' https://commons.wikimedia.org", "frame-src 'self'",
    f"base-uri {wikimedia}", "form-action 'self'", "frame-ancestors 'none'",
))

app = Flask(__name__, static_folder=None)
app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)


def make_version():
    # file times are all 1980 on the build service
    found = hashlib.sha1()
    for path in sorted((folder / "static").rglob("*")):
        if path.is_file():
            found.update(path.read_bytes())
    return found.hexdigest()[:10]


version = make_version()


def find_commit():
    try:
        head = (folder / ".git/HEAD").read_text().strip()
        if head.startswith("ref: "):
            head = (folder / ".git" / head[5:]).read_text().strip()
    except OSError:
        return ""
    return head if re.fullmatch("[0-9a-f]{40}", head) else ""


commit = find_commit()


@app.get(f"/static/{version}/<path:name>")
def static_file(name):
    return send_from_directory(folder / "static", name, max_age=31536000, etag=version, last_modified=0)


@app.get("/")
@app.get("/compare")
@app.get("/about")
def page():
    nonce = secrets.token_urlsafe(16)
    return render_template("index.html", assets=assets, static=f"/static/{version}", commit=commit, nonce=nonce), 200, {
        "Cache-Control": "no-cache", "Content-Security-Policy": page_rules.format(nonce=nonce)}


# old logo-test links
@app.get("/test")
def old_test():
    return redirect("/?" + request.query_string.decode())


@app.get("/diff")
def old_diff():
    return redirect("/compare?" + request.query_string.decode())


def asked():
    wiki = wikis.find(request.args.get("wiki", ""))
    values = {part: request.args.get(part, "").strip() for part in skins.parts}
    return wiki, {part: files.only_svg(files.mine(value, part) if value.startswith("mine:") else files.get(value)) for part, value in values.items() if value}


@app.get("/api/wikis")
def api_wikis():
    response = jsonify(list(wikis.every().values()))
    response.headers["Cache-Control"] = "public, max-age=3600"
    return response


@app.get("/api/test")
def api_test():
    wiki, found = asked()
    return jsonify(wiki=wiki, files={part: file["title"] for part, file in found.items()}, skins=skins.shown(found), problems=files.problems(found))


@app.get("/api/compare")
def api_compare():
    return jsonify([files.image(request.args.get(name, "")) for name in ("logo1", "logo2")])


@app.get("/preview")
def preview():
    skin = request.args.get("skin")
    if skin not in skins.skins:
        abort(404)
    wiki, found = asked()
    response = app.make_response(skins.preview(wiki["domain"], skin, found, "dark" in request.args, "full" in request.args))
    response.headers.update({"Content-Security-Policy": preview_rules, "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex"})
    response.vary.add("Accept-Encoding")
    if "gzip" in request.accept_encodings:
        response.data = gzip.compress(response.data, 6)
        response.headers["Content-Encoding"] = "gzip"
    return response


@app.get("/robots.txt")
def robots():
    return "User-agent: *\nDisallow: /preview\nDisallow: /api/\n", 200, {"Content-Type": "text/plain"}


@app.get("/healthz")
def healthz():
    return "ok", 200, {"Content-Type": "text/plain", "Cache-Control": "no-store"}


@app.after_request
def safe(response):
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.errorhandler(Exception)
def on_error(error):
    if isinstance(error, HTTPException) and not request.path.startswith("/api/"):
        return error
    code, text = 500, "Something went wrong. Please try again in a moment."
    if isinstance(error, HTTPException):
        code, text = error.code, error.name
    elif isinstance(error, Problem):
        code, text = 400, str(error)
    else:
        app.logger.exception("error on %s", request.path)
    if request.path.startswith("/api/"):
        return jsonify(error=text), code, {"Cache-Control": "no-store"}
    return text, code, {"Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store"}


if __name__ == "__main__":
    app.run()
