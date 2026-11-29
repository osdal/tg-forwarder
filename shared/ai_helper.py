"""Модуль для работы с ИИ (Google Gemini + бесплатная генерация картинок)."""
import base64
import json
import re
import urllib.parse
from html.parser import HTMLParser

import httpx
from google import genai
from shared.config import get_settings

settings = get_settings()

def get_gemini_client(api_key: str = None):
    key = api_key or settings.gemini_api_key
    if not key:
        raise ValueError("GEMINI_API_KEY не задан. Укажите его в настройках или в .env")
    return genai.Client(api_key=key)

def translate_text(text: str, api_key: str = None) -> str:
    client = get_gemini_client(api_key)
    prompt = (
        f"Переведи следующий текст на русский язык. Сохрани оригинальный смысл, "
        f"эмодзи и форматирование. Выведи только готовый текст без лишних комментариев:\n\n{text}"
    )
    response = client.models.generate_content(model='gemini-2.5-flash', contents=prompt)
    return response.text.strip()


def _batch_transform(texts: list[str], instruction: str, api_key, single_fn) -> list[str]:
    """
    Обрабатывает фрагменты одним запросом к Gemini, сохраняя порядок.

    Если модель вернула некорректный JSON — откатываемся к вызову single_fn
    для каждого фрагмента по отдельности.
    """
    texts = list(texts)
    if not texts:
        return []
    if len(texts) == 1:
        return [single_fn(texts[0], api_key)]

    client = get_gemini_client(api_key)
    prompt = (
        instruction
        + " Верни ТОЛЬКО JSON-массив строк той же длины и в том же порядке. "
          "Никаких пояснений и обёрток вокруг массива.\n\n"
        + json.dumps(texts, ensure_ascii=False)
    )
    try:
        response = client.models.generate_content(model='gemini-2.5-flash', contents=prompt)
        raw = response.text.strip()
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        data = json.loads(raw)
        if (isinstance(data, list) and len(data) == len(texts)
                and all(isinstance(x, str) for x in data)):
            # Модель иногда вставляет разметку внутрь текстового фрагмента —
            # вырезаем её, чтобы не получить вложенные/лишние теги.
            return [re.sub(r"<[^>]*>", "", x) for x in data]
    except Exception:
        pass

    return [single_fn(t, api_key) for t in texts]


def translate_segments(texts: list[str], api_key: str = None) -> list[str]:
    """Переводит несколько фрагментов одним запросом, сохраняя порядок."""
    return _batch_transform(
        texts,
        "Переведи каждый элемент массива на русский язык. "
        "Сохрани эмодзи, ссылки и специальные символы без изменений.",
        api_key,
        translate_text,
    )


class _HtmlSkeletonParser(HTMLParser):
    """Разбирает HTML на токены: теги остаются нетронутыми, текст — переводится."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.tokens: list[tuple[str, str]] = []

    def handle_starttag(self, tag, attrs):
        self.tokens.append(("raw", self.get_starttag_text()))

    def handle_startendtag(self, tag, attrs):
        self.tokens.append(("raw", self.get_starttag_text()))

    def handle_endtag(self, tag):
        self.tokens.append(("raw", f"</{tag}>"))

    def handle_data(self, data):
        self.tokens.append(("text", data))

    def handle_entityref(self, name):
        self.tokens.append(("raw", f"&{name};"))

    def handle_charref(self, name):
        self.tokens.append(("raw", f"&#{name};"))


def _map_html_text_nodes(html: str, mapper, api_key, empty_factory=None) -> str:
    """
    Применяет mapper к текстовым узлам HTML, оставляя разметку нетронутой.

    mapper(list[str], api_key) -> list[str]
    empty_factory() — что вернуть, если в HTML нет текстовых узлов.
    """
    if not html or "<" not in html:
        return mapper([html or ""], api_key)[0]

    parser = _HtmlSkeletonParser()
    parser.feed(html)
    parser.close()

    indexes = [i for i, (kind, value) in enumerate(parser.tokens)
               if kind == "text" and value.strip()]
    if not indexes:
        return empty_factory() if empty_factory else html

    new_values = mapper([parser.tokens[i][1] for i in indexes], api_key)
    for i, new_text in zip(indexes, new_values):
        parser.tokens[i] = ("text", new_text)

    return "".join(value for _, value in parser.tokens)


def translate_html(html: str, api_key: str = None) -> str:
    """
    Переводит текст, сохраняя разметку оригинала.

    Вместо того чтобы просить модель «воспроизвести форматирование» (что она
    делает ненадёжно), оставляем все теги как есть и переводим только текстовые
    узлы. Жирный, курсив, ссылки, спойлеры, абзацы и переносы остаются такими,
    какими были.
    """
    return _map_html_text_nodes(html, translate_segments, api_key)


def rewrite_text(text: str, word_count: int | None = None, api_key: str = None) -> str:
    client = get_gemini_client(api_key)
    count_hint = (
        f"Объем должен быть примерно {word_count} слов."
        if word_count
        else "Объем текста сохрани примерно таким же, как в оригинале."
    )
    prompt = (
        f"Сделай рерайт следующего текста. Сохрани все ссылки, смысл и эмодзи. "
        f"Измени формулировки, чтобы текст стал уникальным. {count_hint} "
        f"Выведи только готовый текст без лишних комментариев:\n\n{text}"
    )
    response = client.models.generate_content(model='gemini-2.5-flash', contents=prompt)
    return response.text.strip()

def generate_text(prompt: str, base_text: str = "", api_key: str = None) -> str:
    client = get_gemini_client(api_key)
    if base_text and base_text.strip():
        full_prompt = (
            f"На основе исходного текста и инструкции сгенерируй новый текст на русском языке. "
            f"Сохрани смысл, ссылки и эмодзи, если они уместны.\n\n"
            f"Исходный текст:\n{base_text}\n\n"
            f"Инструкция: {prompt}\n\n"
            f"Выведи только готовый текст без лишних комментариев."
        )
    else:
        full_prompt = (
            f"Сгенерируй текст на русском языке по следующему запросу. "
            f"Оформи его как готовый пост для Telegram (абзацы, эмодзи по смыслу). "
            f"Выведи только готовый текст без лишних комментариев:\n\n{prompt}"
        )
    response = client.models.generate_content(model='gemini-2.5-flash', contents=full_prompt)
    return response.text.strip()


def rewrite_segments(texts: list[str], word_count: int | None = None, api_key: str = None) -> list[str]:
    # Лимит слов относится ко всему посту, а не к каждому фрагменту,
    # иначе короткие фрагменты раздуваются до указанного объёма каждый.
    count_hint = (
        f"Общий объём всех элементов вместе должен быть примерно {word_count} слов. "
        if word_count
        else "Сохрани примерный объём исходного текста. "
    )
    return _batch_transform(
        texts,
        "Сделай рерайт каждого элемента массива на русском языке. "
        "Сохрани ссылки, эмодзи и специальные символы. "
        "Измени формулировки, чтобы текст стал уникальным. " + count_hint,
        api_key,
        lambda t, key: rewrite_text(t, None, key),
    )


def rewrite_html(html: str, word_count: int | None = None, api_key: str = None) -> str:
    """Рерайт с сохранением форматирования оригинала."""
    return _map_html_text_nodes(
        html,
        lambda texts, key: rewrite_segments(texts, word_count, key),
        api_key,
    )


def generate_segments(texts: list[str], prompt: str, api_key: str = None) -> list[str]:
    return _batch_transform(
        texts,
        "Перепиши каждый элемент массива согласно заданию. "
        "Верни готовый текст на русском языке, сохрани ссылки и эмодзи, если уместны. "
        f"Задание: {prompt}",
        api_key,
        lambda t, key: generate_text(prompt, t, key),
    )


def generate_html(html: str, prompt: str, api_key: str = None) -> str:
    """Генерация по заданию с сохранением форматирования оригинала.

    Если редактор пуст — создаём новый пост в абзаце <p>.
    """
    return _map_html_text_nodes(
        html,
        lambda texts, key: generate_segments(texts, prompt, key),
        api_key,
        empty_factory=lambda: f"<p>{generate_text(prompt, '', api_key)}</p>",
    )


def generate_image(prompt: str, width: int = 1024, height: int = 1024, model: str = "flux", seed: int | None = None, nologo: bool = True) -> bytes:
    encoded_prompt = urllib.parse.quote(prompt, safe='')
    params = {"width": width, "height": height, "model": model, "nologo": "true" if nologo else "false"}
    if seed is not None:
        params["seed"] = seed
    query = urllib.parse.urlencode(params)
    url = f"https://image.pollinations.ai/prompt/{encoded_prompt}?{query}"

    with httpx.Client(timeout=90.0) as client:
        resp = client.get(url)
        resp.raise_for_status()
        return resp.content

def list_image_models() -> list[str]:
    with httpx.Client(timeout=30.0) as client:
        resp = client.get("https://image.pollinations.ai/models")
        resp.raise_for_status()
        return resp.json()