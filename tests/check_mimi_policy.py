"""Assert the rendered child-focused privacy route cannot load tracking.

Run against Jekyll's output after build; other marketing pages must retain
existing analytics integration and remain canonical. No external requests.
"""

from html.parser import HTMLParser
from pathlib import Path
import re
from urllib.parse import urlparse


class Policy(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.tags: list[tuple[str, dict[str, str]]] = []

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, {k: v or "" for k, v in attrs}))


def same_origin_resource(url: str) -> bool:
    parsed = urlparse(url)
    return not parsed.scheme and not parsed.netloc and not url.startswith("//")


def main() -> None:
    root = Path("_site")
    relative = "privacy/quick-maths/index.html"
    html = (root / relative).read_text(encoding="utf-8")
    policy = Policy()
    policy.feed(html)
    tags = policy.tags
    assert sum(tag == "h1" for tag, _ in tags) == 1
    assert {a.get("lang") for tag, a in tags if tag == "section"} >= {"en", "el"}
    assert {a.get("id") for tag, a in tags if tag == "h2"} >= {"english", "ellinika"}
    assert {a.get("href") for tag, a in tags if tag == "link" and a.get("rel") == "canonical"} == {
        "https://mobilebraingames.com/privacy/quick-maths/"
    }
    assert "GitHub Pages" in html and "hello@mobilebraingames.com" in html
    assert "mobile.brain.games.quickmaths" in html
    csp = next(a["content"] for tag, a in tags if tag == "meta" and a.get("http-equiv") == "Content-Security-Policy")
    assert all(x in csp.split("; ") for x in ("default-src 'self'", "script-src 'none'", "connect-src 'none'", "frame-src 'none'"))
    assert any(tag == "meta" and a.get("name") == "referrer" and a.get("content") == "no-referrer" for tag, a in tags)
    for tag, a in tags:
        assert not any(key.startswith("on") for key in a), (tag, a)
        assert tag not in {"iframe", "object", "embed", "form", "base"}, (tag, a)
        assert not (tag == "meta" and a.get("http-equiv", "").lower() == "refresh"), a
        if tag == "script":
            assert a.get("type") == "application/ld+json" and "src" not in a, a
        if tag == "link" and a.get("rel") not in {"canonical", "alternate"}:
            assert a.get("rel") in {"stylesheet", "icon"} and same_origin_resource(a.get("href", "")), a
        for attribute in ("src", "srcset", "poster", "data"):
            if attribute in a:
                assert same_origin_resource(a[attribute]), (tag, a)
    assert not re.search(r"googletagmanager|google-analytics|doubleclick|gtag\s*\(|android-smart-banner\.js|motion\.js", html, re.I)
    for stylesheet in ("style.css", "privacy/quick-maths-policy.css"):
        css = (root / stylesheet).read_text(encoding="utf-8")
        assert not re.search(r"@import\s|url\(\s*['\"]?(?:https?:|//)", css, re.I), stylesheet

    # These are the current home/SEO experiment routes, which intentionally
    # retain their existing analytics invocation and shared scripts.
    marketing = ["index.html", "games/index.html", "games/quick-maths/index.html",
                 "games/word-sprint/index.html", "games/mobile-brain-games-premium/index.html",
                 "games/brain-trivia/index.html", "play/pattern-memory/index.html",
                 "privacy/quick-tap/index.html"]
    for path in marketing:
        text = (root / path).read_text(encoding="utf-8")
        assert "googletagmanager.com/gtag/js" in text and "gtag('config'" in text, path
        assert "android-smart-banner.js" in text, path
        assert "script-src 'none'" not in text, path
    print("Mimi privacy rendered-route checks passed; existing marketing/SEO tags preserved.")


if __name__ == "__main__":
    main()
