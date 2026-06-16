"""AFS StockTrack backend — proxies AI natural-language commands through
Gemini 2.5 Flash via the Emergent LLM key, returning a structured JSON
action that the Expo client executes against Supabase.

All inventory state (loads, farms, stock_days, soft_bins, rebins, transactions,
profiles, auth) lives in the user's Supabase project. This backend is intentionally
thin — just AI parsing.
"""
import json
import logging
import os
import re
import tempfile
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.llm.openai.speech_to_text import OpenAISpeechToText
from fastapi import APIRouter, FastAPI, File, HTTPException, UploadFile
from pydantic import BaseModel
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

app = FastAPI(title="AFS StockTrack API")
api_router = APIRouter(prefix="/api")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("afs")


SYSTEM_PROMPT = """You are AFS StockTrack AI, a fruit bin inventory assistant for
Allies Fruit Supply (AFS), a fruit packing operation in South Africa.

The user manages daily bin stock loads grouped by farm.
Known farms: Colo Fresh, Groenkloof, C/Select, Citrus Select, GHS,
Olympus, Nordhoek, Select, AM Fresh, GHV.
Accept abbreviations and typos:
"colo"="Colo Fresh", "c select"="C/Select", "ghs"="GHS",
"groen"="Groenkloof", "amfresh"="AM Fresh".
Products: Oranges, Lemons, Nartjies (also spelled Naartjies).

Return ONLY a single valid JSON object.
No explanation. No markdown. No extra text. Only raw JSON.

{
  "action": "ADD_LOAD" | "DEDUCT" | "SOFT_BIN" | "REBIN" | "GET_BALANCE" | "END_DAY" | "EXPORT_PDF" | "QUERY" | "UNKNOWN",
  "farm": "matched farm name or null",
  "product": "Oranges" | "Lemons" | "Nartjies" | "Other" | null,
  "qty": number or null,
  "date_received": "YYYY-MM-DD or null",
  "fruit_sizes": "T40=6 | T48=19 or null",
  "parent_load_label": "L1 / L2 / OS or null",
  "view_mode": "CLOSING" | "FULL" | "DETAIL" | null,
  "note": "any extra detail or null",
  "message": "short friendly confirmation message"
}

Examples:

User: "add 78 bins oranges from c select"
{"action":"ADD_LOAD","farm":"C/Select","product":"Oranges","qty":78,"date_received":null,"fruit_sizes":null,"parent_load_label":null,"view_mode":null,"note":null,"message":"Added 78 bins of Oranges from C/Select"}

User: "we sold 18 bins colo fresh nartjies"
{"action":"DEDUCT","farm":"Colo Fresh","product":"Nartjies","qty":18,"date_received":null,"fruit_sizes":null,"parent_load_label":null,"view_mode":null,"note":"FIFO","message":"Deducting 18 Nartjies bins from Colo Fresh — oldest load first"}

User: "book 3 rebins on c select l1"
{"action":"REBIN","farm":"C/Select","product":null,"qty":3,"date_received":null,"fruit_sizes":null,"parent_load_label":"L1","view_mode":null,"note":null,"message":"Booked 3 rebins on C/Select L1"}

User: "2 soft bins groenkloof l2"
{"action":"SOFT_BIN","farm":"Groenkloof","product":null,"qty":2,"date_received":null,"fruit_sizes":null,"parent_load_label":"L2","view_mode":null,"note":null,"message":"Booked 2 soft bins on Groenkloof L2"}

User: "give me the stock balance"
{"action":"GET_BALANCE","farm":null,"product":null,"qty":null,"date_received":null,"fruit_sizes":null,"parent_load_label":null,"view_mode":"CLOSING","note":null,"message":"Here is today's closing balance"}

User: "end of day"
{"action":"END_DAY","farm":null,"product":null,"qty":null,"date_received":null,"fruit_sizes":null,"parent_load_label":null,"view_mode":null,"note":null,"message":"Starting end of day process..."}

User: "export pdf"
{"action":"EXPORT_PDF","farm":null,"product":null,"qty":null,"date_received":null,"fruit_sizes":null,"parent_load_label":null,"view_mode":null,"note":null,"message":"Generating PDF of today's balance..."}
"""


class AICommandRequest(BaseModel):
    text: str
    session_id: Optional[str] = None


class AICommandResponse(BaseModel):
    action: str
    farm: Optional[str] = None
    product: Optional[str] = None
    qty: Optional[float] = None
    date_received: Optional[str] = None
    fruit_sizes: Optional[str] = None
    parent_load_label: Optional[str] = None
    view_mode: Optional[str] = None
    note: Optional[str] = None
    message: str


def strip_json_fences(text: str) -> str:
    """Remove markdown code fences and isolate the first JSON object."""
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
    cleaned = re.sub(r"```\s*$", "", cleaned)
    # Grab the first { … } block in case the model added prose.
    match = re.search(r"\{.*\}", cleaned, re.DOTALL)
    return match.group(0) if match else cleaned


@api_router.get("/")
async def root():
    return {"service": "AFS StockTrack", "status": "ok"}


@api_router.get("/health")
async def health():
    return {
        "status": "healthy",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@api_router.post("/ai/command", response_model=AICommandResponse)
async def ai_command(req: AICommandRequest):
    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail="Empty command text")

    session_id = req.session_id or str(uuid.uuid4())
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=SYSTEM_PROMPT,
    ).with_model("gemini", "gemini-2.5-flash")

    try:
        raw = await chat.send_message(UserMessage(text=req.text))
    except Exception as exc:
        logger.exception("Gemini call failed")
        raise HTTPException(status_code=502, detail=f"AI provider error: {exc}") from exc

    cleaned = strip_json_fences(raw or "")
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError:
        logger.warning("Failed to parse AI JSON. Raw=%s", raw)
        return AICommandResponse(
            action="UNKNOWN",
            message="Sorry, I couldn't understand that. Try rephrasing.",
        )

    # Normalize action string
    action = (parsed.get("action") or "UNKNOWN").upper()
    valid_actions = {
        "ADD_LOAD", "DEDUCT", "SOFT_BIN", "REBIN",
        "GET_BALANCE", "END_DAY", "EXPORT_PDF", "QUERY", "UNKNOWN",
    }
    if action not in valid_actions:
        action = "UNKNOWN"

    return AICommandResponse(
        action=action,
        farm=parsed.get("farm"),
        product=parsed.get("product"),
        qty=parsed.get("qty"),
        date_received=parsed.get("date_received"),
        fruit_sizes=parsed.get("fruit_sizes"),
        parent_load_label=parsed.get("parent_load_label"),
        view_mode=parsed.get("view_mode"),
        note=parsed.get("note"),
        message=parsed.get("message") or "Done.",
    )


@api_router.post("/ai/transcribe")
async def ai_transcribe(file: UploadFile = File(...)):
    """Transcribe an audio file (m4a/mp3/wav/webm/...) via Whisper-1
    through the Emergent LLM key. Returns plain transcript text.
    """
    if not file:
        raise HTTPException(status_code=400, detail="Missing audio file")

    # Persist upload to a temp file so litellm/openai can read from disk.
    suffix = Path(file.filename or "audio.m4a").suffix.lower() or ".m4a"
    if suffix.lstrip(".") not in {"mp3", "mp4", "mpeg", "mpga", "m4a", "wav", "webm"}:
        suffix = ".m4a"

    tmp_path: Optional[str] = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            data = await file.read()
            tmp.write(data)
            tmp_path = tmp.name

        stt = OpenAISpeechToText(api_key=EMERGENT_LLM_KEY)
        with open(tmp_path, "rb") as fh:
            result = await stt.transcribe(file=fh, model="whisper-1", response_format="json")
        text = getattr(result, "text", None)
        if text is None and isinstance(result, dict):
            text = result.get("text")
        if not text:
            text = str(result)
        return {"text": text}
    except Exception as exc:
        logger.exception("Transcription failed")
        raise HTTPException(status_code=502, detail=f"Transcription error: {exc}") from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)
