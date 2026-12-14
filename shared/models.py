from datetime import datetime
from sqlalchemy import Column, Integer, BigInteger, String, Boolean, DateTime, ForeignKey, Text, Float
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import relationship, declarative_base
import enum

Base = declarative_base()

class PostStatus(str, enum.Enum):
    NEW = "new"
    APPROVED = "approved"
    PUBLISHED = "published"
    SCHEDULED = "scheduled"
    DELETED = "deleted"

class MediaType(str, enum.Enum):
    PHOTO = "photo"
    VIDEO = "video"
    DOCUMENT = "document"
    AUDIO = "audio"
    VOICE = "voice"
    ANIMATION = "animation"

class Source(Base):
    __tablename__ = "sources"
    id = Column(Integer, primary_key=True)
    telegram_id = Column(BigInteger, unique=True, index=True)
    title = Column(String)
    username = Column(String, unique=True, index=True)
    enabled = Column(Boolean, default=True)
    auto_publish = Column(Boolean, default=False)
    auto_template_id = Column(Integer, ForeignKey("templates.id"), nullable=True)
    pipeline_json = Column(Text, nullable=True) # НОВОЕ ПОЛЕ
    target_channel_id = Column(Integer, ForeignKey("target_channels.id", ondelete="SET NULL"), nullable=True)
    templates = relationship("SourceTemplate", back_populates="source", cascade="all, delete-orphan")

class TargetChannel(Base):
    __tablename__ = "target_channels"
    id = Column(Integer, primary_key=True)
    telegram_id = Column(BigInteger, unique=True, index=True)
    title = Column(String)
    username = Column(String, nullable=True)
    enabled = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class Post(Base):
    __tablename__ = "posts"
    id = Column(Integer, primary_key=True)
    source_id = Column(Integer, ForeignKey("sources.id"))
    source_message_id = Column(BigInteger)
    source_grouped_id = Column(BigInteger, nullable=True, index=True)
    original_text = Column(Text, nullable=True)
    edited_text = Column(Text, nullable=True)
    status = Column(String, default=PostStatus.NEW.value)
    source_edited = Column(Boolean, default=False, nullable=False)
    publish_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    published_at = Column(DateTime, nullable=True)
    deleted_at = Column(DateTime, nullable=True)
    target_channel_id = Column(Integer, ForeignKey("target_channels.id"), nullable=True)
    published_message_id = Column(BigInteger, nullable=True)
    notified = Column(Boolean, default=False)
    buttons_json = Column(JSONB, nullable=True)
    pipeline_applied = Column(Boolean, default=False) # НОВОЕ ПОЛЕ
    skip_publish = Column(Boolean, default=False, nullable=False) # цепочка решила не публиковать
    
    source = relationship("Source")
    media = relationship("PostMedia", back_populates="post", cascade="all, delete-orphan")
    templates = relationship("PostTemplate", back_populates="post", cascade="all, delete-orphan")

class PostMedia(Base):
    __tablename__ = "post_media"
    id = Column(Integer, primary_key=True)
    post_id = Column(Integer, ForeignKey("posts.id"))
    minio_key = Column(String)
    media_type = Column(String)
    order = Column(Integer, default=0)
    caption = Column(Text, nullable=True)
    is_user_added = Column(Boolean, default=False)
    post = relationship("Post", back_populates="media")

class TemplateFolder(Base):
    __tablename__ = "template_folders"
    id = Column(Integer, primary_key=True)
    name = Column(String)

class Template(Base):
    __tablename__ = "templates"
    id = Column(Integer, primary_key=True)
    name = Column(String)
    text = Column(Text)
    attach_mode = Column(String, default="append")
    folder_id = Column(Integer, ForeignKey("template_folders.id"), nullable=True)
    media_json = Column(JSONB, nullable=True)
    buttons_json = Column(JSONB, nullable=True)

class PostTemplate(Base):
    __tablename__ = "post_templates"
    id = Column(Integer, primary_key=True)
    post_id = Column(Integer, ForeignKey("posts.id"))
    template_id = Column(Integer, ForeignKey("templates.id"))
    position = Column(Integer, default=0)
    mode = Column(String, nullable=True)
    post = relationship("Post", back_populates="templates")
    template = relationship("Template")

class SourceTemplate(Base):
    __tablename__ = "source_templates"
    id = Column(Integer, primary_key=True)
    source_id = Column(Integer, ForeignKey("sources.id"))
    template_id = Column(Integer, ForeignKey("templates.id"))
    source = relationship("Source", back_populates="templates")
    template = relationship("Template")

class MediaFolder(Base):
    __tablename__ = "media_folders"
    id = Column(Integer, primary_key=True)
    name = Column(String)

class MediaLibrary(Base):
    __tablename__ = "media_library"
    id = Column(Integer, primary_key=True)
    minio_key = Column(String)
    media_type = Column(String)
    original_name = Column(String, nullable=True)
    folder_id = Column(Integer, ForeignKey("media_folders.id", ondelete="SET NULL"), nullable=True)

class AppSettings(Base):
    __tablename__ = "app_settings"
    id = Column(Integer, primary_key=True)
    bot_last_seen = Column(DateTime, nullable=True)
    collector_last_seen = Column(DateTime, nullable=True)
    gemini_api_key = Column(String, nullable=True)
    umami_website_id = Column(String, nullable=True)
    umami_url = Column(String, nullable=True) # НОВОЕ ПОЛЕ
    instance_id = Column(String, nullable=True)
    ad_banner_cache = Column(Text, nullable=True)
    ad_banner_cached_at = Column(DateTime, nullable=True)

class MetricsDaily(Base):
    __tablename__ = "metrics_daily"
    id = Column(Integer, primary_key=True)
    date = Column(DateTime)
    source_id = Column(Integer, ForeignKey("sources.id"), nullable=True)
    target_channel_id = Column(Integer, ForeignKey("target_channels.id"), nullable=True)
    collected = Column(Integer, default=0)
    published = Column(Integer, default=0)
    deleted = Column(Integer, default=0)
    pending = Column(Integer, default=0)

class ClientLicense(Base):
    __tablename__ = "client_licenses"
    id = Column(Integer, primary_key=True)
    client_name = Column(String, index=True)
    license_key = Column(Text)
    plan = Column(String)
    expires_at = Column(DateTime)
    created_at = Column(DateTime, default=datetime.utcnow)
    is_active = Column(Boolean, default=True)


class PartnerLanding(Base):
    __tablename__ = "partner_landings"
    id = Column(Integer, primary_key=True)
    name = Column(String, index=True)
    url = Column(String)
    postback_url = Column(String, nullable=True)
    secret = Column(String, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    clicks = relationship("PartnerClick", back_populates="landing", cascade="all, delete-orphan", passive_deletes=True)


class PartnerClick(Base):
    __tablename__ = "partner_clicks"
    id = Column(Integer, primary_key=True)
    landing_id = Column(Integer, ForeignKey("partner_landings.id"), nullable=False)
    ip_hash = Column(String, nullable=True)
    user_agent = Column(String, nullable=True)
    referrer = Column(String, nullable=True)
    utm_source = Column(String, nullable=True)
    utm_medium = Column(String, nullable=True)
    utm_campaign = Column(String, nullable=True)
    utm_content = Column(String, nullable=True)
    utm_term = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    landing = relationship("PartnerLanding", back_populates="clicks")


class AdCampaign(Base):
    """Рекламный баннер в панели: апгрейд-баннер вендора или кампания Business-клиента."""
    __tablename__ = "ad_campaigns"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    title = Column(String, nullable=False)
    subtitle = Column(String, nullable=True)
    image_url = Column(Text, nullable=True)
    cta_text = Column(String, default="Перейти")
    target_url = Column(Text, nullable=False)
    bg_color = Column(String, default="#1d4ed8")
    text_color = Column(String, default="#ffffff")
    # CSV тарифов-зрителей: "free,starter,pro"
    audience_plans = Column(String, default="free,starter,pro")
    points_per_click = Column(Float, default=0.5)
    cpc_usd = Column(Float, default=0.10)
    max_clicks_per_day = Column(Integer, default=2)
    # 0 — без общего лимита кликов
    max_clicks_total = Column(Integer, default=0)
    impressions_count = Column(Integer, default=0)
    clicks_count = Column(Integer, default=0)
    is_active = Column(Boolean, default=False)
    starts_at = Column(DateTime, nullable=True)
    ends_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class AdEvent(Base):
    """Показ или клик по баннеру (уникальность считаем по инстансу и суткам)."""
    __tablename__ = "ad_events"
    id = Column(Integer, primary_key=True)
    campaign_id = Column(Integer, ForeignKey("ad_campaigns.id", ondelete="CASCADE"), index=True, nullable=False)
    instance_id = Column(String, index=True, nullable=False)
    event_type = Column(String, index=True, nullable=False)  # impression | click
    points = Column(Float, default=0)
    cost_usd = Column(Float, default=0)
    ip_hash = Column(String, nullable=True)
    user_agent = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)


class AdInstance(Base):
    """Инстанс клиента, который обращался к баннерной сети."""
    __tablename__ = "ad_instances"
    instance_id = Column(String, primary_key=True)
    plan = Column(String, nullable=True)
    first_seen = Column(DateTime, default=datetime.utcnow)
    last_seen = Column(DateTime, default=datetime.utcnow)


class PointsLedger(Base):
    """Журнал бонусных баллов: начисление за клик, ручные корректировки, списание."""
    __tablename__ = "points_ledger"
    id = Column(Integer, primary_key=True)
    instance_id = Column(String, index=True, nullable=False)
    campaign_id = Column(Integer, nullable=True)
    delta = Column(Float, default=0)
    reason = Column(String, nullable=False)  # click | manual | redeem
    note = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)