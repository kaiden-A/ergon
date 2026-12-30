import hmac
import time
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse, Response
from sqlalchemy.orm import Session as DbSession

from ..config import Settings, get_settings
from ..database import get_db
from ..dependencies import current_user, get_zitadel, require_user
from ..models import User
from ..schemas.auth import LogoutResponse, NotificationPrefsPatch, ProfilePatch
from ..serializers import action_ok, user_out
from ..services import auth_services, notification_services
from ..services.security import (
    OAUTH_COOKIE,
    OAUTH_COOKIE_MAX_AGE,
    clear_cookie,
    create_pkce_pair,
    new_state_nonce,
    set_cookie,
    sign_payload,
    unsign_payload,
)
from ..services.zitadel import ZitadelClient, ZitadelError
from ..utils import local_path

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Only the prompts we use; anything else is ignored rather than forwarded.
ALLOWED_PROMPTS = {"login", "create", "select_account"}


def _start_login(request: Request, settings: Settings, zitadel: ZitadelClient) -> RedirectResponse:
    verifier, challenge = create_pkce_pair()
    state, nonce = new_state_nonce()
    payload = {
        "state": state,
        "nonce": nonce,
        "code_verifier": verifier,
        "next": local_path(request.query_params.get("next")),
        "iat": int(time.time()),
    }
    login_hint = (request.query_params.get("login_hint") or "").strip()[:320] or None
    prompt = (request.query_params.get("prompt") or "").strip().lower()
    authorize_url = zitadel.authorize_url(
        state=state,
        nonce=nonce,
        code_challenge=challenge,
        redirect_uri=settings.zitadel_redirect_uri,
        login_hint=login_hint,
        prompt=prompt if prompt in ALLOWED_PROMPTS else None,
    )
    response = RedirectResponse(authorize_url, status_code=302)
    set_cookie(
        response,
        OAUTH_COOKIE,
        sign_payload(payload, settings.app_secret),
        settings=settings,
        max_age=OAUTH_COOKIE_MAX_AGE,
    )
    return response


@router.get("/login")
def login_get(
    request: Request,
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> RedirectResponse:
    """Sends the browser to Elysiaa SSO (Zitadel)."""
    return _start_login(request, settings, zitadel)


@router.post("/login")
def login_post(
    request: Request,
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> RedirectResponse:
    return _start_login(request, settings, zitadel)


@router.post("/signup")
def signup(
    request: Request,
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> RedirectResponse:
    """Signup happens inside the hosted Elysiaa SSO login."""
    return _start_login(request, settings, zitadel)


@router.get("/callback")
def callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> RedirectResponse:
    failure = f"{settings.public_base_url.rstrip('/')}/login"
    payload = unsign_payload(
        request.cookies.get(OAUTH_COOKIE), settings.app_secret, max_age=OAUTH_COOKIE_MAX_AGE
    )

    if error:
        query = urlencode({"error": "Signing in was cancelled."})
        return RedirectResponse(f"{failure}?{query}", status_code=302)
    if (
        payload is None
        or not code
        or not state
        or not hmac.compare_digest(str(payload.get("state", "")), state)
    ):
        raise HTTPException(status_code=400, detail="Could not finish signing in. Please try again.")

    try:
        tokens = zitadel.exchange_code(
            code=code,
            code_verifier=payload["code_verifier"],
            redirect_uri=settings.zitadel_redirect_uri,
        )
        id_token = tokens.get("id_token")
        if not id_token:
            raise ZitadelError("token response had no id_token")
        claims = zitadel.verify_id_token(id_token, nonce=payload["nonce"])
    except ZitadelError as exc:
        raise HTTPException(status_code=502, detail=f"Sign-in failed: {exc}") from exc

    # Zitadel may issue an ID token that carries only the subject. Fill in the
    # profile and email from the userinfo endpoint using the access token.
    userinfo: dict = {}
    access_token = tokens.get("access_token")
    if access_token and (not claims.get("name") or not claims.get("email")):
        try:
            userinfo = zitadel.fetch_userinfo(str(access_token))
        except (httpx.HTTPError, ZitadelError, ValueError):
            # Profile enrichment is best-effort: never block a valid sign-in.
            userinfo = {}

    subject = str(claims["sub"])
    issuer = settings.zitadel_issuer.rstrip("/")
    name, email = auth_services.profile_from_claims(claims, userinfo)
    user = auth_services.find_or_create_member(
        db,
        issuer=issuer,
        subject=subject,
        email=email,
        name=name,
        settings=settings,
    )

    token = auth_services.create_session(
        db,
        user,
        settings=settings,
        user_agent=request.headers.get("user-agent"),
        ip=request.client.host if request.client else None,
    )
    response = RedirectResponse(local_path(str(payload.get("next"))), status_code=302)
    set_cookie(
        response,
        settings.session_cookie_name,
        token,
        settings=settings,
        max_age=settings.session_ttl_days * 24 * 3600,
    )
    clear_cookie(response, OAUTH_COOKIE, settings=settings)
    return response


@router.get("/me")
def me(user: User = Depends(require_user)) -> dict:
    return user_out(user)


@router.patch("/me")
def patch_me(
    patch: ProfilePatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return notification_services.update_profile(db, user, patch)


@router.patch("/me/notifications")
def patch_my_notifications(
    patch: NotificationPrefsPatch,
    user: User = Depends(require_user),
    db: DbSession = Depends(get_db),
) -> dict:
    return notification_services.update_notification_prefs(db, user, patch)


@router.post("/logout")
def logout(
    request: Request,
    user: User | None = Depends(current_user),
    db: DbSession = Depends(get_db),
    settings: Settings = Depends(get_settings),
    zitadel: ZitadelClient = Depends(get_zitadel),
) -> Response:
    """Ends the local session and returns the Elysiaa SSO end-session URL.

    Without the IdP round-trip the IdP cookie survives, so the next SSO click
    silently signs the user back in. The client must navigate to logoutUrl.
    """
    token = request.cookies.get(settings.session_cookie_name)
    auth_services.revoke_session(db, token)
    logout_url = None
    if user is not None and user.zitadel_sub is not None:
        try:
            logout_url = zitadel.end_session_url(post_logout_redirect_uri=settings.zitadel_post_logout_uri)
        except (httpx.HTTPError, KeyError):
            # Never trap someone in the app because discovery is down.
            logout_url = None
    response = JSONResponse(LogoutResponse(logoutUrl=logout_url).model_dump())
    clear_cookie(response, settings.session_cookie_name, settings=settings)
    return response


__all__ = ["action_ok", "router"]
