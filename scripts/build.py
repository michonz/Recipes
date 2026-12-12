#!/usr/bin/env python3
"""Build script for the Recipes GitHub Pages site.

Reads Markdown files from `recipes/`, converts them into HTML and search metadata,
copies static assets from `src/`, and writes the final site into `dist/`.
Uses only the Python standard library.
"""

from __future__ import annotations

import hashlib
import html
import json
import re
import shutil
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
RECIPES_DIR = ROOT_DIR / "recipes"
SRC_DIR = ROOT_DIR / "src"
DIST_DIR = ROOT_DIR / "dist"

DEFAULT_GENRES = ["和食", "洋食", "中華", "汁物", "漬物", "野菜", "肉", "魚"]

INLINE_TOKEN_RE = re.compile(
    r"(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))"
)


def parse_genres_value(raw: str) -> list[str]:
    """Parse genres from inline YAML array or comma-separated string."""
    value = raw.strip()
    if value.startswith("[") and value.endswith("]"):
        value = value[1:-1]
    parts = re.split(r"[,、]", value)
    genres: list[str] = []
    for part in parts:
        cleaned = part.strip().strip("\"'").strip()
        if cleaned and cleaned not in genres:
            genres.append(cleaned)
    return genres


def parse_frontmatter(text: str) -> tuple[dict[str, object], str]:
    """Extract YAML-like frontmatter and return (metadata, markdown_body)."""
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text

    end_index = None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            end_index = idx
            break

    if end_index is None:
        return {}, text

    meta: dict[str, object] = {}
    fm_lines = lines[1:end_index]
    i = 0
    while i < len(fm_lines):
        line = fm_lines[i]
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            i += 1
            continue

        match = re.match(r"^([A-Za-z0-9_-]+)\s*:\s*(.*)$", line)
        if not match:
            i += 1
            continue

        key = match.group(1).strip()
        val = match.group(2).strip()

        if key == "genres":
            if val:
                meta["genres"] = parse_genres_value(val)
                i += 1
            else:
                items: list[str] = []
                i += 1
                while i < len(fm_lines):
                    sub = fm_lines[i].strip()
                    if sub.startswith("-"):
                        item = sub[1:].strip().strip("\"'").strip()
                        if item and item not in items:
                            items.append(item)
                        i += 1
                    elif not sub:
                        i += 1
                    else:
                        break
                meta["genres"] = items
        else:
            meta[key] = val.strip("\"'")
            i += 1

    body = "\n".join(lines[end_index + 1 :]).lstrip("\n")
    return meta, body


def sanitize_url(url: str) -> str:
    """Allow safe HTTP(S), mailto, and relative URLs."""
    trimmed = url.strip()
    lower = trimmed.lower()
    if lower.startswith(("http://", "https://", "mailto:", "/", "./", "../", "#")):
        return html.escape(trimmed, quote=True)
    return "#"


def format_inline(text: str) -> str:
    """Convert inline Markdown (`code`, **bold**, *italic*, [text](url)) to safe HTML."""
    parts: list[str] = []
    pos = 0
    for match in INLINE_TOKEN_RE.finditer(text):
        if match.start() > pos:
            parts.append(html.escape(text[pos : match.start()]))

        token = match.group(0)
        if token.startswith("`") and token.endswith("`"):
            parts.append(f"<code>{html.escape(token[1:-1])}</code>")
        elif token.startswith("**") and token.endswith("**"):
            parts.append(f"<strong>{format_inline(token[2:-2])}</strong>")
        elif token.startswith("*") and token.endswith("*"):
            parts.append(f"<em>{format_inline(token[1:-1])}</em>")
        elif token.startswith("["):
            link_match = re.match(r"^\[([^\]]+)\]\(([^)]+)\)$", token)
            if link_match:
                label = format_inline(link_match.group(1))
                href = sanitize_url(link_match.group(2))
                parts.append(
                    f'<a href="{href}" target="_blank" rel="noopener noreferrer">{label}</a>'
                )
            else:
                parts.append(html.escape(token))

        pos = match.end()

    if pos < len(text):
        parts.append(html.escape(text[pos:]))

    return "".join(parts)


def strip_task_prefix(text: str) -> str:
    """Strip optional `[ ] ` or `[x] ` prefix so checkboxes are never rendered."""
    return re.sub(r"^\[[ xX]\]\s+", "", text)


def format_unordered_item(item_text: str) -> str:
    """Format `ingredient: amount` items into left/right aligned spans."""
    match = re.match(r"^([^:\[\]`]+?)(?:(:)\s+|(：)\s*)(.+)$", item_text)
    if match:
        name = match.group(1).strip()
        rest = match.group(4).strip()
        return (
            '<span class="ingredient-row">'
            f'<span class="ingredient-name">{format_inline(name)}</span>'
            f'<span class="ingredient-amount">{format_inline(rest)}</span>'
            "</span>"
        )
    return format_inline(item_text)


def markdown_to_html(md: str) -> str:
    """Convert Markdown text into HTML without rendering checkboxes."""
    lines = md.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    out: list[str] = []
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Horizontal rule
        if re.match(r"^(\*{3,}|-{3,}|_{3,})$", stripped):
            out.append("<hr>")
            i += 1
            continue

        # Heading
        heading_match = re.match(r"^(#{1,6})\s+(.+)$", stripped)
        if heading_match:
            level = len(heading_match.group(1))
            content = format_inline(heading_match.group(2).strip())
            out.append(f"<h{level}>{content}</h{level}>")
            i += 1
            continue

        # Blockquote
        if stripped.startswith(">"):
            quote_lines: list[str] = []
            while i < n and lines[i].strip().startswith(">"):
                q_line = re.sub(r"^>\s?", "", lines[i].strip())
                quote_lines.append(format_inline(q_line))
                i += 1
            out.append(f"<blockquote><p>{'<br>'.join(quote_lines)}</p></blockquote>")
            continue

        # Unordered list (- or *)
        if re.match(r"^[-*]\s+.+$", stripped):
            items: list[str] = []
            while i < n and re.match(r"^[-*]\s+.+$", lines[i].strip()):
                item_text = re.sub(r"^[-*]\s+", "", lines[i].strip())
                item_text = strip_task_prefix(item_text)
                items.append(f"<li>{format_unordered_item(item_text)}</li>")
                i += 1
            out.append(f"<ul>\n{chr(10).join(items)}\n</ul>")
            continue

        # Ordered list (1. 2. ...)
        if re.match(r"^\d+\.\s+.+$", stripped):
            items = []
            while i < n and re.match(r"^\d+\.\s+.+$", lines[i].strip()):
                item_text = re.sub(r"^\d+\.\s+", "", lines[i].strip())
                item_text = strip_task_prefix(item_text)
                items.append(
                    f'<li><span class="step-text">{format_inline(item_text)}</span></li>'
                )
                i += 1
            out.append(f"<ol>\n{chr(10).join(items)}\n</ol>")
            continue

        # Paragraph (collect consecutive non-block lines)
        para_lines: list[str] = []
        while i < n:
            cur = lines[i].strip()
            if (
                not cur
                or re.match(r"^(\*{3,}|-{3,}|_{3,})$", cur)
                or re.match(r"^#{1,6}\s+", cur)
                or cur.startswith(">")
                or re.match(r"^[-*]\s+.+$", cur)
                or re.match(r"^\d+\.\s+.+$", cur)
            ):
                break
            para_lines.append(format_inline(cur))
            i += 1
        out.append(f"<p>{'<br>'.join(para_lines)}</p>")

    return "\n".join(out)


def markdown_to_plain(md: str) -> str:
    """Create plain searchable text from Markdown body."""
    text = re.sub(r"```[\s\S]*?```", " ", md)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"[#>*`_\-]+", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def build() -> None:
    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    # Copy static assets from src/
    if SRC_DIR.exists():
        for item in SRC_DIR.iterdir():
            dest = DIST_DIR / item.name
            if item.is_dir():
                shutil.copytree(item, dest)
            else:
                shutil.copy2(item, dest)

    # Append content hashes to CSS/JS URLs in index.html to prevent stale browser cache
    index_path = DIST_DIR / "index.html"
    if index_path.exists():
        index_html = index_path.read_text(encoding="utf-8")
        for asset in ("style.css", "app.js"):
            asset_path = DIST_DIR / asset
            if asset_path.exists():
                digest = hashlib.sha256(asset_path.read_bytes()).hexdigest()[:8]
                index_html = index_html.replace(
                    f"./{asset}", f"./{asset}?v={digest}"
                )
        index_path.write_text(index_html, encoding="utf-8")

    recipes: list[dict[str, object]] = []
    if RECIPES_DIR.exists():
        for md_path in sorted(RECIPES_DIR.glob("*.md")):
            if md_path.name.startswith(("_", ".")):
                continue
            raw_text = md_path.read_text(encoding="utf-8")
            meta, body = parse_frontmatter(raw_text)

            title = str(meta.get("title") or md_path.stem).strip()
            genres = meta.get("genres")
            if not isinstance(genres, list):
                genres = []

            body_html = markdown_to_html(body)
            plain_body = markdown_to_plain(body)
            search_text = " ".join([title, *genres, plain_body]).strip()

            recipes.append(
                {
                    "id": md_path.stem,
                    "title": title,
                    "genres": genres,
                    "html": body_html,
                    "searchText": search_text,
                }
            )

    payload = {
        "defaultGenres": DEFAULT_GENRES,
        "recipes": recipes,
    }

    (DIST_DIR / "recipes.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (DIST_DIR / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Built {len(recipes)} recipes into {DIST_DIR}")


if __name__ == "__main__":
    build()
