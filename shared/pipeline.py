import json
import logging
import re
import uuid

from shared.ai_helper import translate_html, rewrite_html, generate_html, generate_image
from shared.text_utils import remove_links_html
from shared.minio_client import get_minio

log = logging.getLogger("pipeline")

MAX_DEPTH = 5
AI_STEPS = {"translate", "rewrite", "generate_text"}


def apply_pipeline(text: str, steps_json: str | None, api_key: str | None = None,
                   ai_enabled: bool = True) -> tuple[str, list[dict], list[dict], bool]:
    """
    Выполняет цепочку шагов над текстом.

    Возвращает: (новый_текст, список_новых_медиа, список_шаблонов, не_публиковать).

    Шаг "skip_publish" (в том числе внутри ветки условия) выставляет флаг
    "не публиковать": пост останется в очереди, авто-публикация будет пропущена.
    Каждый шаблон — {"template_id": int, "mode": "append"|"prepend"}.
    Шаблоны не прикрепляются к посту здесь: это делает вызывающий код, потому что
    у него есть сессия БД и id поста. Все шаблоны сливаются в одно сообщение с постом.
    """
    if not steps_json:
        return text or "", [], [], False

    try:
        steps = json.loads(steps_json)
    except Exception:
        log.error("Неверный формат JSON в pipeline_json")
        return text or "", [], [], False

    if not isinstance(steps, list):
        return text or "", [], [], False

    new_media: list[dict] = []
    new_templates: list[dict] = []
    state = {"skip_publish": False}
    result = _apply_steps(text or "", steps, api_key, ai_enabled,
                          new_media, new_templates, state, 0)
    return result, new_media, new_templates, state["skip_publish"]


def _apply_steps(text: str, steps: list, api_key, ai_enabled: bool,
                 new_media: list[dict], new_templates: list[dict],
                 state: dict, depth: int) -> str:
    if depth > MAX_DEPTH:
        log.warning("[PIPELINE] Достигнута максимальная вложенность (%d)", MAX_DEPTH)
        return text

    current = text
    for step in steps:
        if not isinstance(step, dict):
            continue
        step_type = step.get("type")
        params = step.get("params") or {}

        if step_type in AI_STEPS and not ai_enabled:
            log.warning("[PIPELINE] Пропущен шаг %s: ИИ недоступен на этом тарифе", step_type)
            continue

        try:
            if step_type == "remove_links":
                current = remove_links_html(current)
            elif step_type == "translate":
                current = translate_html(current, api_key=api_key)
            elif step_type == "rewrite":
                current = rewrite_html(current, word_count=params.get("words"), api_key=api_key)
            elif step_type == "generate_text":
                current = generate_html(current, params.get("prompt", ""), api_key=api_key)
            elif step_type == "condition":
                current = _apply_condition(current, params, api_key, ai_enabled,
                                           new_media, new_templates, state, depth + 1)
            elif step_type == "condition_no_links":
                current = _apply_condition_no_links(current, params, api_key, ai_enabled,
                                                    new_media, new_templates, state, depth + 1)
            elif step_type == "condition_empty":
                current = _apply_condition_empty(current, params, api_key, ai_enabled,
                                                 new_media, new_templates, state, depth + 1)
            elif step_type == "skip_publish":
                state["skip_publish"] = True
                log.info("[PIPELINE] Шаг «не публиковать» сработал — пост останется в очереди")
            elif step_type == "attach_template":
                _attach_template(params, new_templates)
            elif step_type == "generate_image":
                prompt = params.get("prompt", "")
                width = params.get("width", 1080)
                height = params.get("height", 1080)
                if prompt:
                    image_bytes = generate_image(prompt, width=width, height=height)
                    minio_key = f"pipeline/{uuid.uuid4().hex[:8]}.jpg"
                    get_minio().upload_bytes(minio_key, image_bytes, content_type="image/jpeg",
                                             tags={"keep": "true"})
                    new_media.append({"key": minio_key, "type": "photo"})
        except Exception as e:
            log.error("[PIPELINE] Ошибка в шаге %s: %s", step_type, e)
            continue

    return current


def _attach_template(params: dict, new_templates: list[dict]) -> None:
    """Запоминает шаблон, который нужно прикрепить к посту."""
    raw_id = params.get("template_id")
    try:
        template_id = int(raw_id)
    except (TypeError, ValueError):
        log.warning("[PIPELINE] Шаг attach_template без корректного template_id: %r", raw_id)
        return

    mode = params.get("mode") or "append"
    if mode not in ("append", "prepend"):
        mode = "append"

    item = {"template_id": template_id, "mode": mode}
    if mode == "standalone":
        mode = "append"
        log.warning("[PIPELINE] Режим standalone для шаблона id=%s заменён на append (все шаблоны в одном сообщении)", template_id)
    if item not in new_templates:
        new_templates.append(item)
    log.info("[PIPELINE] Прикрепляю шаблон id=%s (mode=%s)", template_id, mode)


def _apply_condition(text: str, params: dict, api_key, ai_enabled: bool,
                     new_media: list[dict], new_templates: list[dict],
                     state: dict, depth: int) -> str:
    """
    Условие: ищет подстроки в текущем тексте и выполняет одну из вложенных цепочек.

    mode = "any" (ИЛИ, достаточно любого совпадения) или
           "all" (И, должны присутствовать все подстроки).
    Проверка идёт по тексту в момент выполнения шага — то есть после предыдущих шагов.
    """
    raw = params.get("needles") or []
    if isinstance(raw, str):
        raw = [n.strip() for n in raw.split("\n")]
    needles = [n.strip() for n in raw if isinstance(n, str) and n.strip()]

    branch_key = "else_steps"
    if needles:
        case_sensitive = bool(params.get("case_sensitive", False))
        haystack = text if case_sensitive else text.lower()
        check = [n if case_sensitive else n.lower() for n in needles]
        matched = [n for n in check if n in haystack]
        hit = (len(matched) == len(needles)) if params.get("mode") == "all" else bool(matched)
        branch_key = "then_steps" if hit else "else_steps"
        log.info("[PIPELINE] Условие mode=%s needles=%s → %s (%d совпадений)",
                 params.get("mode", "any"), needles, "THEN" if hit else "ELSE", len(matched))

    branch = params.get(branch_key) or []
    if not isinstance(branch, list):
        return text
    return _apply_steps(text, branch, api_key, ai_enabled, new_media, new_templates, state, depth)


_LINK_RE = re.compile(r"https?://\S+")


def _apply_condition_no_links(text: str, params: dict, api_key, ai_enabled: bool,
                              new_media: list[dict], new_templates: list[dict],
                              state: dict, depth: int) -> str:
    """
    Условие «Если нет ссылок»: срабатывает THEN, когда в тексте нет http/https ссылок.
    Иначе — ELSE. Ветки THEN/ELSE настраиваются как у обычного условия.
    """
    has_links = bool(_LINK_RE.search(text or ""))
    hit = not has_links
    branch_key = "then_steps" if hit else "else_steps"
    log.info("[PIPELINE] Условие 'нет ссылок' → %s (ссылок=%s)",
             "THEN" if hit else "ELSE", "есть" if has_links else "нет")
    branch = params.get(branch_key) or []
    if not isinstance(branch, list):
        return text
    return _apply_steps(text, branch, api_key, ai_enabled, new_media, new_templates, state, depth)


def _apply_condition_empty(text: str, params: dict, api_key, ai_enabled: bool,
                           new_media: list[dict], new_templates: list[dict],
                           state: dict, depth: int) -> str:
    """
    Условие «Если ничего нет (пусто)»: срабатывает THEN, когда текст пуст
    или состоит только из пробелов/переводов строк. Иначе — ELSE.
    """
    is_empty = not text or not text.strip()
    hit = is_empty
    branch_key = "then_steps" if hit else "else_steps"
    log.info("[PIPELINE] Условие 'пусто' → %s (текст=%s)",
             "THEN" if hit else "ELSE", "пусто" if hit else "не пусто")
    branch = params.get(branch_key) or []
    if not isinstance(branch, list):
        return text
    return _apply_steps(text, branch, api_key, ai_enabled, new_media, new_templates, state, depth)
