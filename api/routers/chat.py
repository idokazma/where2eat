"""Web chat API: POST /api/chat, GET /api/chat/status.

Off unless CHAT_ENABLED=true and ANTHROPIC_API_KEY is set. Every answer costs a
paid model call, so requests are validated, rate limited per visitor and
overall, and capped by CHAT_MONTHLY_BUDGET_USD in the cost ledger.
Conversations are not stored or logged.
"""
import logging
import os
import threading
import time
from collections import deque
from typing import Any, Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, model_validator

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["Chat"])

MAX_USER_CHARS = 1000
MAX_TURN_CHARS = 4000
MAX_TOTAL_CHARS = 12000
MAX_TURNS = 20

BUDGET_MESSAGE = "הצ'אט הגיע למכסה החודשית שלו. נסו שוב בחודש הבא."
UNAVAILABLE_MESSAGE = "הצ'אט לא זמין כרגע. נסו שוב בעוד כמה דקות."
RATE_MESSAGE = "יותר מדי הודעות בזמן קצר. נסו שוב בעוד כמה דקות."


def chat_enabled() -> bool:
    flag = os.getenv('CHAT_ENABLED', '').strip().lower() in {'1', 'true', 'yes'}
    return flag and bool(os.getenv('ANTHROPIC_API_KEY'))


# ── request shape
class ChatTurn(BaseModel):
    role: Literal['user', 'assistant']
    content: str = Field(min_length=1, max_length=MAX_TURN_CHARS)


class ChatArea(BaseModel):
    city: Optional[str] = Field(None, max_length=60)
    neighborhood: Optional[str] = Field(None, max_length=60)
    lat: Optional[float] = Field(None, ge=-90, le=90)
    lng: Optional[float] = Field(None, ge=-180, le=180)


class ChatRequest(BaseModel):
    messages: List[ChatTurn] = Field(min_length=1, max_length=MAX_TURNS)
    area: Optional[ChatArea] = None

    @model_validator(mode='after')
    def _check(self):
        if self.messages[-1].role != 'user':
            raise ValueError('The last message must be from the visitor')
        if any(m.role == 'user' and len(m.content) > MAX_USER_CHARS for m in self.messages):
            raise ValueError(f'Messages are limited to {MAX_USER_CHARS} characters')
        if sum(len(m.content) for m in self.messages) > MAX_TOTAL_CHARS:
            raise ValueError('The conversation is too long; start a new one')
        return self


# ── rate limits (in memory, per process)
class _Window:
    def __init__(self):
        self._hits: Dict[str, deque] = {}
        self._lock = threading.Lock()

    def allow(self, key: str, limit: int, window: float) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits.setdefault(key, deque())
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            if len(self._hits) > 10000:  # bound memory under many distinct visitors
                for k in [k for k, v in self._hits.items() if not v][:5000]:
                    del self._hits[k]
            return True


_per_ip = _Window()
_overall = _Window()


def reset_limits() -> None:
    global _per_ip, _overall
    _per_ip, _overall = _Window(), _Window()


def _visitor(request: Request) -> str:
    forwarded = request.headers.get('x-forwarded-for')
    if forwarded:
        # The rightmost entry is added by our own edge proxy; earlier ones are client-controlled.
        return forwarded.split(',')[-1].strip()
    return request.client.host if request.client else 'unknown'


def require_enabled() -> None:
    if not chat_enabled():
        raise HTTPException(status_code=404, detail='Not Found')


def rate_limit(request: Request) -> None:
    per_ip = int(os.getenv('CHAT_RATE_LIMIT_PER_IP', '10'))        # per 10 minutes
    overall = int(os.getenv('CHAT_RATE_LIMIT_GLOBAL', '300'))      # per hour
    if not _per_ip.allow(_visitor(request), per_ip, 600) or not _overall.allow('all', overall, 3600):
        raise HTTPException(status_code=429, detail=RATE_MESSAGE, headers={'Retry-After': '120'})


# ── the agent
_shared: Dict[str, Any] = {}
_shared_lock = threading.Lock()


def _shared_parts():
    with _shared_lock:
        if 'client' not in _shared:
            import anthropic
            from database import Database
            from mcp_catalog import Catalog
            from routers.restaurants import _get_data_directory

            path = _get_data_directory() / 'where2eat.db'
            if not path.exists():
                raise RuntimeError('Catalog database is not available')
            _shared['catalog'] = Catalog(Database(str(path)))
            _shared['client'] = anthropic.Anthropic(timeout=60.0, max_retries=2)
        return _shared['client'], _shared['catalog']


def get_chat_agent():
    from chat_agent import DEFAULT_MODEL, ChatAgent
    from cost_ledger import CostLedger

    client, catalog = _shared_parts()
    return ChatAgent(
        client=client,
        catalog=catalog,
        ledger=CostLedger(),
        model=os.getenv('CHAT_MODEL', DEFAULT_MODEL),
        effort=os.getenv('CHAT_EFFORT', 'low'),
        monthly_budget_usd=float(os.getenv('CHAT_MONTHLY_BUDGET_USD', '5')),
    )


# ── routes
@router.get('/status', summary='Whether the web chat is available')
def chat_status():
    return {'enabled': chat_enabled()}


@router.post('', summary='Ask the where2eat assistant',
             dependencies=[Depends(require_enabled), Depends(rate_limit)])
def chat(body: ChatRequest, agent=Depends(get_chat_agent)):
    # Sync on purpose: the model call blocks, so FastAPI runs it in the thread pool.
    import anthropic
    from chat_agent import ChatBudgetExceeded

    history = [{'role': m.role, 'content': m.content} for m in body.messages]
    area = body.area.model_dump(exclude_none=True) if body.area else None
    try:
        result = agent.reply(history, area=area or None)
    except ChatBudgetExceeded:
        raise HTTPException(status_code=503, detail=BUDGET_MESSAGE)
    except anthropic.RateLimitError:
        logger.warning('Chat: Claude rate limited')
        raise HTTPException(status_code=503, detail=UNAVAILABLE_MESSAGE)
    except anthropic.APIStatusError as e:
        logger.warning('Chat: Claude API error %s', e.status_code)
        raise HTTPException(status_code=503, detail=UNAVAILABLE_MESSAGE)
    except anthropic.APIConnectionError:
        logger.warning('Chat: Claude API unreachable')
        raise HTTPException(status_code=503, detail=UNAVAILABLE_MESSAGE)
    return JSONResponse(result, headers={'Cache-Control': 'no-store'})
