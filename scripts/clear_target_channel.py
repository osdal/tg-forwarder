"""Скрипт для полной очистки целевого канала от всех сообщений."""

import asyncio
import logging
from sqlalchemy import select
from telethon import TelegramClient
from telethon.sessions import StringSession
from telethon.tl.types import PeerChannel, Channel
from telethon.errors import ChatAdminRequiredError, MessageDeleteForbiddenError

from shared.config import get_settings
from shared.db import SessionLocal
from shared.models import TargetChannel

log = logging.getLogger("clear_channel")


async def clear_target_channel() -> tuple[bool, str]:
    settings = get_settings()
    
    async with SessionLocal() as session:
        result = await session.execute(select(TargetChannel).where(TargetChannel.enabled == True))
        target = result.scalar_one_or_none()
        if not target:
            return False, "Нет активного целевого канала в БД"
        channel_id = target.telegram_id
        channel_username = target.username
    
    client = TelegramClient(StringSession(settings.collector_session), settings.api_id, settings.api_hash)
    await client.connect()
    
    try:
        entity = None
        
        # 1. Пытаемся найти канал
        if channel_username:
            try:
                entity = await client.get_entity(channel_username)
                log.info(f"[CLEAR] Найдено по username '{channel_username}': {entity.title} (type={type(entity).__name__}, id={entity.id})")
            except Exception as e:
                log.warning(f"[CLEAR] Не удалось по username: {e}")

        if not entity:
            try:
                entity = await client.get_entity(PeerChannel(channel_id))
                log.info(f"[CLEAR] Найдено по ID {channel_id}: {entity.title}")
            except Exception as e:
                log.warning(f"[CLEAR] Не удалось по ID: {e}")

        if not entity:
            return False, "Канал не найден. Проверь, что аккаунт-сборщик — подписан на канал."

        log.info(f"[CLEAR] Начинаем удаление из канала: {entity.title}")
        
        # 2. Собираем и удаляем.
        # Служебные сообщения Telegram (создание канала, изменение фото и т.п.)
        # удалить нельзя — они не считаются «контентом» и не должны мешать проверке.
        message_ids: list[int] = []
        total_iterated = 0
        total_deleted = 0

        async for msg in client.iter_messages(entity, limit=None):
            total_iterated += 1
            if getattr(msg, "action", None) is not None:
                log.info(f"[CLEAR] Пропускаем служебное id={msg.id}: {type(msg.action).__name__}")
                continue
            message_ids.append(msg.id)
            if len(message_ids) >= 100:
                try:
                    await client.delete_messages(entity, message_ids, revoke=True)
                    # pts_count — это счётчик обновлений, а НЕ число удалённых сообщений.
                    total_deleted += len(message_ids)
                except ChatAdminRequiredError:
                    return False, (
                        f"Ошибка прав: аккаунт-сборщик не является администратором в канале "
                        f"'{entity.title}'. Добавьте его в админы с правом удалять сообщения."
                    )
                except MessageDeleteForbiddenError:
                    return False, "Telegram запрещает удаление этих сообщений."
                log.info(f"[CLEAR] Пачка: просмотрено={total_iterated}, удалено={total_deleted}")
                message_ids = []
                await asyncio.sleep(1)

        if message_ids:
            try:
                await client.delete_messages(entity, message_ids, revoke=True)
                total_deleted += len(message_ids)
            except ChatAdminRequiredError:
                return False, (
                    f"Ошибка прав: аккаунт-сборщик не является администратором в канале "
                    f"'{entity.title}'. Добавьте его в админы с правом удалять сообщения."
                )
            except MessageDeleteForbiddenError:
                return False, "Telegram запрещает удаление этих сообщений."
            log.info(f"[CLEAR] Финальная пачка: просмотрено={total_iterated}, удалено={total_deleted}")

        # 3. Проверяем остатки.
        # Telegram ещё пару секунд может отдавать удалённые сообщения из кэша,
        # а collector/bot за время очистки успевают опубликовать новое — поэтому
        # делаем несколько попыток и при необходимости добиваем остаток.
        async def remaining_ids() -> list[int]:
            ids: list[int] = []
            async for msg in client.iter_messages(entity, limit=20):
                if getattr(msg, "action", None) is not None:
                    log.info(f"[CLEAR] Остаток: служебное id={msg.id}: {type(msg.action).__name__}")
                    continue
                ids.append(msg.id)
            return ids

        leftover: list[int] = []
        for attempt in range(1, 5):
            await asyncio.sleep(3)
            leftover = await remaining_ids()
            log.info(f"[CLEAR] Проверка {attempt}/4: осталось={len(leftover)} ids={leftover[:10]}")
            if not leftover:
                break
            if attempt < 4:
                try:
                    await client.delete_messages(entity, leftover, revoke=True)
                    total_deleted += len(leftover)
                except Exception as e:
                    log.warning(f"[CLEAR] Не удалось добить остаток: {e}")

        if total_deleted == 0 and total_iterated > 0:
            return False, (
                f"Канал '{entity.title}' найден, но Telegram отказал в удалении. "
                "Проверьте права администратора у аккаунта-сборщика."
            )

        if leftover:
            return False, (
                f"Не удалось удалить {len(leftover)} сообщений: {leftover[:10]}. "
                "Проверьте права администратора и удалите их вручную."
            )

        return True, f"Канал '{entity.title}' очищен. Удалено сообщений: {total_deleted}"
        
    except Exception as e:
        log.exception("[CLEAR] Ошибка при очистке канала")
        return False, str(e)
    finally:
        await client.disconnect()