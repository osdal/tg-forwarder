"""FastAPI backend для веб-панели."""
import io
import os
import time
import uuid
import hmac
import hashlib
import jwt
import json
import logging
from datetime import datetime, timedelta, timezone

# Логи наших модулей должны попадать в stdout контейнера,
# иначе «смотри лог бэкенда» из clear_channel ничего не даёт.
logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logging.getLogger("clear_channel").setLevel(logging.INFO)
logging.getLogger("publisher").setLevel(logging.INFO)

from fastapi import FastAPI, HTTPException, File, Form, UploadFile, Depends, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import FileResponse, RedirectResponse, Response
from pydantic import BaseModel
from sqlalchemy import select, func, case, update, delete
from sqlalchemy.orm import selectinload
from telethon import TelegramClient
from telethon.sessions import StringSession
from telethon.tl.types import Channel

import aiohttp

from shared.config import get_settings, license_info, LicenseInfo, DEFAULT_PLANS, parse_license
from shared.licensing import sign_license
from shared.db import SessionLocal
from shared.models import Post, PostStatus, PostMedia, Template, PostTemplate, TemplateFolder, Source, SourceTemplate, MediaLibrary, MediaFolder, AppSettings, ClientLicense, TargetChannel, PartnerLanding, PartnerClick, AdCampaign, AdEvent, AdInstance, PointsLedger
from shared.publisher import publish_post_to_channel
from shared.minio_client import get_minio
from shared.ai_helper import translate_text, translate_html, rewrite_text, rewrite_html, generate_text, generate_html, generate_image, list_image_models
from shared.pipeline import apply_pipeline
from shared.text_utils import remove_links_html
from scripts.refetch_media import refetch_post_media
from scripts.clear_target_channel import clear_target_channel

settings = get_settings()
app = FastAPI(title="TG Forwarder Web API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])
security = HTTPBearer(auto_error=False)

def create_access_token(data: dict):
    to_encode = data.copy(); expire = datetime.now(timezone.utc) + timedelta(days=7)
    to_encode.update({"exp": expire}); return jwt.encode(to_encode, settings.jwt_secret, algorithm="HS256")

def get_current_admin(credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials: raise HTTPException(status_code=401, detail="Unauthorized")
    try:
        payload = jwt.decode(credentials.credentials, settings.jwt_secret, algorithms=["HS256"])
        if payload.get("sub") != str(settings.admin_telegram_id): raise HTTPException(status_code=403, detail="Forbidden")
        return payload
    except jwt.PyJWTError: raise HTTPException(status_code=401, detail="Invalid token")

def get_effective_license(x_view_as: str | None = None) -> LicenseInfo:
    if license_info.plan == "owner" and x_view_as in DEFAULT_PLANS:
        return LicenseInfo(f"Owner (View As {x_view_as})", datetime.now() + timedelta(days=1), x_view_as, DEFAULT_PLANS[x_view_as])
    return license_info

def get_current_owner(x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    if lic.plan != "owner":
        raise HTTPException(status_code=403, detail="Доступно только для владельца.")
    return True

def check_ai_enabled(lic: LicenseInfo):
    if not lic.get("ai_enabled"):
        raise HTTPException(status_code=403, detail="AI-функции недоступны в вашем тарифе.")

def check_image_gen(lic: LicenseInfo):
    if not lic.get("image_gen_enabled"):
        raise HTTPException(status_code=403, detail="Генерация картинок недоступна в вашем тарифе.")

# --- НАСТРОЙКИ И КЛЮЧ GEMINI ---
class GeminiKeyUpdate(BaseModel):
    api_key: str

class GeminiTestRequest(BaseModel):
    api_key: str

@app.get("/api/settings")
async def get_settings_api(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        return {"gemini_api_key": s.gemini_api_key if s else ""}

@app.post("/api/settings/gemini")
async def save_gemini_key(data: GeminiKeyUpdate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        if not s:
            s = AppSettings(id=1, gemini_api_key=data.api_key)
            session.add(s)
        else:
            s.gemini_api_key = data.api_key
        await session.commit()
    return {"status": "ok"}

@app.post("/api/settings/gemini/test")
async def test_gemini_key(data: GeminiTestRequest, _=Depends(get_current_admin)):
    try:
        res = translate_text("Hello, world!", api_key=data.api_key)
        return {"status": "ok", "message": f"Ключ работает. Тестовый перевод: {res}"}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

# --- ANALYTICS (UMAMI) ---
class UmamiSettings(BaseModel):
    website_id: str
    url: str = "https://plausibl.duckdns.org"

@app.get("/api/analytics/umami")
async def get_umami_settings(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        if not s:
            return {"umami_website_id": "", "umami_url": "https://plausibl.duckdns.org"}
        return {"umami_website_id": s.umami_website_id or "", "umami_url": s.umami_url or "https://plausibl.duckdns.org"}

@app.post("/api/analytics/umami")
async def save_umami_settings(data: UmamiSettings, _=Depends(get_current_admin)):
    if not data.website_id:
        raise HTTPException(status_code=400, detail="Website ID обязателен")
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        if not s:
            s = AppSettings(id=1, umami_website_id=data.website_id, umami_url=data.url)
            session.add(s)
        else:
            s.umami_website_id = data.website_id
            s.umami_url = data.url
        await session.commit()
    return {"status": "ok"}

# --- ЦЕПОЧКИ (PIPELINE) ---
class PipelineUpdate(BaseModel):
    steps: list

@app.patch("/api/sources/{source_id}/pipeline")
async def update_source_pipeline(source_id: int, data: PipelineUpdate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        source = (await session.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
        if not source: raise HTTPException(status_code=404, detail="Источник не найден")
        source.pipeline_json = json.dumps(data.steps)
        await session.commit()
    return {"status": "ok"}

@app.post("/api/posts/{post_id}/run-pipeline")
async def run_post_pipeline(post_id: int, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id).options(selectinload(Post.source), selectinload(Post.media), selectinload(Post.templates)))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404, detail="Пост не найден")
        
        app_settings = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        gemini_key = app_settings.gemini_api_key if app_settings else None
        
        source = post.source
        if not source:
            raise HTTPException(
                status_code=400,
                detail="У ручного поста нет источника. Цепочку можно настроить только для источника: «Источники» → «🧠 Цепочка»."
            )
        if not source.pipeline_json:
            raise HTTPException(
                status_code=400,
                detail=f"У источника «{source.title}» цепочка не настроена."
            )
        current_text = post.edited_text or post.original_text or ""
        
        new_text, new_media, new_templates, skip_publish = apply_pipeline(
            current_text, 
            source.pipeline_json, 
            api_key=gemini_key, 
            ai_enabled=lic.get("ai_enabled", False)
        )
        
        post.edited_text = new_text
        post.pipeline_applied = True
        post.skip_publish = skip_publish
        
        start_order = len(post.media)
        for i, m in enumerate(new_media):
            session.add(PostMedia(post_id=post.id, minio_key=m["key"], media_type=m["type"], order=start_order + i, is_user_added=True))

        attached = []
        if new_templates:
            wanted_ids = [t["template_id"] for t in new_templates]
            valid_ids = set((await session.execute(
                select(Template.id).where(Template.id.in_(wanted_ids))
            )).scalars().all())
            existing_ids = {pt.template_id for pt in (post.templates or [])}
            position = len(post.templates or [])
            for item in new_templates:
                tid = item["template_id"]
                if tid not in valid_ids:
                    continue
                if tid in existing_ids:
                    continue
                session.add(PostTemplate(post_id=post.id, template_id=tid, position=position, mode=item["mode"]))
                existing_ids.add(tid)
                attached.append(tid)
                position += 1

        await session.commit()
        return {"status": "ok", "templates": attached, "skip_publish": skip_publish}

class SkipPublishUpdate(BaseModel):
    skip_publish: bool

@app.patch("/api/posts/{post_id}/skip-publish")
async def set_skip_publish(post_id: int, data: SkipPublishUpdate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404, detail="Пост не найден")
        post.skip_publish = data.skip_publish
        await session.commit()
        return {"status": "ok", "skip_publish": post.skip_publish}

# --- УПРАВЛЕНИЕ ЛИЦЕНЗИЯМИ (ТОЛЬКО ДЛЯ OWNER) ---
class LicenseCreate(BaseModel):
    client_name: str
    plan: str
    days: int

@app.get("/api/admin/download-latest")
async def download_latest(_=Depends(get_current_owner)):
    file_path = "/app/landing/latest.zip"
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Архив ещё не собран.")
    return FileResponse(path=file_path, filename="tg-forwarder.zip", media_type="application/zip")

@app.get("/api/admin/licenses")
async def get_licenses(_=Depends(get_current_owner)):
    async with SessionLocal() as session:
        result = await session.execute(select(ClientLicense).order_by(ClientLicense.id.desc()))
        return [{"id": l.id, "client_name": l.client_name, "plan": l.plan, "expires_at": l.expires_at.isoformat(), "is_active": l.is_active, "license_key": l.license_key} for l in result.scalars().all()]

@app.post("/api/admin/licenses")
async def create_license(data: LicenseCreate, _=Depends(get_current_owner)):
    if data.plan not in DEFAULT_PLANS or data.plan == "owner":
        raise HTTPException(status_code=400, detail="Неверный тариф.")
    try:
        lic_key, expires = sign_license(data.client_name, data.plan, data.days)
        async with SessionLocal() as session:
            l = ClientLicense(client_name=data.client_name, license_key=lic_key, plan=data.plan, expires_at=expires)
            session.add(l); await session.commit()
            return {"status": "ok", "license_key": lic_key}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@app.patch("/api/admin/licenses/{lic_id}/toggle")
async def toggle_license(lic_id: int, _=Depends(get_current_owner)):
    async with SessionLocal() as session:
        l = (await session.execute(select(ClientLicense).where(ClientLicense.id == lic_id))).scalar_one_or_none()
        if not l: raise HTTPException(status_code=404)
        l.is_active = not l.is_active; await session.commit()
        return {"status": "ok", "is_active": l.is_active}

@app.delete("/api/admin/licenses/{lic_id}")
async def delete_license(lic_id: int, _=Depends(get_current_owner)):
    async with SessionLocal() as session:
        l = (await session.execute(select(ClientLicense).where(ClientLicense.id == lic_id))).scalar_one_or_none()
        if not l: raise HTTPException(status_code=404)
        await session.delete(l); await session.commit()
        return {"status": "ok"}

# --- РЕКЛАМНЫЕ БАННЕРЫ И БОНУСНЫЕ БАЛЛЫ ---
AD_POINT_VALUE_USD = 0.10
AD_POINTS_DAILY_CAP = 10.0
AD_POINTS_TTL_DAYS = 90
AD_MAX_DISCOUNT_PCT = 25
AD_PIXEL_GIF = (
    b"GIF89a\x01\x00\x01\x00\x80\x00\x00\x00\x00\x00\xff\xff\xff!\xf9\x04\x01\x00"
    b"\x00\x00\x00,\x00\x00\x00\x00\x01\x00\x01\x00\x00\x02\x02D\x01\x00;"
)
AD_PLAN_ORDER = ["free", "starter", "pro", "business"]


def _ad_secret() -> bytes:
    return (settings.jwt_secret or "ad-secret").encode()


def _ad_sig(*parts) -> str:
    msg = "|".join(str(p) for p in parts).encode()
    return hmac.new(_ad_secret(), msg, hashlib.sha256).hexdigest()[:32]


def _ad_base(request: Request | None = None) -> str:
    if settings.public_base_url:
        return settings.public_base_url.rstrip("/")
    if request is not None:
        return _public_base_url(request)
    return ""


def _ad_parse_dt(value):
    if not value:
        return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", ""))
    except Exception:
        return None


def _ad_plans(value) -> list[str]:
    if isinstance(value, (list, tuple, set)):
        return [str(p).strip().lower() for p in value if str(p).strip()]
    return [p.strip().lower() for p in str(value or "").split(",") if p.strip()]


def _ad_points_info(balance: float) -> dict:
    return {
        "balance": round(balance, 2),
        "value_usd": round(balance * AD_POINT_VALUE_USD, 2),
        "point_value_usd": AD_POINT_VALUE_USD,
        "daily_cap": AD_POINTS_DAILY_CAP,
        "ttl_days": AD_POINTS_TTL_DAYS,
        "max_discount_pct": AD_MAX_DISCOUNT_PCT,
    }


async def _ad_instance_id(session) -> str:
    s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
    if not s:
        s = AppSettings(id=1, instance_id=str(uuid.uuid4()))
        session.add(s)
        await session.commit()
        return s.instance_id
    if not s.instance_id:
        s.instance_id = str(uuid.uuid4())
        await session.commit()
    return s.instance_id


async def _ad_points_balance(session, instance_id: str) -> float:
    since = datetime.utcnow() - timedelta(days=AD_POINTS_TTL_DAYS)
    total = await session.scalar(
        select(func.coalesce(func.sum(PointsLedger.delta), 0)).where(
            PointsLedger.instance_id == instance_id,
            PointsLedger.created_at >= since,
        )
    )
    return float(total or 0)


async def _ad_pick_campaign(session, plan: str):
    now = datetime.utcnow()
    rows = (await session.execute(
        select(AdCampaign).where(AdCampaign.is_active == True).order_by(AdCampaign.id.desc())
    )).scalars().all()
    for c in rows:
        if c.starts_at and c.starts_at > now:
            continue
        if c.ends_at and c.ends_at < now:
            continue
        if plan not in _ad_plans(c.audience_plans):
            continue
        if c.max_clicks_total and c.max_clicks_total > 0 and (c.clicks_count or 0) >= c.max_clicks_total:
            continue
        return c
    return None


def _ad_campaign_payload(c, instance_id: str, base: str) -> dict:
    click_token = _ad_sig("click", c.id, instance_id)
    imp_token = _ad_sig("imp", c.id, instance_id)
    return {
        "id": c.id,
        "title": c.title,
        "subtitle": c.subtitle,
        "image_url": c.image_url,
        "cta_text": c.cta_text or "Перейти",
        "bg_color": c.bg_color or "#1d4ed8",
        "text_color": c.text_color or "#ffffff",
        "points_per_click": float(c.points_per_click or 0),
        "click_url": f"{base}/a/{c.id}?i={instance_id}&t={click_token}",
        "impression_url": f"{base}/i/{c.id}?i={instance_id}&t={imp_token}",
    }


def _ad_campaign_admin_dict(c, stats: dict | None = None) -> dict:
    st = stats or {}
    return {
        "id": c.id, "name": c.name, "title": c.title, "subtitle": c.subtitle,
        "image_url": c.image_url, "cta_text": c.cta_text, "target_url": c.target_url,
        "bg_color": c.bg_color, "text_color": c.text_color,
        "audience_plans": _ad_plans(c.audience_plans),
        "points_per_click": c.points_per_click, "cpc_usd": c.cpc_usd,
        "max_clicks_per_day": c.max_clicks_per_day, "max_clicks_total": c.max_clicks_total,
        "impressions_count": c.impressions_count or 0, "clicks_count": c.clicks_count or 0,
        "is_active": bool(c.is_active),
        "starts_at": c.starts_at.isoformat() if c.starts_at else None,
        "ends_at": c.ends_at.isoformat() if c.ends_at else None,
        "created_at": c.created_at.isoformat() if c.created_at else None,
        "impressions_unique": st.get("impressions_unique", 0),
        "clicks_unique": st.get("clicks_unique", 0),
        "ctr": st.get("ctr", 0),
        "points_awarded": st.get("points_awarded", 0),
        "cost_usd": st.get("cost_usd", 0),
    }


class AdCampaignIn(BaseModel):
    name: str = ""
    title: str
    subtitle: str | None = None
    image_url: str | None = None
    cta_text: str = "Перейти"
    target_url: str
    bg_color: str = "#1d4ed8"
    text_color: str = "#ffffff"
    audience_plans: list[str] = ["free", "starter", "pro"]
    points_per_click: float = 0.5
    cpc_usd: float = 0.10
    max_clicks_per_day: int = 2
    max_clicks_total: int = 0
    is_active: bool = False
    starts_at: str | None = None
    ends_at: str | None = None


class AdCampaignUpdate(BaseModel):
    name: str | None = None
    title: str | None = None
    subtitle: str | None = None
    image_url: str | None = None
    cta_text: str | None = None
    target_url: str | None = None
    bg_color: str | None = None
    text_color: str | None = None
    audience_plans: list[str] | None = None
    points_per_click: float | None = None
    cpc_usd: float | None = None
    max_clicks_per_day: int | None = None
    max_clicks_total: int | None = None
    is_active: bool | None = None
    starts_at: str | None = None
    ends_at: str | None = None


class AdManualPoints(BaseModel):
    instance_id: str
    delta: float
    note: str | None = None


def _ad_validate(data: AdCampaignIn | AdCampaignUpdate):
    target = getattr(data, "target_url", None)
    if target is not None:
        target = target.strip()
        if not target.startswith(("http://", "https://")):
            raise HTTPException(status_code=400, detail="Ссылка баннера должна начинаться с http:// или https://")
    plans = getattr(data, "audience_plans", None)
    if plans is not None:
        bad = [p for p in plans if p not in DEFAULT_PLANS]
        if bad:
            raise HTTPException(status_code=400, detail=f"Неизвестные тарифы: {', '.join(bad)}")


@app.post("/api/admin/ads/upload")
async def upload_ad_image(request: Request, file: UploadFile = File(...), _=Depends(get_current_owner)):
    ext, media_type, _ctype = _detect_upload_type(file.filename, file.content_type)
    if media_type != "photo":
        raise HTTPException(status_code=400, detail="Для баннера нужна картинка (jpg/png/webp/gif).")
    key = f"ads/{uuid.uuid4().hex[:10]}.{ext}"
    _save_upload(file, key)
    return {"url": f"{_ad_base(request)}/media/{key}", "key": key}


@app.get("/api/admin/ads")
async def list_ad_campaigns(_=Depends(get_current_owner)):
    async with SessionLocal() as session:
        rows = (await session.execute(select(AdCampaign).order_by(AdCampaign.id.desc()))).scalars().all()
        stats = {}
        events = (await session.execute(
            select(
                AdEvent.campaign_id,
                AdEvent.event_type,
                func.count(AdEvent.id),
                func.count(func.distinct(AdEvent.instance_id)),
                func.coalesce(func.sum(AdEvent.points), 0),
                func.coalesce(func.sum(AdEvent.cost_usd), 0),
            ).group_by(AdEvent.campaign_id, AdEvent.event_type)
        )).all()
        for camp_id, etype, cnt, uniq, pts, cost in events:
            d = stats.setdefault(camp_id, {"impressions_unique": 0, "clicks_unique": 0, "points_awarded": 0, "cost_usd": 0})
            if etype == "impression":
                d["impressions_unique"] = uniq
            elif etype == "click":
                d["clicks_unique"] = uniq
                d["points_awarded"] = round(float(pts or 0), 2)
                d["cost_usd"] = round(float(cost or 0), 2)
        for d in stats.values():
            imp = d["impressions_unique"] or 0
            d["ctr"] = round((d["clicks_unique"] / imp) * 100, 1) if imp else 0
        return [_ad_campaign_admin_dict(c, stats.get(c.id)) for c in rows]


@app.post("/api/admin/ads")
async def create_ad_campaign(data: AdCampaignIn, _=Depends(get_current_owner)):
    _ad_validate(data)
    async with SessionLocal() as session:
        c = AdCampaign(
            name=(data.name or data.title)[:120], title=data.title[:200], subtitle=(data.subtitle or None),
            image_url=(data.image_url or None), cta_text=data.cta_text or "Перейти",
            target_url=data.target_url.strip(), bg_color=data.bg_color, text_color=data.text_color,
            audience_plans=",".join(_ad_plans(data.audience_plans)),
            points_per_click=max(0.0, float(data.points_per_click)),
            cpc_usd=max(0.0, float(data.cpc_usd)),
            max_clicks_per_day=max(1, int(data.max_clicks_per_day)),
            max_clicks_total=max(0, int(data.max_clicks_total)),
            is_active=bool(data.is_active),
            starts_at=_ad_parse_dt(data.starts_at), ends_at=_ad_parse_dt(data.ends_at),
        )
        session.add(c)
        await session.commit()
        await session.refresh(c)
        return _ad_campaign_admin_dict(c)


@app.patch("/api/admin/ads/{ad_id}")
async def update_ad_campaign(ad_id: int, data: AdCampaignUpdate, _=Depends(get_current_owner)):
    _ad_validate(data)
    async with SessionLocal() as session:
        c = (await session.execute(select(AdCampaign).where(AdCampaign.id == ad_id))).scalar_one_or_none()
        if not c:
            raise HTTPException(status_code=404)
        patch = data.model_dump(exclude_unset=True)
        if "audience_plans" in patch and patch["audience_plans"] is not None:
            patch["audience_plans"] = ",".join(_ad_plans(patch["audience_plans"]))
        for key in ("starts_at", "ends_at"):
            if key in patch:
                patch[key] = _ad_parse_dt(patch[key])
        for key in ("points_per_click", "cpc_usd"):
            if key in patch and patch[key] is not None:
                patch[key] = max(0.0, float(patch[key]))
        for key in ("max_clicks_per_day", "max_clicks_total"):
            if key in patch and patch[key] is not None:
                patch[key] = max(0, int(patch[key]))
        for key, value in patch.items():
            if key in ("audience_plans", "starts_at", "ends_at"):
                setattr(c, key, value)
            elif value is not None:
                setattr(c, key, value)
        await session.commit()
        await session.refresh(c)
        return _ad_campaign_admin_dict(c)


@app.delete("/api/admin/ads/{ad_id}")
async def delete_ad_campaign(ad_id: int, _=Depends(get_current_owner)):
    async with SessionLocal() as session:
        c = (await session.execute(select(AdCampaign).where(AdCampaign.id == ad_id))).scalar_one_or_none()
        if not c:
            raise HTTPException(status_code=404)
        await session.delete(c)
        await session.commit()
        return {"status": "ok"}


@app.get("/api/admin/ads/{ad_id}/stats")
async def ad_campaign_stats(ad_id: int, days: int = 30, _=Depends(get_current_owner)):
    days = max(1, min(int(days or 30), 365))
    since = datetime.utcnow() - timedelta(days=days)
    async with SessionLocal() as session:
        c = (await session.execute(select(AdCampaign).where(AdCampaign.id == ad_id))).scalar_one_or_none()
        if not c:
            raise HTTPException(status_code=404)
        rows = (await session.execute(
            select(
                func.date(AdEvent.created_at).label("day"),
                AdEvent.event_type,
                func.count(AdEvent.id),
                func.count(func.distinct(AdEvent.instance_id)),
                func.coalesce(func.sum(AdEvent.points), 0),
                func.coalesce(func.sum(AdEvent.cost_usd), 0),
            ).where(AdEvent.campaign_id == ad_id, AdEvent.created_at >= since)
            .group_by(func.date(AdEvent.created_at), AdEvent.event_type)
            .order_by(func.date(AdEvent.created_at))
        )).all()
        by_day = {}
        for day, etype, cnt, uniq, pts, cost in rows:
            d = by_day.setdefault(str(day), {"date": str(day), "impressions": 0, "clicks": 0, "points": 0, "cost_usd": 0})
            if etype == "impression":
                d["impressions"] = uniq
            elif etype == "click":
                d["clicks"] = uniq
                d["points"] = round(float(pts or 0), 2)
                d["cost_usd"] = round(float(cost or 0), 2)
        totals = {
            "impressions": await session.scalar(select(func.count(func.distinct(AdEvent.instance_id))).where(AdEvent.campaign_id == ad_id, AdEvent.event_type == "impression")) or 0,
            "clicks": await session.scalar(select(func.count(func.distinct(AdEvent.instance_id))).where(AdEvent.campaign_id == ad_id, AdEvent.event_type == "click")) or 0,
            "points": round(float(await session.scalar(select(func.coalesce(func.sum(AdEvent.points), 0)).where(AdEvent.campaign_id == ad_id)) or 0), 2),
            "cost_usd": round(float(await session.scalar(select(func.coalesce(func.sum(AdEvent.cost_usd), 0)).where(AdEvent.campaign_id == ad_id)) or 0), 2),
        }
        return {"campaign": _ad_campaign_admin_dict(c), "days": days, "by_day": list(by_day.values()), "totals": totals}


@app.get("/api/admin/points")
async def list_points(q: str = "", _=Depends(get_current_owner)):
    """Сводка баллов по инстансам (для аудита и ручных корректировок)."""
    since = datetime.utcnow() - timedelta(days=AD_POINTS_TTL_DAYS)
    async with SessionLocal() as session:
        query = (
            select(
                PointsLedger.instance_id,
                func.coalesce(func.sum(PointsLedger.delta), 0).label("balance"),
                func.max(PointsLedger.created_at).label("last_at"),
            ).where(PointsLedger.created_at >= since)
            .group_by(PointsLedger.instance_id)
            .order_by(func.max(PointsLedger.created_at).desc())
            .limit(200)
        )
        if q:
            query = query.where(PointsLedger.instance_id.ilike(f"%{q}%"))
        rows = (await session.execute(query)).all()
        plans = {}
        if rows:
            iids = [r[0] for r in rows]
            for iid, plan in (await session.execute(select(AdInstance.instance_id, AdInstance.plan).where(AdInstance.instance_id.in_(iids)))).all():
                plans[iid] = plan
        return [{
            "instance_id": iid,
            "plan": plans.get(iid),
            "balance": round(float(balance or 0), 2),
            "value_usd": round(float(balance or 0) * AD_POINT_VALUE_USD, 2),
            "last_at": last_at.isoformat() if last_at else None,
        } for iid, balance, last_at in rows]


@app.post("/api/admin/points")
async def adjust_points(data: AdManualPoints, _=Depends(get_current_owner)):
    if not data.instance_id.strip() or not data.delta:
        raise HTTPException(status_code=400, detail="Укажите инстанс и ненулевую сумму баллов.")
    async with SessionLocal() as session:
        session.add(PointsLedger(
            instance_id=data.instance_id.strip()[:64],
            delta=float(data.delta),
            reason="manual",
            note=(data.note or "")[:500] or None,
        ))
        await session.commit()
        return {"status": "ok"}


@app.get("/api/v1/banner")
async def ad_banner_public(request: Request, instance: str, license: str):
    """Публичный эндпоинт баннерной сети: панель клиента запрашивает активный баннер и баланс баллов."""
    lic = parse_license(license)
    if not lic or not lic.is_valid():
        raise HTTPException(status_code=401, detail="Лицензия недействительна или истекла.")
    instance = (instance or "").strip()[:64]
    if not instance:
        raise HTTPException(status_code=400, detail="Не указан instance_id.")
    plan = lic.plan
    base = _ad_base(request)
    async with SessionLocal() as session:
        inst = (await session.execute(select(AdInstance).where(AdInstance.instance_id == instance))).scalar_one_or_none()
        if inst:
            inst.plan = plan
            inst.last_seen = datetime.utcnow()
        else:
            session.add(AdInstance(instance_id=instance, plan=plan))
        await session.commit()

        if plan in ("owner", "business"):
            return {
                "campaign": None,
                "points": None,
                "plan": plan,
                "mode": "network",
                "server_time": datetime.utcnow().isoformat(),
            }

        campaign = await _ad_pick_campaign(session, plan)
        balance = await _ad_points_balance(session, instance)
        return {
            "campaign": _ad_campaign_payload(campaign, instance, base) if campaign else None,
            "points": _ad_points_info(balance),
            "plan": plan,
            "mode": "network",
            "server_time": datetime.utcnow().isoformat(),
        }


@app.get("/a/{campaign_id}")
async def ad_click(campaign_id: int, request: Request, i: str = "", t: str = ""):
    """Трекинг клика: проверка подписи, дневной дедуп, начисление баллов и редирект."""
    if not i or t != _ad_sig("click", campaign_id, i):
        raise HTTPException(status_code=403, detail="Неверная ссылка клика.")
    async with SessionLocal() as session:
        c = (await session.execute(select(AdCampaign).where(AdCampaign.id == campaign_id))).scalar_one_or_none()
        if not c:
            raise HTTPException(status_code=404)
        target = (c.target_url or "").strip()
        if not target.startswith(("http://", "https://")):
            target = _ad_base(request)

        now = datetime.utcnow()
        day_start = datetime(now.year, now.month, now.day)
        already = await session.scalar(
            select(func.count(AdEvent.id)).where(
                AdEvent.campaign_id == campaign_id,
                AdEvent.instance_id == i,
                AdEvent.event_type == "click",
                AdEvent.created_at >= day_start,
            )
        )
        is_live = bool(c.is_active) and (not c.starts_at or c.starts_at <= now) and (not c.ends_at or c.ends_at >= now)
        if not already and is_live:
            points = float(c.points_per_click or 0)
            if points > 0:
                points_today = float(await session.scalar(
                    select(func.coalesce(func.sum(AdEvent.points), 0)).where(
                        AdEvent.instance_id == i,
                        AdEvent.event_type == "click",
                        AdEvent.created_at >= day_start,
                    )
                ) or 0)
                points = max(0.0, min(points, AD_POINTS_DAILY_CAP - points_today))
            session.add(AdEvent(
                campaign_id=campaign_id,
                instance_id=i,
                event_type="click",
                points=points,
                cost_usd=float(c.cpc_usd or 0),
                ip_hash=hashlib.sha256(_client_ip(request).encode()).hexdigest()[:16],
                user_agent=request.headers.get("user-agent"),
            ))
            if points > 0:
                session.add(PointsLedger(instance_id=i, campaign_id=campaign_id, delta=points, reason="click"))
            c.clicks_count = (c.clicks_count or 0) + 1
            await session.commit()
        return RedirectResponse(target, status_code=302)


@app.get("/i/{campaign_id}")
async def ad_impression(campaign_id: int, i: str = "", t: str = ""):
    """Пиксель показа: считаем уникальный показ (инстанс + баннер + сутки)."""
    if not i or t != _ad_sig("imp", campaign_id, i):
        raise HTTPException(status_code=403, detail="Неверная ссылка показа.")
    async with SessionLocal() as session:
        now = datetime.utcnow()
        day_start = datetime(now.year, now.month, now.day)
        c = (await session.execute(select(AdCampaign).where(AdCampaign.id == campaign_id))).scalar_one_or_none()
        already = await session.scalar(
            select(func.count(AdEvent.id)).where(
                AdEvent.campaign_id == campaign_id,
                AdEvent.instance_id == i,
                AdEvent.event_type == "impression",
                AdEvent.created_at >= day_start,
            )
        )
        if c and not already:
            session.add(AdEvent(campaign_id=campaign_id, instance_id=i, event_type="impression"))
            c.impressions_count = (c.impressions_count or 0) + 1
            await session.commit()
    return Response(content=AD_PIXEL_GIF, media_type="image/gif", headers={"Cache-Control": "no-store, max-age=0"})


@app.get("/api/ad/banner")
async def get_ad_banner(request: Request, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    """Баннер для панели: локальный режим (вендор) или запрос к серверу вендора с кэшем."""
    lic = get_effective_license(x_view_as)
    plan = lic.plan
    async with SessionLocal() as session:
        instance = await _ad_instance_id(session)
        if plan == "owner":
            return {"campaign": None, "points": None, "plan": plan, "mode": "owner"}
        base = _ad_base(request)
        vendor = (settings.vendor_api_url or "").strip().rstrip("/")
        if not vendor or vendor == base:
            campaign = await _ad_pick_campaign(session, plan) if plan in ("free", "starter", "pro") else None
            balance = await _ad_points_balance(session, instance)
            return {
                "campaign": _ad_campaign_payload(campaign, instance, base) if campaign else None,
                "points": _ad_points_info(balance) if plan in ("free", "starter", "pro") else None,
                "plan": plan,
                "mode": "local",
            }
        if not settings.license_key:
            return {"campaign": None, "points": None, "plan": plan, "mode": "remote", "error": "license_key_empty"}
        try:
            async with aiohttp.ClientSession() as cs:
                async with cs.get(
                    f"{vendor}/api/v1/banner",
                    params={"instance": instance, "license": settings.license_key},
                    timeout=aiohttp.ClientTimeout(total=6),
                ) as resp:
                    if resp.status != 200:
                        raise RuntimeError(f"vendor status {resp.status}")
                    data = await resp.json()
            s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
            if s:
                s.ad_banner_cache = json.dumps(data, ensure_ascii=False)
                s.ad_banner_cached_at = datetime.utcnow()
                await session.commit()
            data["mode"] = "remote"
            return data
        except Exception as exc:
            logging.getLogger("ads").warning("vendor banner fetch failed: %s", exc)
            s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
            if s and s.ad_banner_cache:
                try:
                    cached = json.loads(s.ad_banner_cache)
                    cached["mode"] = "remote"
                    cached["stale"] = True
                    return cached
                except Exception:
                    pass
            return {"campaign": None, "points": None, "plan": plan, "mode": "remote", "offline": True}

# --- ОСТАЛЬНЫЕ ЭНДПОИНТЫ ---
@app.get("/api/license/info")
async def get_license_info(x_view_as: str = Header(None), _=Depends(get_current_admin)):
    return get_effective_license(x_view_as).to_dict()

@app.get("/api/status")
async def get_status(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        naive_now = datetime.now(timezone.utc).replace(tzinfo=None)
        bot_online = False; collector_online = False
        if s:
            if s.bot_last_seen and (naive_now - s.bot_last_seen).total_seconds() < 30: bot_online = True
            if s.collector_last_seen and (naive_now - s.collector_last_seen).total_seconds() < 30: collector_online = True
        return {"bot_online": bot_online, "collector_online": collector_online}

class AITextRequest(BaseModel): text: str; word_count: int | None = None
class AIGenerateRequest(BaseModel): prompt: str; base_text: str | None = None
class AIImageRequest(BaseModel): prompt: str; post_id: int | None = None; width: int = 1024; height: int = 1024; model: str = "flux"; seed: int | None = None; nologo: bool = True; folder_id: int | None = None

@app.post("/api/ai/translate")
async def api_translate(data: AITextRequest, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    check_ai_enabled(lic)
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        key = s.gemini_api_key if s else None
    try: return {"result": translate_text(data.text, api_key=key)}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/ai/translate-formatted")
async def api_translate_formatted(data: AITextRequest, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    """Перевод с сохранением HTML-разметки (жирный, курсив, ссылки, абзацы)."""
    lic = get_effective_license(x_view_as)
    check_ai_enabled(lic)
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        key = s.gemini_api_key if s else None
    try: return {"result": translate_html(data.text, api_key=key)}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/ai/rewrite")
async def api_rewrite(data: AITextRequest, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    check_ai_enabled(lic)
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        key = s.gemini_api_key if s else None
    try: return {"result": rewrite_html(data.text, data.word_count, api_key=key)}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/ai/remove-links")
async def api_remove_links(data: AITextRequest, _=Depends(get_current_admin)):
    try: return {"result": remove_links_html(data.text)}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/ai/generate")
async def api_generate(data: AIGenerateRequest, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    check_ai_enabled(lic)
    async with SessionLocal() as session:
        s = (await session.execute(select(AppSettings).where(AppSettings.id == 1))).scalar_one_or_none()
        key = s.gemini_api_key if s else None
    try: return {"result": generate_html(data.base_text or "", data.prompt, api_key=key)}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/ai/image-models")
async def api_image_models(x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    check_image_gen(lic)
    try: return {"models": list_image_models()}
    except Exception as e: raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/ai/generate-image")
async def api_generate_image(data: AIImageRequest, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    check_image_gen(lic)
    try:
        image_bytes = generate_image(data.prompt, width=data.width, height=data.height, model=data.model, seed=data.seed, nologo=data.nologo)
    except Exception as e: raise HTTPException(status_code=500, detail=f"Ошибка генерации: {str(e)}")

    if not data.post_id:
        key = f"library/ai_{uuid.uuid4().hex[:8]}.jpg"
        get_minio().upload_bytes(key, image_bytes, content_type="image/jpeg", tags={"keep": "true"})
        async with SessionLocal() as session:
            m = MediaLibrary(minio_key=key, media_type="photo", original_name="ai_generated", folder_id=data.folder_id)
            session.add(m); await session.commit()
            return {"status": "ok", "media_id": m.id, "key": key}

    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == data.post_id).options(selectinload(Post.media)))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        minio_key = f"user/{data.post_id}_ai_{uuid.uuid4().hex[:6]}.jpg"
        get_minio().upload_bytes(minio_key, image_bytes, content_type="image/jpeg", tags={"keep": "true"})
        pm = PostMedia(post_id=post.id, minio_key=minio_key, media_type="photo", order=len(post.media), is_user_added=True)
        session.add(pm); await session.commit()
        return {"status": "ok", "media_id": pm.id, "minio_key": minio_key}

class TelegramAuthData(BaseModel):
    id: int; first_name: str | None = None; last_name: str | None = None; username: str | None = None; photo_url: str | None = None; auth_date: int; hash: str
class DevLoginData(BaseModel): password: str

@app.post("/api/auth/telegram")
async def telegram_auth(data: TelegramAuthData):
    data_dict = data.model_dump(exclude={"hash"}); data_dict = {k: str(v) for k, v in data_dict.items() if v is not None}
    data_check_string = "\n".join(f"{k}={v}" for k, v in sorted(data_dict.items()))
    secret_key = hashlib.sha256(settings.bot_token.encode()).digest()
    computed_hash = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
    if computed_hash != data.hash: raise HTTPException(status_code=401, detail="Invalid hash")
    if data.id != settings.admin_telegram_id: raise HTTPException(status_code=403, detail="Access denied")
    return {"token": create_access_token({"sub": str(data.id)})}

@app.post("/api/auth/dev")
async def dev_auth(data: DevLoginData):
    if data.password == settings.jwt_secret: return {"token": create_access_token({"sub": str(settings.admin_telegram_id)})}
    raise HTTPException(status_code=401, detail="Wrong password")

@app.get("/api/sources")
async def get_sources(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        result = await session.execute(select(Source).options(selectinload(Source.templates).selectinload(SourceTemplate.template)).order_by(Source.id))
        return [{"id": s.id, "telegram_id": s.telegram_id, "title": s.title, "username": s.username, "enabled": s.enabled, "auto_publish": s.auto_publish, "auto_template_id": s.auto_template_id, "pipeline_json": s.pipeline_json, "target_channel_id": s.target_channel_id, "templates": [{"id": st.template.id, "name": st.template.name} for st in s.templates]} for s in result.scalars().all()]

class SourceCreate(BaseModel): channel_input: str

@app.post("/api/sources")
async def add_source(data: SourceCreate, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    max_sources = lic.get("max_sources", 5)
    if max_sources != -1:
        async with SessionLocal() as session:
            count = await session.scalar(select(func.count(Source.id)))
            if count >= max_sources: raise HTTPException(status_code=403, detail=f"Достигнут лимит источников для тарифа '{lic.plan}' ({max_sources}).")
    
    clean_input = data.channel_input.strip(); is_numeric_id = False
    if clean_input.startswith('-100') and clean_input[1:].isdigit(): is_numeric_id = True; telegram_id = int(clean_input)
    elif clean_input.isdigit(): is_numeric_id = True; telegram_id = int(clean_input)

    if is_numeric_id:
        async with SessionLocal() as session:
            if (await session.execute(select(Source).where(Source.telegram_id == telegram_id))).scalar_one_or_none(): raise HTTPException(status_code=400, detail="ID уже добавлен")
            new_source = Source(telegram_id=telegram_id, title=f"Приватный {telegram_id}", username=f"private_{abs(telegram_id)}", enabled=True)
            session.add(new_source); await session.commit(); return {"status": "ok", "id": new_source.id}
    else:
        async with SessionLocal() as session:
            if (await session.execute(select(Source).where(Source.username == clean_input.replace('@', '')))).scalar_one_or_none(): raise HTTPException(status_code=400, detail="Уже добавлен")
        client = TelegramClient(StringSession(settings.collector_session), settings.api_id, settings.api_hash); await client.connect()
        try:
            entity = await client.get_entity(clean_input); from telethon.utils import get_peer_id
            from telethon.tl.functions.channels import JoinChannelRequest
            from telethon.errors import UserAlreadyParticipantError
            if isinstance(entity, Channel):
                try:
                    await client(JoinChannelRequest(entity))
                except UserAlreadyParticipantError:
                    pass
            telegram_id = get_peer_id(entity); title = entity.title; username = getattr(entity, 'username', None) or str(telegram_id)
            async with SessionLocal() as session:
                new_source = Source(telegram_id=telegram_id, title=title, username=username, enabled=True)
                session.add(new_source); await session.commit(); return {"status": "ok", "id": new_source.id}
        except Exception as e: raise HTTPException(status_code=400, detail=f"Ошибка: {str(e)}")
        finally: await client.disconnect()

@app.patch("/api/sources/{source_id}/toggle")
async def toggle_source(source_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        source = (await session.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
        if not source: raise HTTPException(status_code=404)
        source.enabled = not source.enabled; await session.commit(); return {"status": "ok", "enabled": source.enabled}

class AutoPublishUpdate(BaseModel): auto_publish: bool; auto_template_id: int | None = None

@app.patch("/api/sources/{source_id}/auto-publish")
async def update_auto_publish(source_id: int, data: AutoPublishUpdate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        source = (await session.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
        if not source: raise HTTPException(status_code=404)
        source.auto_publish = data.auto_publish; source.auto_template_id = data.auto_template_id
        await session.commit(); return {"status": "ok"}

@app.delete("/api/sources/{source_id}")
async def delete_source(source_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        source = (await session.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
        if not source: raise HTTPException(status_code=404)
        await session.delete(source); await session.commit(); return {"status": "ok"}

class SourceTargetUpdate(BaseModel):
    target_channel_id: int | None = None

@app.patch("/api/sources/{source_id}/target")
async def set_source_target(source_id: int, data: SourceTargetUpdate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        source = (await session.execute(select(Source).where(Source.id == source_id))).scalar_one_or_none()
        if not source: raise HTTPException(status_code=404)
        if data.target_channel_id:
            target = (await session.execute(select(TargetChannel).where(TargetChannel.id == data.target_channel_id))).scalar_one_or_none()
            if not target: raise HTTPException(status_code=404, detail="Целевой канал не найден")
        source.target_channel_id = data.target_channel_id
        await session.commit(); return {"status": "ok"}

# --- ЦЕЛЕВЫЕ КАНАЛЫ ---
class TargetCreate(BaseModel):
    channel_input: str

@app.get("/api/targets")
async def get_targets(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        rows = (await session.execute(select(TargetChannel).order_by(TargetChannel.id))).scalars().all()
        return [{"id": t.id, "telegram_id": t.telegram_id, "title": t.title, "username": t.username, "enabled": t.enabled} for t in rows]

@app.post("/api/targets")
async def add_target(data: TargetCreate, x_view_as: str = Header(None), _=Depends(get_current_admin)):
    lic = get_effective_license(x_view_as)
    max_targets = lic.get("max_target_channels", -1)
    if max_targets != -1:
        async with SessionLocal() as session:
            count = await session.scalar(select(func.count(TargetChannel.id)))
            if count >= max_targets:
                raise HTTPException(status_code=403, detail=f"Достигнут лимит целевых каналов для тарифа '{lic.plan}' ({max_targets}).")

    clean_input = data.channel_input.strip()
    if clean_input.startswith('-100') and clean_input[1:].isdigit():
        telegram_id = int(clean_input)
        async with SessionLocal() as session:
            if (await session.execute(select(TargetChannel).where(TargetChannel.telegram_id == telegram_id))).scalar_one_or_none():
                raise HTTPException(status_code=400, detail="Канал уже добавлен")
            target = TargetChannel(telegram_id=telegram_id, title=f"Канал {telegram_id}", username=f"private_{abs(telegram_id)}", enabled=True)
            session.add(target); await session.commit(); return {"status": "ok", "id": target.id}
    elif clean_input.isdigit():
        raise HTTPException(status_code=400, detail="Укажите @username канала или ID вида -100...")

    client = TelegramClient(StringSession(settings.collector_session), settings.api_id, settings.api_hash); await client.connect()
    try:
        entity = await client.get_entity(clean_input)
        from telethon.utils import get_peer_id
        telegram_id = get_peer_id(entity)
        title = getattr(entity, 'title', None) or clean_input
        username = getattr(entity, 'username', None) or f"private_{abs(telegram_id)}"
        async with SessionLocal() as session:
            if (await session.execute(select(TargetChannel).where(TargetChannel.telegram_id == telegram_id))).scalar_one_or_none():
                raise HTTPException(status_code=400, detail="Канал уже добавлен")
            target = TargetChannel(telegram_id=telegram_id, title=title, username=username, enabled=True)
            session.add(target); await session.commit(); return {"status": "ok", "id": target.id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Ошибка: {str(e)}")
    finally:
        await client.disconnect()

@app.patch("/api/targets/{target_id}/toggle")
async def toggle_target(target_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        target = (await session.execute(select(TargetChannel).where(TargetChannel.id == target_id))).scalar_one_or_none()
        if not target: raise HTTPException(status_code=404)
        target.enabled = not target.enabled; await session.commit(); return {"status": "ok", "enabled": target.enabled}

@app.delete("/api/targets/{target_id}")
async def delete_target(target_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        target = (await session.execute(select(TargetChannel).where(TargetChannel.id == target_id))).scalar_one_or_none()
        if not target: raise HTTPException(status_code=404)
        await session.execute(update(Source).where(Source.target_channel_id == target_id).values(target_channel_id=None))
        await session.execute(update(Post).where(Post.target_channel_id == target_id).values(target_channel_id=None))
        await session.delete(target); await session.commit(); return {"status": "ok"}

# --- ПАРТНЁРСКИЕ ЛЕНДИНГИ (РЕФЕРАЛЬНЫЕ ССЫЛКИ) ---
class PartnerLandingCreate(BaseModel):
    name: str
    url: str
    postback_url: str | None = None
    secret: str | None = None

class PartnerLandingUpdate(BaseModel):
    name: str | None = None
    url: str | None = None
    postback_url: str | None = None
    secret: str | None = None
    is_active: bool | None = None


def _public_base_url(request: Request) -> str:
    """Публичный базовый URL инстанса (учитывает reverse proxy)."""
    if settings.public_base_url:
        return settings.public_base_url.rstrip("/")
    proto = (request.headers.get("x-forwarded-proto") or request.url.scheme or "http").split(",")[0].strip()
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host}".rstrip("/")


def _tracking_url(request: Request, partner_id: int) -> str:
    """Ссылка вида https://<домен-инстанса>/r/<id>."""
    return f"{_public_base_url(request)}/r/{partner_id}"


def _client_ip(request: Request) -> str:
    """IP клиента с учётом reverse proxy (Caddy/nginx)."""
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first = forwarded.split(",")[0].strip()
        if first:
            return first
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    return request.client.host if request.client else "unknown"


def _validate_landing_url(url: str) -> str:
    url = (url or "").strip()
    if not url.lower().startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="URL лендинга должен начинаться с http:// или https://")
    return url


@app.get("/api/partners")
async def list_partners(request: Request, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        rows = (await session.execute(select(PartnerLanding).order_by(PartnerLanding.id))).scalars().all()
        return [{
            "id": p.id,
            "name": p.name,
            "url": p.url,
            "postback_url": p.postback_url,
            "secret": p.secret,
            "is_active": p.is_active,
            "tracking_url": _tracking_url(request, p.id),
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "clicks_count": await session.scalar(select(func.count(PartnerClick.id)).where(PartnerClick.landing_id == p.id)),
        } for p in rows]

@app.post("/api/partners")
async def create_partner(data: PartnerLandingCreate, request: Request, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        p = PartnerLanding(name=data.name, url=_validate_landing_url(data.url), postback_url=data.postback_url, secret=data.secret)
        session.add(p); await session.commit()
        return {"status": "ok", "id": p.id, "tracking_url": _tracking_url(request, p.id)}

@app.get("/api/partners/{partner_id}")
async def get_partner(partner_id: int, request: Request, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        p = (await session.execute(select(PartnerLanding).where(PartnerLanding.id == partner_id))).scalar_one_or_none()
        if not p: raise HTTPException(status_code=404, detail="Не найден")
        clicks = await session.scalar(select(func.count(PartnerClick.id)).where(PartnerClick.landing_id == partner_id))
        return {
            "id": p.id,
            "name": p.name,
            "url": p.url,
            "postback_url": p.postback_url,
            "secret": p.secret,
            "is_active": p.is_active,
            "tracking_url": _tracking_url(request, p.id),
            "created_at": p.created_at.isoformat() if p.created_at else None,
            "clicks_count": clicks,
        }

@app.get("/api/partners/{partner_id}/stats")
async def get_partner_stats(partner_id: int, request: Request, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        p = (await session.execute(select(PartnerLanding).where(PartnerLanding.id == partner_id))).scalar_one_or_none()
        if not p: raise HTTPException(status_code=404, detail="Не найден")

        total = await session.scalar(select(func.count(PartnerClick.id)).where(PartnerClick.landing_id == partner_id)) or 0
        unique = await session.scalar(
            select(func.count(func.distinct(PartnerClick.ip_hash))).where(
                PartnerClick.landing_id == partner_id, PartnerClick.ip_hash.isnot(None)
            )
        ) or 0
        first_click = await session.scalar(select(func.min(PartnerClick.created_at)).where(PartnerClick.landing_id == partner_id))
        last_click = await session.scalar(select(func.max(PartnerClick.created_at)).where(PartnerClick.landing_id == partner_id))

        async def group_by(col):
            cnt = func.count(PartnerClick.id).label("cnt")
            rows = (await session.execute(
                select(col, cnt).where(PartnerClick.landing_id == partner_id)
                .group_by(col).order_by(cnt.desc())
            )).all()
            return [{"value": r[0] if r[0] else "(не задано)", "count": r[1]} for r in rows]

        since = datetime.utcnow() - timedelta(days=30)
        day_col = func.date(PartnerClick.created_at).label("day")
        day_cnt = func.count(PartnerClick.id).label("cnt")
        day_rows = (await session.execute(
            select(day_col, day_cnt).where(PartnerClick.landing_id == partner_id, PartnerClick.created_at >= since)
            .group_by(day_col).order_by(day_col)
        )).all()

        recent_rows = (await session.execute(
            select(PartnerClick).where(PartnerClick.landing_id == partner_id)
            .order_by(PartnerClick.id.desc()).limit(20)
        )).scalars().all()

        return {
            "partner": {
                "id": p.id,
                "name": p.name,
                "tracking_url": _tracking_url(request, p.id),
            },
            "total_clicks": total,
            "unique_visitors": unique,
            "first_click": first_click.isoformat() if first_click else None,
            "last_click": last_click.isoformat() if last_click else None,
            "by_source": await group_by(PartnerClick.utm_source),
            "by_medium": await group_by(PartnerClick.utm_medium),
            "by_campaign": await group_by(PartnerClick.utm_campaign),
            "by_content": await group_by(PartnerClick.utm_content),
            "by_term": await group_by(PartnerClick.utm_term),
            "by_referrer": await group_by(PartnerClick.referrer),
            "by_day": [{"date": r[0].isoformat() if r[0] else None, "count": r[1]} for r in day_rows],
            "recent": [{
                "id": c.id,
                "created_at": c.created_at.isoformat() if c.created_at else None,
                "utm_source": c.utm_source,
                "utm_medium": c.utm_medium,
                "utm_campaign": c.utm_campaign,
                "referrer": c.referrer,
                "user_agent": (c.user_agent or "")[:120],
            } for c in recent_rows],
        }

@app.patch("/api/partners/{partner_id}")
async def update_partner(partner_id: int, data: PartnerLandingUpdate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        p = (await session.execute(select(PartnerLanding).where(PartnerLanding.id == partner_id))).scalar_one_or_none()
        if not p: raise HTTPException(status_code=404, detail="Не найден")
        if data.name is not None: p.name = data.name
        if data.url is not None: p.url = _validate_landing_url(data.url)
        if data.postback_url is not None: p.postback_url = data.postback_url
        if data.secret is not None: p.secret = data.secret
        if data.is_active is not None: p.is_active = data.is_active
        p.updated_at = datetime.utcnow()
        await session.commit()
        return {"status": "ok"}

@app.delete("/api/partners/{partner_id}")
async def delete_partner(partner_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        p = (await session.execute(select(PartnerLanding).where(PartnerLanding.id == partner_id))).scalar_one_or_none()
        if not p: raise HTTPException(status_code=404)
        await session.execute(delete(PartnerClick).where(PartnerClick.landing_id == partner_id))
        await session.delete(p); await session.commit()
        return {"status": "ok"}

# --- РЕДИРЕКТ ДЛЯ ТРЕКИНГА КЛИКОВ ---
@app.get("/r/{partner_id}")
async def track_click(partner_id: int, request: Request):
    async with SessionLocal() as session:
        p = (await session.execute(select(PartnerLanding).where(PartnerLanding.id == partner_id))).scalar_one_or_none()
        if not p or not p.is_active:
            raise HTTPException(status_code=404, detail="Лендинг не найден или неактивен")
        
        # IP клиента с учётом X-Forwarded-For от Caddy/nginx.
        # Сам IP не сохраняется — только хеш, первые 16 символов SHA256.
        client_ip = _client_ip(request)
        ip_hash = hashlib.sha256(client_ip.encode()).hexdigest()[:16]
        
        # UTM параметры
        utm_params = dict(request.query_params)
        utm_source = utm_params.get("utm_source")
        utm_medium = utm_params.get("utm_medium")
        utm_campaign = utm_params.get("utm_campaign")
        utm_content = utm_params.get("utm_content")
        utm_term = utm_params.get("utm_term")
        
        click = PartnerClick(
            landing_id=partner_id,
            ip_hash=ip_hash,
            user_agent=request.headers.get("user-agent"),
            referrer=request.headers.get("referer"),
            utm_source=utm_source,
            utm_medium=utm_medium,
            utm_campaign=utm_campaign,
            utm_content=utm_params.get("utm_content"),
            utm_term=utm_term,
        )
        session.add(click)
        await session.commit()
        
        # Постбэк к партнёру (если настроен)
        if p.postback_url:
            import asyncio
            asyncio.create_task(send_postback(p, click))
        
        return RedirectResponse(url=p.url, status_code=302)

async def send_postback(p: PartnerLanding, click: PartnerClick):
    try:
        async with aiohttp.ClientSession() as session:
            payload = {
                "click_id": click.id,
                "landing_id": p.id,
                "landing_name": p.name,
                "timestamp": click.created_at.isoformat(),
                "utm_source": click.utm_source,
                "utm_medium": click.utm_medium,
                "utm_campaign": click.utm_campaign,
                "utm_content": click.utm_content,
                "utm_term": click.utm_term,
            }
            headers = {"Content-Type": "application/json"}
            if p.secret:
                headers["X-Secret"] = p.secret
            async with session.post(p.postback_url, json=payload, headers=headers, timeout=10) as resp:
                pass
    except Exception:
        pass

class AttachSourceTemplate(BaseModel): template_id: int

@app.post("/api/sources/{source_id}/templates")
async def attach_source_template(source_id: int, data: AttachSourceTemplate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        if (await session.execute(select(SourceTemplate).where(SourceTemplate.source_id == source_id, SourceTemplate.template_id == data.template_id))).scalar_one_or_none(): return {"status": "ok"}
        session.add(SourceTemplate(source_id=source_id, template_id=data.template_id)); await session.commit(); return {"status": "ok"}

@app.delete("/api/sources/{source_id}/templates/{template_id}")
async def detach_source_template(source_id: int, template_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        st = (await session.execute(select(SourceTemplate).where(SourceTemplate.source_id == source_id, SourceTemplate.template_id == template_id))).scalar_one_or_none()
        if st: await session.delete(st); await session.commit()
        return {"status": "ok"}

IMAGE_EXTS = {"jpg", "jpeg", "png", "webp", "gif", "bmp", "avif", "heic", "heif"}
VIDEO_EXTS = {"mp4", "mov", "webm", "m4v", "mkv", "3gp"}


def _detect_upload_type(filename: str | None, content_type: str | None) -> tuple[str, str, str]:
    """Возвращает (расширение, media_type, content_type) для загруженного файла."""
    ext = filename.rsplit(".", 1)[-1].lower() if filename and "." in filename else ""
    ctype = (content_type or "").lower()
    if ext in IMAGE_EXTS:
        return ext, "photo", content_type or f"image/{ext}"
    if ext in VIDEO_EXTS:
        return ext, "video", content_type or f"video/{ext}"
    if ctype.startswith("image/"):
        return ext or (ctype.split("/", 1)[1].split(";")[0] or "jpg"), "photo", content_type
    if ctype.startswith("video/"):
        return ext or (ctype.split("/", 1)[1].split(";")[0] or "mp4"), "video", content_type
    return "jpg", "photo", content_type or "image/jpeg"


def _save_upload(file: UploadFile, key: str) -> str:
    """Потоково сохраняет UploadFile в MinIO, не читая весь файл в память."""
    file.file.seek(0)
    return get_minio().upload_bytes(
        key, file.file,
        content_type=file.content_type or "application/octet-stream",
        tags={"keep": "true"},
    )


@app.post("/api/upload")
async def upload_generic_media(file: UploadFile = File(...), _=Depends(get_current_admin)):
    ext, media_type, _ctype = _detect_upload_type(file.filename, file.content_type)
    key = f"templates/{uuid.uuid4().hex[:8]}.{ext}"
    _save_upload(file, key)
    return {"key": key, "type": media_type}

@app.get("/api/media-library")
async def get_media_library(folder_id: int | None = None, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        query = select(MediaLibrary).order_by(MediaLibrary.id.desc())
        if folder_id is not None:
            query = query.where(MediaLibrary.folder_id == folder_id)
        result = await session.execute(query)
        return [{"id": m.id, "key": m.minio_key, "type": m.media_type, "name": m.original_name, "folder_id": m.folder_id} for m in result.scalars().all()]

class MediaFolderCreate(BaseModel):
    name: str

class MediaMove(BaseModel):
    folder_id: int | None = None

@app.get("/api/media-folders")
async def get_media_folders(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        return [{"id": f.id, "name": f.name} for f in (await session.execute(select(MediaFolder).order_by(MediaFolder.name))).scalars().all()]

@app.post("/api/media-folders")
async def create_media_folder(data: MediaFolderCreate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        f = MediaFolder(name=data.name); session.add(f); await session.commit(); return {"status": "ok", "id": f.id}

@app.delete("/api/media-folders/{folder_id}")
async def delete_media_folder(folder_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        f = (await session.execute(select(MediaFolder).where(MediaFolder.id == folder_id))).scalar_one_or_none()
        if not f: raise HTTPException(status_code=404)
        await session.delete(f); await session.commit(); return {"status": "ok"}

@app.patch("/api/media-library/{lib_id}")
async def move_media(lib_id: int, data: MediaMove, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        m = (await session.execute(select(MediaLibrary).where(MediaLibrary.id == lib_id))).scalar_one_or_none()
        if not m: raise HTTPException(status_code=404)
        if data.folder_id is not None:
            folder = (await session.execute(select(MediaFolder).where(MediaFolder.id == data.folder_id))).scalar_one_or_none()
            if not folder: raise HTTPException(status_code=404, detail="Папка не найдена")
        m.folder_id = data.folder_id
        await session.commit(); return {"status": "ok", "folder_id": m.folder_id}

@app.post("/api/media-library/upload")
async def upload_to_library(file: UploadFile = File(...), folder_id: int | None = Form(None), _=Depends(get_current_admin)):
    ext, media_type, _ctype = _detect_upload_type(file.filename, file.content_type)
    key = f"library/{uuid.uuid4().hex[:8]}.{ext}"
    _save_upload(file, key)
    async with SessionLocal() as session:
        if folder_id is not None:
            folder = (await session.execute(select(MediaFolder).where(MediaFolder.id == folder_id))).scalar_one_or_none()
            if not folder: raise HTTPException(status_code=404, detail="Папка не найдена")
        m = MediaLibrary(minio_key=key, media_type=media_type, original_name=file.filename, folder_id=folder_id)
        session.add(m); await session.commit(); return {"status": "ok", "id": m.id}

@app.post("/api/posts/{post_id}/media/save-to-library/{media_id}")
async def save_to_library(post_id: int, media_id: int, folder_id: int | None = None, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        pm = (await session.execute(select(PostMedia).where(PostMedia.id == media_id, PostMedia.post_id == post_id))).scalar_one_or_none()
        if not pm: raise HTTPException(status_code=404)
        try: data = get_minio().download_bytes(pm.minio_key)
        except Exception: raise HTTPException(status_code=404)
        ext = pm.minio_key.rsplit(".", 1)[-1].lower() if "." in pm.minio_key else "jpg"
        new_key = f"library/{uuid.uuid4().hex[:8]}.{ext}"
        get_minio().upload_bytes(new_key, data, tags={"keep": "true"})
        m = MediaLibrary(minio_key=new_key, media_type=pm.media_type, original_name="saved_from_post", folder_id=folder_id)
        session.add(m); await session.commit(); return {"status": "ok", "id": m.id}

@app.post("/api/posts/{post_id}/media/from-library/{lib_id}")
async def attach_from_library(post_id: int, lib_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id).options(selectinload(Post.media)))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        lib = (await session.execute(select(MediaLibrary).where(MediaLibrary.id == lib_id))).scalar_one_or_none()
        if not lib: raise HTTPException(status_code=404)
        session.add(PostMedia(post_id=post.id, minio_key=lib.minio_key, media_type=lib.media_type, order=len(post.media), is_user_added=True))
        await session.commit(); return {"status": "ok"}

@app.delete("/api/media-library/{lib_id}")
async def delete_from_library(lib_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        lib = (await session.execute(select(MediaLibrary).where(MediaLibrary.id == lib_id))).scalar_one_or_none()
        if not lib: raise HTTPException(status_code=404)
        get_minio().delete(lib.minio_key); await session.delete(lib); await session.commit(); return {"status": "ok"}

@app.get("/")
def read_root(): return {"status": "ok"}

@app.get("/api/posts")
async def get_posts(trash: bool = False, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        query = select(Post).options(selectinload(Post.source), selectinload(Post.media), selectinload(Post.templates).selectinload(PostTemplate.template))
        if trash: query = query.where(Post.status == PostStatus.DELETED).order_by(Post.deleted_at.desc())
        else: query = query.where(Post.status != PostStatus.DELETED).order_by(Post.id.desc())
        result = await session.execute(query.limit(100))
        return [{"id": p.id, "source": p.source.username if p.source else None, "text": p.edited_text or p.original_text, "status": p.status, "created_at": p.created_at.isoformat() if p.created_at else None, "media_count": len(p.media), "media": [{"id": m.id, "type": m.media_type, "key": m.minio_key} for m in p.media], "templates": [{"id": pt.template.id, "name": pt.template.name, "mode": pt.mode or pt.template.attach_mode} for pt in p.templates], "buttons_json": p.buttons_json, "pipeline_applied": p.pipeline_applied, "skip_publish": p.skip_publish} for p in result.scalars().all()]

@app.post("/api/manual-post")
async def create_manual_post(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        try:
            source = (await session.execute(select(Source).where(Source.username == "manual"))).scalar_one_or_none()
            if not source:
                source = Source(telegram_id=-999999999, title="Ручной пост", username="manual", enabled=False)
                session.add(source); await session.commit(); await session.refresh(source)
            msg_id = -int(time.time() * 1000) - int(uuid.uuid4().int % 1000)
            post = Post(source_id=source.id, source_message_id=msg_id, original_text="", status=PostStatus.NEW, notified=True)
            session.add(post); await session.commit(); await session.refresh(post)
            return {"status": "ok", "id": post.id}
        except Exception as e: await session.rollback(); raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/posts/{post_id}")
async def get_single_post(post_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        result = await session.execute(select(Post).where(Post.id == post_id).options(selectinload(Post.source), selectinload(Post.media), selectinload(Post.templates).selectinload(PostTemplate.template)))
        p = result.scalar_one_or_none()
        if not p: raise HTTPException(status_code=404)
        return {"id": p.id, "source": p.source.username if p.source else None, "text": p.edited_text or p.original_text, "status": p.status, "created_at": p.created_at.isoformat() if p.created_at else None, "media_count": len(p.media), "media": [{"id": m.id, "type": m.media_type, "key": m.minio_key} for m in p.media], "templates": [{"id": pt.template.id, "name": pt.template.name, "mode": pt.mode or pt.template.attach_mode} for pt in p.templates], "buttons_json": p.buttons_json, "pipeline_applied": p.pipeline_applied, "skip_publish": p.skip_publish}

@app.post("/api/posts/{post_id}/approve")
async def approve_post(post_id: int, _=Depends(get_current_admin)):
    success, err = await publish_post_to_channel(post_id)
    if success: return {"status": "ok"}
    raise HTTPException(status_code=400, detail=err)

@app.post("/api/posts/{post_id}/refetch")
async def refetch_media(post_id: int, _=Depends(get_current_admin)):
    success, msg = await refetch_post_media(post_id)
    if success: return {"status": "ok", "message": msg}
    raise HTTPException(status_code=400, detail=msg)

@app.post("/api/posts/{post_id}/unpublish")
async def unpublish_post(post_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        if post.status != PostStatus.PUBLISHED: raise HTTPException(status_code=400, detail="Пост не был опубликован")
        post.status = PostStatus.NEW; post.published_at = None; post.published_message_id = None
        await session.commit(); return {"status": "ok"}

@app.post("/api/posts/{post_id}/delete")
async def delete_post(post_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        post.status = PostStatus.DELETED; post.deleted_at = datetime.now(timezone.utc).replace(tzinfo=None)
        await session.commit(); return {"status": "ok"}

@app.post("/api/posts/{post_id}/restore")
async def restore_post(post_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        post.status = PostStatus.NEW; post.deleted_at = None
        await session.commit(); return {"status": "ok"}

@app.delete("/api/posts/{post_id}/purge")
async def purge_post(post_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id).options(selectinload(Post.media)))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        for m in post.media:
            if (await session.execute(select(MediaLibrary).where(MediaLibrary.minio_key == m.minio_key))).scalar_one_or_none(): pass
            else: get_minio().delete(m.minio_key)
        await session.delete(post); await session.commit(); return {"status": "ok"}

@app.delete("/api/posts/trash/empty")
async def empty_trash(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        result = await session.execute(select(Post).where(Post.status == PostStatus.DELETED).options(selectinload(Post.media)))
        for post in result.scalars().all():
            for m in post.media:
                if not (await session.execute(select(MediaLibrary).where(MediaLibrary.minio_key == m.minio_key))).scalar_one_or_none(): get_minio().delete(m.minio_key)
            await session.delete(post)
        await session.commit(); return {"status": "ok"}

class PostUpdate(BaseModel): text: str; buttons_json: list | None = None

@app.patch("/api/posts/{post_id}")
async def update_post_text(post_id: int, data: PostUpdate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        post.edited_text = data.text if data.text != post.original_text else None
        post.buttons_json = data.buttons_json
        await session.commit(); return {"status": "ok"}

@app.post("/api/posts/{post_id}/media")
async def upload_media(post_id: int, file: UploadFile = File(...), _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        post = (await session.execute(select(Post).where(Post.id == post_id).options(selectinload(Post.media)))).scalar_one_or_none()
        if not post: raise HTTPException(status_code=404)
        ext, media_type, _ctype = _detect_upload_type(file.filename, file.content_type)
        minio_key = f"user/{post_id}_{uuid.uuid4().hex[:6]}.{ext}"
        _save_upload(file, minio_key)
        session.add(PostMedia(post_id=post.id, minio_key=minio_key, media_type=media_type, order=len(post.media), is_user_added=True))
        await session.commit(); return {"status": "ok"}

@app.delete("/api/media/{media_id}")
async def delete_media(media_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        media = (await session.execute(select(PostMedia).where(PostMedia.id == media_id))).scalar_one_or_none()
        if not media: raise HTTPException(status_code=404)
        get_minio().delete(media.minio_key); await session.delete(media); await session.commit(); return {"status": "ok"}

class FolderCreate(BaseModel): name: str

@app.get("/api/template-folders")
async def get_folders(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        return [{"id": f.id, "name": f.name} for f in (await session.execute(select(TemplateFolder).order_by(TemplateFolder.name))).scalars().all()]

@app.post("/api/template-folders")
async def create_folder(data: FolderCreate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        f = TemplateFolder(name=data.name); session.add(f); await session.commit(); return {"status": "ok", "id": f.id}

@app.delete("/api/template-folders/{folder_id}")
async def delete_folder(folder_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        f = (await session.execute(select(TemplateFolder).where(TemplateFolder.id == folder_id))).scalar_one_or_none()
        if not f: raise HTTPException(status_code=404)
        await session.delete(f); await session.commit(); return {"status": "ok"}

class TemplateCreate(BaseModel):
    name: str; text: str; attach_mode: str; folder_id: int | None = None; media_json: list | None = None; buttons_json: list | None = None

@app.get("/api/templates")
async def get_templates(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        return [{"id": t.id, "name": t.name, "text": t.text, "mode": t.attach_mode, "folder_id": t.folder_id, "media_json": t.media_json, "buttons_json": t.buttons_json} for t in (await session.execute(select(Template).order_by(Template.id.desc()))).scalars().all()]

@app.post("/api/templates")
async def create_template(data: TemplateCreate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        t = Template(name=data.name, text=data.text, attach_mode=data.attach_mode, folder_id=data.folder_id, media_json=data.media_json, buttons_json=data.buttons_json)
        session.add(t); await session.commit(); return {"status": "ok", "id": t.id}

@app.patch("/api/templates/{template_id}")
async def update_template(template_id: int, data: TemplateCreate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        t = (await session.execute(select(Template).where(Template.id == template_id))).scalar_one_or_none()
        if not t: raise HTTPException(status_code=404)
        t.name = data.name; t.text = data.text; t.attach_mode = data.attach_mode
        t.folder_id = data.folder_id; t.media_json = data.media_json; t.buttons_json = data.buttons_json
        await session.commit(); return {"status": "ok"}

@app.delete("/api/templates/{template_id}")
async def delete_template(template_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        t = (await session.execute(select(Template).where(Template.id == template_id))).scalar_one_or_none()
        if not t: raise HTTPException(status_code=404)
        await session.delete(t); await session.commit(); return {"status": "ok"}

class AttachTemplate(BaseModel): template_id: int; mode: str

@app.post("/api/posts/{post_id}/templates")
async def attach_template(post_id: int, data: AttachTemplate, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        stmt = select(PostTemplate).where(PostTemplate.post_id == post_id, PostTemplate.template_id == data.template_id)
        pt = (await session.execute(stmt)).scalar_one_or_none()
        if pt: pt.mode = data.mode
        else: session.add(PostTemplate(post_id=post_id, template_id=data.template_id, position=0, mode=data.mode))
        await session.commit(); return {"status": "ok"}

@app.delete("/api/posts/{post_id}/templates/{template_id}")
async def detach_template(post_id: int, template_id: int, _=Depends(get_current_admin)):
    async with SessionLocal() as session:
        pt = (await session.execute(select(PostTemplate).where(PostTemplate.post_id == post_id, PostTemplate.template_id == template_id))).scalar_one_or_none()
        if pt: await session.delete(pt); await session.commit()
        return {"status": "ok"}

@app.get("/api/metrics")
async def get_metrics(_=Depends(get_current_admin)):
    async with SessionLocal() as session:
        total = await session.scalar(select(func.count(Post.id))) or 0
        published = await session.scalar(select(func.count(Post.id)).where(Post.status == PostStatus.PUBLISHED)) or 0
        deleted = await session.scalar(select(func.count(Post.id)).where(Post.status == PostStatus.DELETED)) or 0
        pending = await session.scalar(select(func.count(Post.id)).where(Post.status.in_([PostStatus.NEW, PostStatus.SCHEDULED]))) or 0
        stmt = (select(Source.username, func.count(Post.id).label('total'), func.sum(case((Post.status == PostStatus.PUBLISHED, 1), else_=0)).label('published'), func.sum(case((Post.status == PostStatus.DELETED, 1), else_=0)).label('deleted')).join(Post, Post.source_id == Source.id).group_by(Source.id, Source.username))
        sources_stats = []
        for row in await session.execute(stmt):
            pub_s = row.published or 0; del_s = row.deleted or 0
            efficiency = int((pub_s / (pub_s + del_s) * 100)) if (pub_s + del_s) > 0 else 0
            sources_stats.append({"source": f"@{row.username}", "total": row.total, "published": pub_s, "deleted": del_s, "efficiency": efficiency})
        sources_stats.sort(key=lambda x: x["efficiency"], reverse=True)
        return {"summary": {"total": total, "published": published, "deleted": deleted, "pending": pending}, "sources": sources_stats}

@app.post("/api/target-channel/clear")
async def clear_target_channel_endpoint(_=Depends(get_current_admin)):
    success, msg = await clear_target_channel()
    if success: return {"status": "ok", "message": msg}
    raise HTTPException(status_code=500, detail=msg)