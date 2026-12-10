from backend.app.models.revoked_token_model import RevokedToken
import traceback
import logging
from flask import request, has_request_context

logger = logging.getLogger(__name__)


def add_jti_to_blocklist(jti: str, exp_timestamp: float, grace_seconds: float = 0.0) -> bool:
    # adds a JTI to the database blocklist (optionally with a rotation grace window)
    # returns True if allowed/added or False if already revoked/expired or fails

    jti_str = str(jti)
    exp_float = float(exp_timestamp)
    path = request.path if has_request_context() else "no-request"

    logger.info(
        "BLOCKLIST ADD ATTEMPT jti=%s exp=%s grace=%s path=%s",
        jti_str,
        exp_float,
        grace_seconds,
        path,
    )
    try:
        added = RevokedToken.add_jti(jti_str, exp_float, grace_seconds=grace_seconds)
        logger.info("BLOCKLIST ADD RESULT jti=%s added=%s path=%s", jti_str, added, path)
        if not added:
            stack_summary = "".join(traceback.format_stack(limit=6)).strip()
            logger.warning(
                "BLOCKLIST ALREADY PRESENT OR FAILED jti=%s path=%s\n%s",
                jti_str,
                path,
                stack_summary,
            )
        else:
            stack_summary = "".join(traceback.format_stack(limit=5)).strip()
            logger.debug(
                "BLOCKLIST ADDED FROM jti=%s path=%s\n%s",
                jti_str,
                path,
                stack_summary,
            )
        return added
    except Exception:
        logger.exception("BLOCKLIST ERROR jti=%s path=%s", jti_str, path)
        return False


def is_jti_blocklisted(jti: str, allow_grace: bool = False) -> bool:
    # checks if a JTI exists in the blocklist (or auto-cleaned)
    # returns True on DB errors

    jti_str = str(jti)
    path = request.path if has_request_context() else "no-request"

    try:
        blocked = RevokedToken.is_jti_blocklisted(jti_str, allow_grace=allow_grace)
        if blocked:
            logger.warning("BLOCKLIST HIT jti=%s path=%s", jti_str, path)
        return blocked
    except Exception:
        logger.exception("BLOCKLIST CHECK ERROR jti=%s path=%s", jti_str, path)
        return True