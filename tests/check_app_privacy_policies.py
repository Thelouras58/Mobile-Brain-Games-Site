"""Assert selected rendered app privacy routes defer optional measurement.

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


def check_policy(root: Path, slug: str) -> None:
    relative = f"privacy/{slug}/index.html"
    html = (root / relative).read_text(encoding="utf-8")
    policy = Policy()
    policy.feed(html)
    tags = policy.tags
    assert sum(tag == "h1" for tag, _ in tags) == 1
    occurrences = 1 if slug == "quick-maths" else 2
    for phrase in ("2 months", "14 months", "Google signals is off", "aggregate modelling"):
        assert html.count(phrase) == occurrences, (slug, phrase)
    assert "a fresh choice" in html
    if slug != "quick-maths":
        assert "app-instance identifier" in html and "userdeletion/v3" in html
    if slug == "quick-maths":
        assert "2 μηνών" in html and "14 μηνών" in html and "ανανεώνει" in html
        assert {a.get("lang") for tag, a in tags if tag == "section"} >= {"en", "el"}
        assert {a.get("id") for tag, a in tags if tag == "h2"} >= {"english", "ellinika"}
        assert "mobile.brain.games.quickmaths" in html
    elif slug == "word-sprint":
        assert "ages 9 and up" in html and "off by default" in html and "1.1.0" in html
        assert "not transferred in Android backups" in html and "restoring a backup to a new installation" in html
        assert "not Analytics SDK files, identifiers or queues" in html
    elif slug == "quick-tap":
        assert "Do not consent" in html and "List of partners" in html and "1.3.1" in html
        assert "aged 13 and older" in html and "off by default" in html and "Earlier app versions" in html
    assert {a.get("href") for tag, a in tags if tag == "link" and a.get("rel") == "canonical"} == {
        f"https://mobilebraingames.com/privacy/{slug}/"
    }
    assert "GitHub Pages" in html and "hello@mobilebraingames.com" in html
    csp = next(a["content"] for tag, a in tags if tag == "meta" and a.get("http-equiv") == "Content-Security-Policy")
    assert all(x in csp.split("; ") for x in ("default-src 'self'", "script-src 'self' https://www.googletagmanager.com", "frame-src 'none'"))
    assert any(tag == "meta" and a.get("name") == "referrer" and a.get("content") == "no-referrer" for tag, a in tags)
    for tag, a in tags:
        assert not any(key.startswith("on") for key in a), (tag, a)
        assert tag not in {"iframe", "object", "embed", "form", "base"}, (tag, a)
        assert not (tag == "meta" and a.get("http-equiv", "").lower() == "refresh"), a
        if tag == "script":
            assert (a.get("type") == "application/ld+json" and "src" not in a) or a.get("src") == "/privacy/policy-choice.js", a
        if tag == "link" and a.get("rel") not in {"canonical", "alternate"}:
            assert a.get("rel") in {"stylesheet", "icon"} and same_origin_resource(a.get("href", "")), a
        for attribute in ("src", "srcset", "poster", "data"):
            if attribute in a:
                assert same_origin_resource(a[attribute]), (tag, a)
    assert not re.search(r"googletagmanager.com/gtag|doubleclick|gtag\s*\(|android-smart-banner\.js|motion\.js", html, re.I)
    assert html.count('/privacy/policy-choice.js') == 1
    assert 'data-allow' in html and 'data-deny' in html
    assert 'Before publication' not in html and 'actual publication date' not in html
    for stylesheet in ("style.css", "privacy/app-policy.css"):
        css = (root / stylesheet).read_text(encoding="utf-8")
        assert not re.search(r"@import\s|url\(\s*['\"]?(?:https?:|//)", css, re.I), stylesheet

def main() -> None:
    root = Path("_site")
    for slug in ("quick-maths", "word-sprint", "quick-tap", "calmquest"):
        check_policy(root, slug)

    # These are the current home/SEO experiment routes, which intentionally
    # retain their existing analytics invocation and shared scripts.
    marketing = ["index.html", "games/index.html", "games/quick-maths/index.html",
                 "games/word-sprint/index.html", "games/mobile-brain-games-premium/index.html",
                 "games/brain-trivia/index.html", "play/pattern-memory/index.html",
                 "privacy/simple-memory-game/index.html"]
    for path in marketing:
        text = (root / path).read_text(encoding="utf-8")
        assert "googletagmanager.com/gtag/js" in text and "gtag('config'" in text, path
        assert "android-smart-banner.js" in text, path
        assert "script-src 'none'" not in text, path
    print("Selected app privacy rendered-route checks passed; existing marketing/SEO tags preserved.")


if __name__ == "__main__":
    main()
