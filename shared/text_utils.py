"""Утилиты для работы с текстом."""

import re

_URL = re.compile(r"(https?://\S+|www\.\S+|t\.me/\S+)")


def _remove_urls_keep_tags(text: str) -> str:
    """Удаляет URL, не затрагивая атрибуты HTML-тегов."""
    # Убираем теги <a>, сохраняя видимый текст ссылки
    cleaned = re.sub(r"<a\b[^>]*>(.*?)</a\s*>", r"\1", text, flags=re.I | re.S)
    cleaned = re.sub(r"<a\b[^>]*/>", "", cleaned, flags=re.I)

    # Чётные элементы — текст, нечётные — сами теги
    parts = re.split(r"(<[^>]*>)", cleaned)
    for i in range(0, len(parts), 2):
        parts[i] = _URL.sub("", parts[i])

    return re.sub(r"\n\s*\n", "\n\n", "".join(parts)).strip()


def remove_links(text: str) -> str:
    """Удаляет все ссылки из текста."""
    if not text:
        return ""
    cleaned = _URL.sub("", text)
    return re.sub(r"\n\s*\n", "\n\n", cleaned).strip()


def remove_links_html(text: str) -> str:
    """Удаляет ссылки, сохраняя HTML-разметку поста."""
    if not text:
        return ""
    if "<" not in text:
        return remove_links(text)
    return _remove_urls_keep_tags(text)
