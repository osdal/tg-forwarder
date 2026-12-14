"""add media folders

Revision ID: f7a2c9d4e1b8
Revises: b7d1e2f3a4c5
Create Date: 2026-12-14 10:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'f7a2c9d4e1b8'
down_revision: Union[str, None] = 'b7d1e2f3a4c5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'media_folders',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('name', sa.String(), nullable=True),
    )
    op.add_column('media_library', sa.Column('folder_id', sa.Integer(), nullable=True))
    op.create_foreign_key(
        'fk_media_library_folder_id',
        'media_library', 'media_folders',
        ['folder_id'], ['id'],
        ondelete='SET NULL',
    )


def downgrade() -> None:
    op.drop_constraint('fk_media_library_folder_id', 'media_library', type_='foreignkey')
    op.drop_column('media_library', 'folder_id')
    op.drop_table('media_folders')
