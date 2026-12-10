import time
import logging
from sqlalchemy.exc import IntegrityError
from backend.app.extensions.db import db

logger = logging.getLogger(__name__)

GRACE_PERIOD_SECONDS = 30.0


class RevokedToken(db.Model):
    __tablename__ = 'revoked_tokens'

    id = db.Column(db.Integer, primary_key=True)
    jti = db.Column(db.String(120), unique=True, nullable=False, index=True)
    exp = db.Column(db.Float, nullable=False)
    rotated_at = db.Column(db.Float, nullable=True)

    @classmethod
    def add_jti(cls, jti: str, exp_timestamp: float, grace_seconds: float = 0.0):
        now = time.time()
        rotated_ts = now if grace_seconds > 0 else None
        
        # inserts a revoked JTI, returns True on success or False if the JTI already exists
        try:
            token = cls(jti=jti, exp=exp_timestamp, rotated_at=rotated_ts)
            db.session.add(token)
            db.session.commit()
            return True
        except IntegrityError:
            db.session.rollback()
            if grace_seconds <= 0:
                return False

            existing = cls.query.filter_by(jti=jti).first()
            if not existing or existing.rotated_at is None:
                return False

            # within grace window: allow recovery without extending the original rotated_at timestamp
            if (now - existing.rotated_at) <= grace_seconds:
                return True

            return False
        except Exception as e:
            db.session.rollback()
            logger.error(f"Failed to add JTI {jti} to blocklist: {e}")
            return False

    @classmethod
    def is_jti_blocklisted(cls, jti: str, allow_grace: bool = False) -> bool:
        # checks if JTI is blocklisted; if allow_grace=True, tokens within GRACE_PERIOD_SECONDS are allowed
        try:
            token = cls.query.filter_by(jti=jti).first()
            if not token:
                return False

            now = time.time()

            # auto-clean expired entries once past both exp and any grace window
            effective_expiry = max(
                float(token.exp),
                float(token.rotated_at) + GRACE_PERIOD_SECONDS if token.rotated_at is not None else float(token.exp),
            )
            if now > effective_expiry:
                db.session.delete(token)
                db.session.commit()
                return False

            if allow_grace and token.rotated_at is not None:
                if (now - float(token.rotated_at)) <= GRACE_PERIOD_SECONDS:
                    return False

            return True
        except Exception as e:
            logger.error(f"Error checking blocklist status for JTI {jti}: {e}")
            return True

    @classmethod
    def delete_expired_tokens(cls) -> int:
        # utility method for cleanup, should be scheduled
        try:
            now = time.time()
            deleted = cls.query.filter(
                cls.exp < now,
                db.or_(
                    cls.rotated_at.is_(None),
                    cls.rotated_at < (now - GRACE_PERIOD_SECONDS),
                ),
            ).delete(synchronize_session=False)
            db.session.commit()
            return deleted
        except Exception as e:
            db.session.rollback()
            logger.error(f"Failed to clean up expired JTIs: {e}")
            return 0