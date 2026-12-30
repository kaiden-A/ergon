"""Dev smoke helper: mint a real session for manual API checks, then clean up.

Usage (from server/, with server/.env pointing at the database):
  uv run python scripts/smoke_session.py mint
  curl -H "Cookie: ergon_session=<token>" http://localhost:8000/api/bootstrap
  uv run python scripts/smoke_session.py clean
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.database import SessionLocal, get_engine  # noqa: E402
from app.models import User  # noqa: E402
from app.models.enums import Role  # noqa: E402
from app.services import auth_services  # noqa: E402

EMAIL = "smoke@ergon.test"


def main() -> None:
    action = sys.argv[1] if len(sys.argv) > 1 else "mint"
    settings = get_settings()
    with SessionLocal(bind=get_engine()) as db:
        user = db.scalar(select(User).where(User.email == EMAIL))
        if action == "clean":
            if user is not None:
                db.delete(user)
                db.commit()
            print("cleaned")
            return
        if user is None:
            has_lead = db.scalar(select(User.id).where(User.role == Role.lead).limit(1))
            user = User(
                email=EMAIL,
                display_name="Smoke Tester",
                role=Role.lead if has_lead is None else Role.developer,
                title="Lead Developer" if has_lead is None else "Developer",
                zitadel_sub="smoke-sub",
                idp_issuer=settings.zitadel_issuer.rstrip("/"),
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        token = auth_services.create_session(db, user, settings=settings)
        print(token)
        print(f"user={user.id} role={user.role.value}")


if __name__ == "__main__":
    main()
