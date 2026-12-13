"""add ad campaigns, events, instances and points ledger

Revision ID: b7d1e2f3a4c5
Revises: c4e7b1a9d2f3
Create Date: 2026-12-13 10:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'b7d1e2f3a4c5'
down_revision: Union[str, None] = 'c4e7b1a9d2f3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('app_settings', sa.Column('instance_id', sa.String(), nullable=True))
    op.add_column('app_settings', sa.Column('ad_banner_cache', sa.Text(), nullable=True))
    op.add_column('app_settings', sa.Column('ad_banner_cached_at', sa.DateTime(), nullable=True))

    op.create_table(
        'ad_campaigns',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('title', sa.String(), nullable=False),
        sa.Column('subtitle', sa.String(), nullable=True),
        sa.Column('image_url', sa.Text(), nullable=True),
        sa.Column('cta_text', sa.String(), nullable=True),
        sa.Column('target_url', sa.Text(), nullable=False),
        sa.Column('bg_color', sa.String(), nullable=True),
        sa.Column('text_color', sa.String(), nullable=True),
        sa.Column('audience_plans', sa.String(), nullable=True),
        sa.Column('points_per_click', sa.Float(), nullable=True),
        sa.Column('cpc_usd', sa.Float(), nullable=True),
        sa.Column('max_clicks_per_day', sa.Integer(), nullable=True),
        sa.Column('max_clicks_total', sa.Integer(), nullable=True),
        sa.Column('impressions_count', sa.Integer(), nullable=True),
        sa.Column('clicks_count', sa.Integer(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.Column('starts_at', sa.DateTime(), nullable=True),
        sa.Column('ends_at', sa.DateTime(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.Column('updated_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
    )

    op.create_table(
        'ad_events',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('campaign_id', sa.Integer(), nullable=False),
        sa.Column('instance_id', sa.String(), nullable=False),
        sa.Column('event_type', sa.String(), nullable=False),
        sa.Column('points', sa.Float(), nullable=True),
        sa.Column('cost_usd', sa.Float(), nullable=True),
        sa.Column('ip_hash', sa.String(), nullable=True),
        sa.Column('user_agent', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.ForeignKeyConstraint(['campaign_id'], ['ad_campaigns.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_ad_events_campaign_id', 'ad_events', ['campaign_id'])
    op.create_index('ix_ad_events_instance_id', 'ad_events', ['instance_id'])
    op.create_index('ix_ad_events_event_type', 'ad_events', ['event_type'])
    op.create_index('ix_ad_events_created_at', 'ad_events', ['created_at'])

    op.create_table(
        'ad_instances',
        sa.Column('instance_id', sa.String(), nullable=False),
        sa.Column('plan', sa.String(), nullable=True),
        sa.Column('first_seen', sa.DateTime(), nullable=True),
        sa.Column('last_seen', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('instance_id'),
    )

    op.create_table(
        'points_ledger',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('instance_id', sa.String(), nullable=False),
        sa.Column('campaign_id', sa.Integer(), nullable=True),
        sa.Column('delta', sa.Float(), nullable=True),
        sa.Column('reason', sa.String(), nullable=False),
        sa.Column('note', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(), nullable=True),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_points_ledger_instance_id', 'points_ledger', ['instance_id'])
    op.create_index('ix_points_ledger_created_at', 'points_ledger', ['created_at'])


def downgrade() -> None:
    op.drop_index('ix_points_ledger_created_at', table_name='points_ledger')
    op.drop_index('ix_points_ledger_instance_id', table_name='points_ledger')
    op.drop_table('points_ledger')
    op.drop_table('ad_instances')
    op.drop_index('ix_ad_events_created_at', table_name='ad_events')
    op.drop_index('ix_ad_events_event_type', table_name='ad_events')
    op.drop_index('ix_ad_events_instance_id', table_name='ad_events')
    op.drop_index('ix_ad_events_campaign_id', table_name='ad_events')
    op.drop_table('ad_events')
    op.drop_table('ad_campaigns')
    op.drop_column('app_settings', 'ad_banner_cached_at')
    op.drop_column('app_settings', 'ad_banner_cache')
    op.drop_column('app_settings', 'instance_id')
