import logging

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import models  # noqa: F401  (register every model on Base.metadata)
from .config import get_settings
from .routers import (
    approvals_router,
    auth_router,
    blockers_router,
    bootstrap_router,
    health_router,
    notifications_router,
    planning_router,
    projects_router,
    settings_router,
    sprints_router,
    tasks_router,
    teams_router,
    timeline_router,
)
from .services.errors import ServiceError

settings = get_settings()
logging.basicConfig(level=getattr(logging, settings.log_level.upper(), logging.INFO))

app = FastAPI(title="ERGON API", version="0.1.0")

if settings.cors_origin_list:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


@app.exception_handler(StarletteHTTPException)
async def http_error(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """The client reads {"error": "..."} - keep that shape for string details."""
    if isinstance(exc.detail, str):
        return JSONResponse({"error": exc.detail}, status_code=exc.status_code, headers=exc.headers)
    return JSONResponse({"detail": exc.detail}, status_code=exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        {"error": "Check the details you sent.", "details": jsonable_encoder(exc.errors())},
        status_code=422,
    )


@app.exception_handler(ServiceError)
async def service_error(_request: Request, exc: ServiceError) -> JSONResponse:
    """Services raise framework-free errors; the API surfaces them here."""
    return JSONResponse({"error": exc.message}, status_code=exc.status_code)


app.include_router(health_router.router)
app.include_router(health_router.root_router)
app.include_router(auth_router.router)
app.include_router(bootstrap_router.router)
app.include_router(teams_router.router)
app.include_router(projects_router.router)
app.include_router(settings_router.router)
app.include_router(sprints_router.router)
app.include_router(tasks_router.router)
app.include_router(blockers_router.router)
app.include_router(planning_router.router)
app.include_router(approvals_router.router)
app.include_router(timeline_router.router)
app.include_router(notifications_router.router)
