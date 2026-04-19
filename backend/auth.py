import hmac
import os
import secrets

from fastapi import HTTPException, Request
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

COOKIE_NAME = "session"
SESSION_MAX_AGE = 60 * 60 * 12  # 12 hours


def _secret() -> str:
    val = os.environ.get("SESSION_SECRET")
    if not val:
        raise RuntimeError(
            "SESSION_SECRET environment variable is required. "
            "Generate one with: python -c 'import secrets; print(secrets.token_urlsafe(32))'"
        )
    return val


def _admin_password() -> str:
    val = os.environ.get("ADMIN_PASSWORD")
    if not val:
        raise RuntimeError(
            "ADMIN_PASSWORD environment variable is required."
        )
    return val


def _serializer() -> URLSafeTimedSerializer:
    return URLSafeTimedSerializer(_secret(), salt="admin-session")


def verify_password(password: str) -> bool:
    return hmac.compare_digest(password, _admin_password())


def issue_session_token() -> str:
    return _serializer().dumps({"role": "admin", "nonce": secrets.token_hex(8)})


def is_authenticated(request: Request) -> bool:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        return False
    try:
        _serializer().loads(token, max_age=SESSION_MAX_AGE)
        return True
    except (BadSignature, SignatureExpired):
        return False


def require_admin(request: Request) -> None:
    if not is_authenticated(request):
        raise HTTPException(status_code=401, detail="Admin authentication required.")
