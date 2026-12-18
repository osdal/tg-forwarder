"""Общая логика публикации постов в целевой канал."""

import logging
import re
from html import escape as html_escape, unescape
from html.parser import HTMLParser
from datetime import datetime, timezone

from aiogram import Bot
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.exceptions import TelegramBadRequest
from aiogram.types import (
    BufferedInputFile,
    InputMediaAnimation,
    InputMediaAudio,
    InputMediaDocument,
    InputMediaPhoto,
    InputMediaVideo,
    InputMediaVoiceNote,
    InputRichMessage,
    InputRichMessageMedia,
    InlineKeyboardMarkup,
    InlineKeyboardButton,
)
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from shared.config import get_settings
from shared.db import SessionLocal
from shared.models import (
    Post, PostStatus, TargetChannel, PostTemplate, 
    SourceTemplate, Template, Source
)
from shared.storage import load_media_bytes, mark_media_published

log = logging.getLogger("publisher")

settings = get_settings()
bot = Bot(
    token=settings.bot_token,
    default=DefaultBotProperties(parse_mode=ParseMode.HTML),
)

# Теги, которые понимает Telegram parse_mode=HTML.
_TG_ALLOWED = {"b", "strong", "i", "em", "u", "ins", "s", "strike", "del",
               "code", "pre", "a", "tg-emoji", "blockquote", "spoiler"}
# Блочные теги редактора (Tiptap) и ИИ — заменяем переводами строк.
_TG_BLOCK = {"p", "div", "section", "article", "ul", "ol", "li",
             "h1", "h2", "h3", "h4", "h5", "h6"}


class _TelegramHtmlParser(HTMLParser):
    """Пересобирает HTML в подмножество, поддерживаемое Telegram."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.parts: list[str] = []

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if tag == "br":
            self.parts.append("\n")
        elif tag in _TG_BLOCK:
            self.parts.append("\n")
        elif tag in _TG_ALLOWED:
            attrs_dict = dict(attrs)
            if tag == "a" and attrs_dict.get("href"):
                href = html_escape(str(attrs_dict["href"]), quote=True)
                self.parts.append(f'<a href="{href}">')
            elif tag == "tg-emoji" and attrs_dict.get("emoji-id"):
                self.parts.append(f'<tg-emoji emoji-id="{html_escape(str(attrs_dict["emoji-id"]), quote=True)}">')
            else:
                self.parts.append(f"<{tag}>")
        # Неподдерживаемые теги просто отбрасываем, текст внутри сохраняется.

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in _TG_BLOCK:
            self.parts.append("\n")
        elif tag in _TG_ALLOWED:
            self.parts.append(f"</{tag}>")

    def handle_data(self, data):
        self.parts.append(data.replace("<", "&lt;").replace(">", "&gt;"))

    def handle_entityref(self, name):
        self.parts.append(f"&{name};")

    def handle_charref(self, name):
        self.parts.append(f"&#{name};")


def to_telegram_html(text: str) -> str:
    """
    Приводит HTML из редактора / ответа ИИ к виду, который примет Telegram.

    Tiptap отдаёт абзацы как <p>, а Gemini часто «сохраняет форматирование»
    и тоже оборачивает текст в <p> — Telegram такой тег не понимает и
    публикация падает с «can't parse entities: Unsupported start tag "p"».
    """
    if not text:
        return ""
    # HTMLParser с convert_charrefs=False теряет «голые» амперсанды
    # (например AT&T). Экранируем их до парсинга, но не трогаем готовые entity.
    text = re.sub(r"&(?!(?:#\d+|#x[0-9a-fA-F]+|amp|lt|gt|quot|apos|nbsp);)", "&amp;", text)
    parser = _TelegramHtmlParser()
    try:
        parser.feed(text)
        parser.close()
        result = "".join(parser.parts)
    except Exception:
        # На крайний случай — полностью plaintext.
        result = re.sub(r"<[^>]*>", "", text)
    return re.sub(r"\n{3,}", "\n\n", result).strip()


def split_text_into_chunks(text: str, limit: int) -> list[str]:
    """Разбивает текст на части, не превышающие лимит."""
    if not text:
        return []
    parts = []
    while len(text) > limit:
        split_idx = text.rfind('\n', 0, limit)
        if split_idx == -1:
            split_idx = text.rfind(' ', 0, limit)
        if split_idx == -1:
            split_idx = limit
        
        parts.append(text[:split_idx].strip())
        text = text[split_idx:].strip()
    
    if text:
        parts.append(text)
    return parts


class _PlainTextParser(HTMLParser):
    """Извлекает видимый текст из Telegram HTML (после разбора entities)."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []

    def handle_data(self, data):
        self.parts.append(data)


def telegram_html_visible_text(text: str) -> str:
    """Возвращает видимый текст HTML-сообщения без тегов и с раскрытыми entity."""
    if not text:
        return ""
    parser = _PlainTextParser()
    try:
        parser.feed(text)
        parser.close()
        return "".join(parser.parts)
    except Exception:
        return unescape(re.sub(r"<[^>]+>", "", text))


def visible_text_length(text: str) -> int:
    """
    Лимиты Telegram (caption 1024, текст 4096) считаются после разбора entities
    в UTF-16 code units. Для безопасности считаем именно так: эмодзи = 2.
    """
    plain = telegram_html_visible_text(text)
    return len(plain.encode("utf-16-le")) // 2


def to_rich_html(text: str) -> str:
    """
    Переводит Telegram HTML в разметку rich-сообщения (sendRichMessage).

    В rich HTML обычный перевод строки — незначимый пробел, поэтому вне
    <pre>/<code> заменяем его на <br>. Остальные теги Telegram совместимы.
    """
    if not text:
        return ""
    parts = re.split(r"(<[^>]+>)", text)
    out: list[str] = []
    literal_depth = 0
    for part in parts:
        if not part:
            continue
        if part.startswith("<") and part.endswith(">"):
            tag = part.lower()
            out.append(part)
            if tag in ("<pre>", "<code>"):
                literal_depth += 1
            elif tag in ("</pre>", "</code>"):
                literal_depth = max(0, literal_depth - 1)
        elif literal_depth:
            out.append(part)
        else:
            out.append(part.replace("\n", "<br>"))
    return "".join(out)


_TAG_SPLIT_RE = re.compile(r"(<[^>]+>)")
_OPEN_TAG_RE = re.compile(r"^<\s*([a-zA-Z][\w-]*)(\s[^>]*)?>$")


def _utf16_units(ch: str) -> int:
    return 2 if ord(ch) > 0xFFFF else 1


def split_html_by_visible_len(text: str, limit: int) -> tuple[str, str]:
    """
    Делит HTML на две части так, чтобы видимый текст первой был <= limit
    (в UTF-16 code units) и теги форматирования остались корректными.
    Старается резать по переводу строки/пробелу.
    """
    if not text:
        return "", ""
    if visible_text_length(text) <= limit:
        return text, ""

    units = 0
    i = 0
    n = len(text)
    stack: list[tuple[str, str]] = []
    last_break_pos = -1
    last_break_stack: list[tuple[str, str]] | None = None
    overflow = False

    while i < n:
        if text[i] == "<":
            j = text.find(">", i)
            if j != -1:
                tag = text[i:j + 1]
                low = tag.lower()
                if low.startswith("</"):
                    name = low[2:-1].strip().split()[0] if low[2:-1].strip() else ""
                    for k in range(len(stack) - 1, -1, -1):
                        if stack[k][0] == name:
                            del stack[k]
                            break
                elif not low.endswith("/>"):
                    m = _OPEN_TAG_RE.match(tag)
                    if m:
                        name = m.group(1).lower()
                        if name not in ("br", "hr", "img"):
                            stack.append((name, tag))
                i = j + 1
                continue

        ch = text[i]
        u = _utf16_units(ch)
        if units + u > limit:
            overflow = True
            break
        units += u
        i += 1
        if ch in " \n":
            last_break_pos = i
            last_break_stack = list(stack)

    if not overflow:
        return text, ""

    if last_break_pos > 0 and last_break_stack is not None:
        cut_pos = last_break_pos
        cut_stack = last_break_stack
    else:
        cut_pos = i
        cut_stack = list(stack)

    head = text[:cut_pos]
    tail = text[cut_pos:]
    for name, _open in reversed(cut_stack):
        head += f"</{name}>"
    reopen = "".join(open_tag for _name, open_tag in cut_stack)
    return head.strip(), (reopen + tail).strip()


def split_telegram_html_chunks(text: str, limit: int) -> list[str]:
    """Режет HTML на части, каждая из которых укладывается в видимый лимит."""
    parts: list[str] = []
    rest = text.strip() if text else ""
    while rest:
        head, tail = split_html_by_visible_len(rest, limit)
        if not tail:
            parts.append(head)
            break
        if not head:
            # Не смогли сдвинуться (не должно случаться) — режем сырой текст.
            parts.extend(split_text_into_chunks(rest, limit))
            break
        parts.append(head)
        rest = tail
    return parts

async def get_target_channel(target_id: int | None = None) -> TargetChannel | None:
    """Возвращает целевой канал по id, иначе первый активный."""
    async with SessionLocal() as session:
        if target_id:
            result = await session.execute(
                select(TargetChannel).where(TargetChannel.id == target_id, TargetChannel.enabled == True)
            )
            target = result.scalar_one_or_none()
            if target:
                return target
        result = await session.execute(
            select(TargetChannel).where(TargetChannel.enabled == True).order_by(TargetChannel.id).limit(1)
        )
        return result.scalar_one_or_none()


async def get_first_target_channel() -> TargetChannel | None:
    return await get_target_channel()

def build_inline_keyboard(buttons_json: list | None) -> InlineKeyboardMarkup | None:
    if not buttons_json:
        return None
    keyboard = []
    for btn in buttons_json:
        if isinstance(btn, dict) and "text" in btn and "url" in btn:
            keyboard.append([InlineKeyboardButton(text=btn["text"], url=btn["url"])])
    return InlineKeyboardMarkup(inline_keyboard=keyboard) if keyboard else None

async def send_separate_template(chat_id: int, template: Template):
    # Оставлена для обратной совместимости, но более не вызывается.
    # Все шаблоны теперь прикрепляются к главному сообщению поста (append/prepend),
    # чтобы публикация была одним сообщением без отдельных вложенных файлов.
    pass


RICH_MESSAGE_TEXT_LIMIT = 32768
RICH_MESSAGE_MEDIA_LIMIT = 50


async def send_rich_post(
    chat_id: int,
    text_html: str,
    media_items: list[tuple[str, bytes, str]],
    reply_markup: InlineKeyboardMarkup | None = None,
):
    """
    Отправляет пост одним rich-сообщением (Bot API 10.x sendRichMessage):
    медиа-блоки + форматированный текст до 32768 символов + кнопки.

    Нужен для случаев, когда обычный лимит подписи к медиа (1024) или текста
    (4096) не вмещает сообщение источника целиком, а также для альбомов
    с кнопками (у sendMediaGroup нет reply_markup).
    """
    tags: list[str] = []
    rich_media: list[InputRichMessageMedia] = []

    for idx, (mtype, data, ext) in enumerate(media_items):
        mid = f"m{idx}"
        file = BufferedInputFile(data, filename=f"media.{ext}")
        if mtype == "photo":
            rich_media.append(InputRichMessageMedia(id=mid, media=InputMediaPhoto(media=file)))
            tags.append(f'<img src="tg://photo?id={mid}"/>')
        elif mtype == "video":
            rich_media.append(InputRichMessageMedia(id=mid, media=InputMediaVideo(media=file)))
            tags.append(f'<video src="tg://video?id={mid}"></video>')
        elif mtype == "animation":
            rich_media.append(InputRichMessageMedia(id=mid, media=InputMediaAnimation(media=file)))
            tags.append(f'<video src="tg://video?id={mid}"></video>')
        elif mtype == "voice":
            rich_media.append(InputRichMessageMedia(id=mid, media=InputMediaVoiceNote(media=file)))
            tags.append(f'<audio src="tg://audio?id={mid}"></audio>')
        elif mtype == "audio":
            rich_media.append(InputRichMessageMedia(id=mid, media=InputMediaAudio(media=file)))
            tags.append(f'<audio src="tg://audio?id={mid}"></audio>')
        else:
            rich_media.append(InputRichMessageMedia(id=mid, media=InputMediaDocument(media=file)))
            tags.append(f'<tg-document src="tg://document?id={mid}"></tg-document>')

    html = "".join(tags) + (to_rich_html(text_html) if text_html else "")
    rich_message = InputRichMessage(html=html, media=rich_media or None)
    return await bot.send_rich_message(
        chat_id=chat_id,
        rich_message=rich_message,
        reply_markup=reply_markup,
    )

async def publish_post_to_channel(post_id: int, target_id: int | None = None) -> tuple[bool, str]:
    async with SessionLocal() as session:
        result = await session.execute(
            select(Post)
            .where(Post.id == post_id)
            .options(
                selectinload(Post.media),
                selectinload(Post.templates).selectinload(PostTemplate.template),
                selectinload(Post.source).selectinload(Source.templates).selectinload(SourceTemplate.template)
            )
        )
        post = result.scalar_one_or_none()

        if not post or post.status not in (PostStatus.NEW, PostStatus.APPROVED, PostStatus.SCHEDULED):
            return False, "Пост не найден или уже опубликован/удалён."

        target = None
        if target_id:
            target = await get_target_channel(target_id)
        if not target and post.source and post.source.target_channel_id:
            target = await get_target_channel(post.source.target_channel_id)
        if not target:
            target = await get_target_channel()
        if not target:
            return False, "В БД нет активного целевого канала."

        all_buttons = []
        if post.buttons_json:
            all_buttons.extend(post.buttons_json)

        base_text = post.edited_text or post.original_text or ""
        prepend_texts = []
        append_texts = []
        all_media_items = []
        
        for m in post.media:
            all_media_items.append({"key": m.minio_key, "type": m.media_type})

        def _merge_template(t, mode_override=None):
            """Сливает текст/медиа/кнопки шаблона в общие списки поста (одно сообщение)."""
            if not t: return
            mode = mode_override or t.attach_mode or "append"
            if t.text:
                if mode == "prepend": prepend_texts.append(t.text)
                else: append_texts.append(t.text)
            if t.media_json:
                for tm in t.media_json:
                    all_media_items.append({"key": tm["key"], "type": tm["type"]})
            if t.buttons_json:
                all_buttons.extend(t.buttons_json)

        if hasattr(post, 'templates') and post.templates:
            for pt in post.templates:
                t = pt.template
                _merge_template(t, pt.mode or t.attach_mode)

        if post.source and post.source.templates:
            for st in post.source.templates:
                _merge_template(st.template)

        reply_markup = build_inline_keyboard(all_buttons)

        parts = []
        if prepend_texts: parts.append("\n\n".join(prepend_texts))
        if base_text: parts.append(base_text)
        if append_texts: parts.append("\n\n".join(append_texts))
        final_text = "\n\n".join(parts)
        # Редактор и ИИ выдают HTML с <p>/<div> — Telegram понимает только
        # ограниченное подмножество тегов. Нормализуем перед отправкой.
        final_text = to_telegram_html(final_text)

        visible_len = visible_text_length(final_text)
        prepared_media: list[tuple[str, bytes, str]] = []
        for item in all_media_items:
            data = load_media_bytes(item["key"])
            ext = item["key"].rsplit(".", 1)[-1].lower()
            prepared_media.append((item["type"], data, ext))

        try:
            sent_messages = []

            if not prepared_media:
                if not final_text:
                    return False, "Пост пуст (нет ни текста, ни медиа)."
                if visible_len <= 4096:
                    sent = await bot.send_message(
                        chat_id=target.telegram_id, text=final_text, reply_markup=reply_markup
                    )
                    sent_messages.append(sent)
                elif visible_len <= RICH_MESSAGE_TEXT_LIMIT:
                    # Длинный текст (например, с шаблоном) — одним rich-сообщением.
                    sent = await send_rich_post(
                        chat_id=target.telegram_id, text_html=final_text,
                        media_items=[], reply_markup=reply_markup,
                    )
                    sent_messages.append(sent)
                else:
                    text_parts = split_telegram_html_chunks(final_text, 4096)
                    for i, part in enumerate(text_parts):
                        rm = reply_markup if i == len(text_parts) - 1 else None
                        sent = await bot.send_message(chat_id=target.telegram_id, text=part, reply_markup=rm)
                        sent_messages.append(sent)
            else:
                # Одно сообщение источника = одно сообщение в целевом канале.
                # Если видимый caption не влезает в лимит 1024 или в альбоме есть
                # кнопки (sendMediaGroup не умеет reply_markup) — шлём rich-сообщение
                # с медиа-блоками и полным текстом (до 32768 символов).
                use_rich = (
                    visible_len > 1024
                    or (len(prepared_media) > 1 and reply_markup is not None)
                ) and (
                    visible_len <= RICH_MESSAGE_TEXT_LIMIT
                    and len(prepared_media) <= RICH_MESSAGE_MEDIA_LIMIT
                )

                if use_rich:
                    try:
                        sent = await send_rich_post(
                            chat_id=target.telegram_id, text_html=final_text,
                            media_items=prepared_media, reply_markup=reply_markup,
                        )
                        sent_messages.append(sent)
                    except TelegramBadRequest as e:
                        log.warning(
                            "sendRichMessage не сработал для поста id=%s (%s) — откатываюсь на обычную отправку",
                            post_id, e,
                        )
                        use_rich = False

                if not use_rich:
                    caption_text = final_text
                    remaining_text = ""
                    if visible_len > 1024:
                        caption_text, remaining_text = split_html_by_visible_len(final_text, 1024)

                    media_list = []
                    for i, item in enumerate(all_media_items):
                        mtype, data, ext = prepared_media[i]
                        file = BufferedInputFile(data, filename=f"media.{ext}")
                        # Передаем caption только для первого элемента
                        caption = caption_text if i == 0 else None
                        if mtype == "photo":
                            media_list.append(InputMediaPhoto(media=file, caption=caption))
                        elif mtype == "video":
                            media_list.append(InputMediaVideo(media=file, caption=caption))
                        else:
                            media_list.append(InputMediaDocument(media=file, caption=caption))

                    if len(media_list) == 1:
                        mtype = all_media_items[0]["type"]
                        if mtype == "photo":
                            sent = await bot.send_photo(chat_id=target.telegram_id, photo=media_list[0].media, caption=caption_text, reply_markup=reply_markup)
                        elif mtype == "video":
                            sent = await bot.send_video(chat_id=target.telegram_id, video=media_list[0].media, caption=caption_text, reply_markup=reply_markup)
                        elif mtype == "animation":
                            sent = await bot.send_animation(chat_id=target.telegram_id, animation=media_list[0].media, caption=caption_text, reply_markup=reply_markup)
                        elif mtype == "voice":
                            sent = await bot.send_voice(chat_id=target.telegram_id, voice=media_list[0].media, caption=caption_text, reply_markup=reply_markup)
                        elif mtype == "audio":
                            sent = await bot.send_audio(chat_id=target.telegram_id, audio=media_list[0].media, caption=caption_text, reply_markup=reply_markup)
                        else:
                            sent = await bot.send_document(chat_id=target.telegram_id, document=media_list[0].media, caption=caption_text, reply_markup=reply_markup)
                        sent_messages.append(sent)
                    else:
                        sent = await bot.send_media_group(chat_id=target.telegram_id, media=media_list)
                        if isinstance(sent, list):
                            sent_messages.extend(sent)
                        else:
                            sent_messages.append(sent)

                        if reply_markup:
                            kb_msg = await bot.send_message(chat_id=target.telegram_id, text="👇", reply_markup=reply_markup, reply_to_message_id=sent_messages[0].message_id)
                            sent_messages.append(kb_msg)

                    if remaining_text:
                        text_parts = split_telegram_html_chunks(remaining_text, 4096)
                        for part in text_parts:
                            sent_msg = await bot.send_message(chat_id=target.telegram_id, text=part)
                            sent_messages.append(sent_msg)

            post.status = PostStatus.PUBLISHED
            post.published_at = datetime.now(timezone.utc).replace(tzinfo=None)
            post.target_channel_id = target.id
            post.published_message_id = sent_messages[0].message_id if sent_messages else None

            await session.commit()

            for m in post.media:
                mark_media_published(m.minio_key)

            return True, ""
        except Exception as e:
            log.exception("Ошибка публикации поста id=%s", post_id)
            return False, str(e)