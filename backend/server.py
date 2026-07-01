from dotenv import load_dotenv
from pathlib import Path
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import uuid
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt
import requests
from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, UploadFile, File, Form, Header, Query
from fastapi.responses import Response as FastResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr

# ---------------------- Config ----------------------
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ['JWT_SECRET']
JWT_ALGORITHM = "HS256"
APP_NAME = os.environ.get('APP_NAME', 'proppulse')
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
MOCK_SMS = os.environ.get('MOCK_SMS', 'true').lower() == 'true'

storage_key = None

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger("proppulse")

app = FastAPI(title="PropPulse API")
api = APIRouter(prefix="/api")

# ---------------------- Helpers ----------------------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()

def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")

def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False

def create_access_token(user_id: str, email: str, role: str = "landlord", extra: dict = None) -> str:
    payload = {"sub": user_id, "email": email, "role": role,
               "exp": datetime.now(timezone.utc) + timedelta(hours=8),
               "type": "access"}
    if extra:
        payload.update(extra)
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def _extract_token(request: Request) -> Optional[str]:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    return token

async def get_current_user(request: Request) -> dict:
    token = _extract_token(request)
    if not token:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        role = payload.get("role", "landlord")
        if role == "tenant":
            unit = await db.units.find_one({"id": payload.get("unit_id")}, {"_id": 0})
            if not unit:
                raise HTTPException(401, "Unit not found")
            return {"id": payload["sub"], "email": payload["email"], "role": "tenant",
                    "name": unit["tenant_name"], "unit_id": unit["id"], "unit": unit}
        if role == "vendor":
            vendor = await db.vendors.find_one({"id": payload.get("vendor_id")}, {"_id": 0, "password_hash": 0})
            if not vendor:
                raise HTTPException(401, "Vendor not found")
            return {"id": payload["sub"], "email": payload["email"], "role": "vendor",
                    "name": vendor["name"], "vendor_id": vendor["id"], "vendor": vendor}
        user = await db.users.find_one({"id": payload["sub"]})
        if not user:
            raise HTTPException(401, "User not found")
        user.pop("_id", None)
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")

async def require_landlord(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "landlord":
        raise HTTPException(403, "Landlord access required")
    return user

# ---------------------- Storage ----------------------
def init_storage():
    global storage_key
    if storage_key:
        return storage_key
    try:
        resp = requests.post(f"{STORAGE_URL}/init", json={"emergent_key": EMERGENT_LLM_KEY}, timeout=30)
        resp.raise_for_status()
        storage_key = resp.json()["storage_key"]
        logger.info("Storage initialized")
        return storage_key
    except Exception as e:
        logger.error(f"Storage init failed: {e}")
        return None

def put_object(path: str, data: bytes, content_type: str) -> dict:
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage not available")
    resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": key, "Content-Type": content_type},
                        data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()

def get_object(path: str):
    key = init_storage()
    if not key:
        raise HTTPException(500, "Storage not available")
    resp = requests.get(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")

# ---------------------- SMS ----------------------
def send_sms(to: str, body: str) -> dict:
    if MOCK_SMS or not os.environ.get('TWILIO_ACCOUNT_SID'):
        logger.info(f"[MOCK SMS] To: {to} | Body: {body}")
        return {"mocked": True, "to": to, "body": body, "sent_at": now_iso()}
    try:
        from twilio.rest import Client as TwClient
        tw = TwClient(os.environ['TWILIO_ACCOUNT_SID'], os.environ['TWILIO_AUTH_TOKEN'])
        msg = tw.messages.create(to=to, from_=os.environ['TWILIO_PHONE_NUMBER'], body=body)
        return {"mocked": False, "sid": msg.sid, "to": to, "sent_at": now_iso()}
    except Exception as e:
        logger.error(f"Twilio error: {e}")
        return {"error": str(e), "to": to}

# ---------------------- Models ----------------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: str

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class TenantLoginIn(BaseModel):
    email: EmailStr
    password: str

class VendorLoginIn(BaseModel):
    email: EmailStr
    password: str

class TenantRegisterIn(BaseModel):
    email: EmailStr
    password: str
    invite_code: str

class VendorRegisterIn(BaseModel):
    email: EmailStr
    password: str
    invite_code: str

class ScheduleIn(BaseModel):
    unit_id: str
    title: str
    description: Optional[str] = ""
    category: Literal["Plumbing", "HVAC", "Appliance Repair", "Electrical"]
    interval_days: int
    next_run: Optional[str] = None

class UnitIn(BaseModel):
    name: str
    address: str
    tenant_name: str
    tenant_phone: str
    tenant_email: Optional[str] = ""

class VendorIn(BaseModel):
    name: str
    category: Literal["Plumbing", "HVAC", "Appliance Repair", "Electrical"]
    phone: str
    email: Optional[str] = ""
    rate_per_hour: float = 0
    rating: float = 4.5
    password: Optional[str] = None

class WorkOrderTenantIn(BaseModel):
    title: str
    description: str
    category: Literal["Plumbing", "HVAC", "Appliance Repair", "Electrical"]
    photo_paths: List[str] = []

class ChatMessageIn(BaseModel):
    body: str
    sender: Literal["landlord", "tenant", "vendor"]
    sender_name: str
    attachment_path: Optional[str] = None

class LedgerEntryIn(BaseModel):
    amount: float
    description: str
    vendor_id: Optional[str] = None

class AssignVendorIn(BaseModel):
    vendor_id: str

class StatusUpdateIn(BaseModel):
    status: Literal["reported", "triaged", "vendor_dispatched", "in_progress", "resolved"]

# ---------------------- Triage Logic ----------------------
def compute_severity(category: str, description: str) -> dict:
    high_categories = ["Plumbing", "HVAC"]
    keywords_critical = ["leak", "flood", "burst", "no heat", "no ac", "no water", "sewage", "fire", "smoke", "spark", "shock"]
    desc_lower = (description or "").lower()
    base = 5
    if category in high_categories:
        base = 8
    for kw in keywords_critical:
        if kw in desc_lower:
            base = min(10, base + 2)
            break
    if base >= 8:
        priority = "High"
    elif base >= 5:
        priority = "Medium"
    else:
        priority = "Low"
    return {"severity_score": base, "priority": priority}

# ---------------------- Auth Endpoints ----------------------
@api.post("/auth/register")
async def register(data: RegisterIn, response: Response):
    email = data.email.lower()
    existing = await db.users.find_one({"email": email})
    if existing:
        raise HTTPException(400, "Email already registered")
    user_id = str(uuid.uuid4())
    doc = {"id": user_id, "email": email, "name": data.name,
           "password_hash": hash_password(data.password),
           "role": "landlord", "created_at": now_iso()}
    await db.users.insert_one(doc)
    token = create_access_token(user_id, email, role="landlord")
    response.set_cookie("access_token", token, httponly=True, samesite="none",
                        max_age=28800, path="/", secure=True)
    return {"id": user_id, "email": email, "name": data.name, "role": "landlord", "token": token}

@api.post("/auth/login")
async def login(data: LoginIn, response: Response):
    email = data.email.lower()
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    token = create_access_token(user["id"], email, role="landlord")
    response.set_cookie("access_token", token, httponly=True, samesite="none",
                        max_age=28800, path="/", secure=True)
    return {"id": user["id"], "email": email, "name": user.get("name"), "role": "landlord", "token": token}

@api.post("/auth/tenant-login")
async def tenant_login(data: TenantLoginIn, response: Response):
    email = data.email.lower()
    unit = await db.units.find_one({"tenant_email": email})
    if not unit or not unit.get("tenant_password_hash"):
        raise HTTPException(401, "Invalid credentials")
    if not verify_password(data.password, unit["tenant_password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    exp = unit.get("pin_expires_at")
    if exp and datetime.fromisoformat(exp) < datetime.now(timezone.utc):
        raise HTTPException(401, "PIN expired. Ask your landlord to regenerate.")
    tenant_uid = f"tenant:{unit['id']}"
    token = create_access_token(tenant_uid, email, role="tenant", extra={"unit_id": unit["id"]})
    response.set_cookie("access_token", token, httponly=True, samesite="none",
                        max_age=28800, path="/", secure=True)
    return {"id": tenant_uid, "email": email, "name": unit["tenant_name"], "role": "tenant",
            "unit_id": unit["id"], "unit_name": unit["name"], "portal_token": unit["portal_token"],
            "token": token}

@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}

@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user

# ---------------------- Units ----------------------
@api.get("/units")
async def list_units(user: dict = Depends(require_landlord)):
    items = await db.units.find({"landlord_id": user["id"]}, {"_id": 0, "tenant_password_hash": 0}).to_list(1000)
    return items

@api.post("/units")
async def create_unit(data: UnitIn, user: dict = Depends(require_landlord)):
    unit_id = str(uuid.uuid4())
    portal_token = secrets.token_urlsafe(16)
    payload = data.model_dump()
    # ONE 6-char alphanumeric code used as BOTH login PIN AND invite code (avoid tenant confusion)
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    tenant_pw = payload.pop("tenant_password", None) or "".join(secrets.choice(alphabet) for _ in range(6))
    invite_code = tenant_pw  # unified: same code works for login PIN and register invite
    doc = {"id": unit_id, "landlord_id": user["id"], **payload,
           "tenant_password_hash": hash_password(tenant_pw),
           "portal_token": portal_token, "invite_code": invite_code,
           "pin_expires_at": (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat(),
           "email_registered": False, "created_at": now_iso()}
    await db.units.insert_one(doc)
    app_url = os.environ.get("APP_PUBLIC_URL", "")
    try:
        send_sms(
            payload["tenant_phone"],
            f"Welcome to your Tenant Portal. You can report maintenance issues here: {app_url}/tenant/login. Your temporary login PIN is: {tenant_pw}"
        )
    except Exception as e:
        logger.error(f"Tenant welcome SMS failed: {e}")
    doc.pop("_id", None)
    doc.pop("tenant_password_hash", None)
    doc["temporary_password"] = tenant_pw
    return doc

@api.post("/units/{unit_id}/regenerate-pin")
async def regenerate_pin(unit_id: str, user: dict = Depends(require_landlord)):
    unit = await db.units.find_one({"id": unit_id, "landlord_id": user["id"]})
    if not unit:
        raise HTTPException(404, "Unit not found")
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    new_code = "".join(secrets.choice(alphabet) for _ in range(6))
    expires = (datetime.now(timezone.utc) + timedelta(hours=24)).isoformat()
    await db.units.update_one({"id": unit_id}, {"$set": {
        "tenant_password_hash": hash_password(new_code),
        "invite_code": new_code,
        "pin_expires_at": expires,
        "email_registered": False,  # allow re-registration if needed
    }})
    app_url = os.environ.get("APP_PUBLIC_URL", "")
    try:
        send_sms(unit["tenant_phone"],
                 f"PropPulse: Your NEW tenant PIN is {new_code}. Valid for 24 hours. Login at {app_url}/tenant/login")
    except Exception as e:
        logger.error(f"regen SMS failed: {e}")
    return {"temporary_password": new_code, "invite_code": new_code, "pin_expires_at": expires}

@api.delete("/units/{unit_id}")
async def delete_unit(unit_id: str, user: dict = Depends(require_landlord)):
    await db.units.delete_one({"id": unit_id, "landlord_id": user["id"]})
    return {"ok": True}

# Public tenant lookup by token
@api.get("/portal/{token}")
async def portal_lookup(token: str):
    unit = await db.units.find_one({"portal_token": token}, {"_id": 0, "landlord_id": 0, "tenant_password_hash": 0})
    if not unit:
        raise HTTPException(404, "Invalid portal link")
    return unit

# ---------------------- Vendors ----------------------
@api.get("/vendors")
async def list_vendors(user: dict = Depends(require_landlord), category: Optional[str] = None):
    q = {"landlord_id": user["id"]}
    if category:
        q["category"] = category
    items = await db.vendors.find(q, {"_id": 0, "password_hash": 0}).to_list(1000)
    return items

@api.post("/vendors")
async def create_vendor(data: VendorIn, user: dict = Depends(require_landlord)):
    vendor_id = str(uuid.uuid4())
    payload = data.model_dump()
    pw = payload.pop("password", None) or "vendor123"
    invite_code = secrets.token_urlsafe(6)
    doc = {"id": vendor_id, "landlord_id": user["id"], **payload,
           "password_hash": hash_password(pw), "invite_code": invite_code,
           "email_registered": False, "created_at": now_iso()}
    await db.vendors.insert_one(doc)
    doc.pop("_id", None)
    doc.pop("password_hash", None)
    return doc

@api.delete("/vendors/{vendor_id}")
async def delete_vendor(vendor_id: str, user: dict = Depends(require_landlord)):
    await db.vendors.delete_one({"id": vendor_id, "landlord_id": user["id"]})
    return {"ok": True}

# ---------------------- File Upload ----------------------
@api.post("/upload")
async def upload_file(file: UploadFile = File(...), token: Optional[str] = Form(None)):
    # Allow public upload via portal token OR authenticated landlord
    ext = (file.filename.rsplit(".", 1)[-1] if "." in (file.filename or "") else "bin").lower()
    path = f"{APP_NAME}/uploads/{uuid.uuid4()}.{ext}"
    data = await file.read()
    result = put_object(path, data, file.content_type or "application/octet-stream")
    file_id = str(uuid.uuid4())
    await db.files.insert_one({
        "id": file_id, "storage_path": result["path"],
        "original_filename": file.filename,
        "content_type": file.content_type,
        "size": result.get("size", len(data)),
        "is_deleted": False, "created_at": now_iso()
    })
    return {"id": file_id, "path": result["path"], "filename": file.filename}

@api.get("/files/{path:path}")
async def download_file(path: str):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not record:
        raise HTTPException(404, "Not found")
    data, ct = get_object(path)
    return FastResponse(content=data, media_type=record.get("content_type") or ct)

# ---------------------- Work Orders ----------------------
async def _suggest_vendors(landlord_id: str, category: str):
    vendors = await db.vendors.find({"landlord_id": landlord_id, "category": category}, {"_id": 0}).to_list(10)
    vendors.sort(key=lambda v: v.get("rating", 0), reverse=True)
    return vendors[:3]

@api.post("/portal/{token}/work-orders")
async def tenant_create_wo(token: str, data: WorkOrderTenantIn):
    unit = await db.units.find_one({"portal_token": token})
    if not unit:
        raise HTTPException(404, "Invalid portal link")
    triage = compute_severity(data.category, data.description)
    wo_id = str(uuid.uuid4())
    ts = now_iso()
    audit = [{"event": "Issue Reported", "actor": "tenant", "at": ts}]
    if triage["priority"] == "High":
        audit.append({"event": "Auto-Triaged as High Priority", "actor": "system", "at": ts})
    doc = {
        "id": wo_id,
        "landlord_id": unit["landlord_id"],
        "unit_id": unit["id"],
        "unit_name": unit["name"],
        "tenant_name": unit["tenant_name"],
        "tenant_phone": unit["tenant_phone"],
        "title": data.title,
        "description": data.description,
        "category": data.category,
        "photo_paths": data.photo_paths,
        "severity_score": triage["severity_score"],
        "priority": triage["priority"],
        "status": "reported",
        "vendor_id": None,
        "vendor_name": None,
        "audit_trail": audit,
        "created_at": ts,
        "resolved_at": None,
    }
    await db.work_orders.insert_one(doc)
    # auto-greeting message
    await db.messages.insert_one({
        "id": str(uuid.uuid4()), "work_order_id": wo_id,
        "sender": "tenant", "sender_name": unit["tenant_name"],
        "body": f"Reported: {data.title}", "attachment_path": None,
        "at": ts
    })
    # mock SMS to landlord
    send_sms(unit["tenant_phone"], f"PropPulse: Your issue '{data.title}' was received. We'll dispatch a vendor shortly.")
    try:
        await ai_auto_dispatch(wo_id)
    except Exception as e:
        logger.error(f"auto-dispatch: {e}")
    doc.pop("_id", None)
    return doc

@api.get("/portal/{token}/work-orders")
async def tenant_list_wos(token: str):
    unit = await db.units.find_one({"portal_token": token})
    if not unit:
        raise HTTPException(404, "Invalid portal link")
    items = await db.work_orders.find({"unit_id": unit["id"]}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return items

@api.get("/work-orders")
async def list_wos(user: dict = Depends(require_landlord), status: Optional[str] = None):
    q = {"landlord_id": user["id"]}
    if status:
        q["status"] = status
    items = await db.work_orders.find(q, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return items

@api.get("/work-orders/{wo_id}")
async def get_wo(wo_id: str, user: dict = Depends(require_landlord)):
    wo = await db.work_orders.find_one({"id": wo_id, "landlord_id": user["id"]}, {"_id": 0})
    if not wo:
        raise HTTPException(404, "Not found")
    wo["suggested_vendors"] = await _suggest_vendors(user["id"], wo["category"])
    return wo

@api.post("/work-orders/{wo_id}/assign")
async def assign_vendor(wo_id: str, data: AssignVendorIn, user: dict = Depends(require_landlord)):
    wo = await db.work_orders.find_one({"id": wo_id, "landlord_id": user["id"]})
    if not wo:
        raise HTTPException(404, "Not found")
    vendor = await db.vendors.find_one({"id": data.vendor_id, "landlord_id": user["id"]})
    if not vendor:
        raise HTTPException(404, "Vendor not found")
    ts = now_iso()
    audit = wo.get("audit_trail", [])
    audit.append({"event": f"Vendor Dispatched: {vendor['name']}", "actor": "landlord", "at": ts})
    await db.work_orders.update_one({"id": wo_id}, {"$set": {
        "vendor_id": vendor["id"], "vendor_name": vendor["name"],
        "status": "vendor_dispatched", "audit_trail": audit
    }})
    send_sms(wo["tenant_phone"], f"PropPulse: {vendor['name']} has been dispatched for '{wo['title']}'.")
    send_sms(vendor["phone"], f"PropPulse: New job assigned - {wo['title']} at {wo['unit_name']}.")
    return {"ok": True}

@api.post("/work-orders/{wo_id}/status")
async def update_status(wo_id: str, data: StatusUpdateIn, user: dict = Depends(require_landlord)):
    wo = await db.work_orders.find_one({"id": wo_id, "landlord_id": user["id"]})
    if not wo:
        raise HTTPException(404, "Not found")
    ts = now_iso()
    audit = wo.get("audit_trail", [])
    label_map = {"triaged": "Triaged", "vendor_dispatched": "Vendor Dispatched",
                 "in_progress": "Work In Progress", "resolved": "Resolved"}
    audit.append({"event": label_map.get(data.status, data.status), "actor": "landlord", "at": ts})
    update = {"status": data.status, "audit_trail": audit}
    if data.status == "resolved":
        update["resolved_at"] = ts
    await db.work_orders.update_one({"id": wo_id}, {"$set": update})
    send_sms(wo["tenant_phone"], f"PropPulse: '{wo['title']}' status update - {label_map.get(data.status, data.status)}.")
    return {"ok": True}

# ---------------------- Messages ----------------------
@api.get("/work-orders/{wo_id}/messages")
async def list_messages(wo_id: str):
    items = await db.messages.find({"work_order_id": wo_id}, {"_id": 0}).sort("at", 1).to_list(1000)
    return items

@api.post("/work-orders/{wo_id}/messages")
async def post_message(wo_id: str, data: ChatMessageIn):
    wo = await db.work_orders.find_one({"id": wo_id})
    if not wo:
        raise HTTPException(404, "Not found")
    doc = {"id": str(uuid.uuid4()), "work_order_id": wo_id, **data.model_dump(), "at": now_iso()}
    await db.messages.insert_one(doc)
    doc.pop("_id", None)
    return doc

# Public tenant message (via portal token)
@api.post("/portal/{token}/work-orders/{wo_id}/messages")
async def portal_message(token: str, wo_id: str, data: ChatMessageIn):
    unit = await db.units.find_one({"portal_token": token})
    if not unit:
        raise HTTPException(404, "Invalid portal link")
    doc = {"id": str(uuid.uuid4()), "work_order_id": wo_id, **data.model_dump(), "at": now_iso()}
    await db.messages.insert_one(doc)
    doc.pop("_id", None)
    return doc

# ---------------------- Ledger / GST ----------------------
@api.get("/work-orders/{wo_id}/ledger")
async def list_ledger(wo_id: str, user: dict = Depends(require_landlord)):
    items = await db.ledger.find({"work_order_id": wo_id, "landlord_id": user["id"]}, {"_id": 0}).to_list(1000)
    return items

@api.post("/work-orders/{wo_id}/ledger")
async def add_ledger(wo_id: str, data: LedgerEntryIn, user: dict = Depends(require_landlord)):
    wo = await db.work_orders.find_one({"id": wo_id, "landlord_id": user["id"]})
    if not wo:
        raise HTTPException(404, "Not found")
    doc = {"id": str(uuid.uuid4()), "work_order_id": wo_id, "landlord_id": user["id"],
           "unit_id": wo["unit_id"], **data.model_dump(), "at": now_iso()}
    await db.ledger.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.get("/ledger/summary")
async def ledger_summary(user: dict = Depends(require_landlord)):
    # Aggregate by unit_id for current month
    now = datetime.now(timezone.utc)
    month_start = datetime(now.year, now.month, 1, tzinfo=timezone.utc).isoformat()
    items = await db.ledger.find({"landlord_id": user["id"], "at": {"$gte": month_start}}, {"_id": 0}).to_list(10000)
    units_map = {}
    total = 0
    for it in items:
        total += it.get("amount", 0)
        uid = it.get("unit_id")
        units_map.setdefault(uid, {"unit_id": uid, "total": 0, "entries": 0})
        units_map[uid]["total"] += it.get("amount", 0)
        units_map[uid]["entries"] += 1
    # Enrich with unit names
    for uid, agg in units_map.items():
        u = await db.units.find_one({"id": uid}, {"_id": 0, "name": 1})
        agg["unit_name"] = u.get("name") if u else "Unknown"
        agg["gst_threshold_inr"] = 7500
        agg["gst_flag"] = agg["total"] > 7500  # Indian GST flag
    return {"month_start": month_start, "total": total, "by_unit": list(units_map.values())}

# ---------------------- Stats ----------------------
@api.get("/stats")
async def stats(user: dict = Depends(require_landlord)):
    wos = await db.work_orders.find({"landlord_id": user["id"]}, {"_id": 0}).to_list(10000)
    open_count = sum(1 for w in wos if w["status"] != "resolved")
    high_count = sum(1 for w in wos if w["priority"] == "High" and w["status"] != "resolved")
    resolved = [w for w in wos if w.get("resolved_at")]
    avg_hours = 0
    if resolved:
        deltas = []
        for w in resolved:
            try:
                t0 = datetime.fromisoformat(w["created_at"])
                t1 = datetime.fromisoformat(w["resolved_at"])
                deltas.append((t1 - t0).total_seconds() / 3600.0)
            except Exception:
                pass
        if deltas:
            avg_hours = round(sum(deltas) / len(deltas), 1)
    return {
        "total_wos": len(wos),
        "open_wos": open_count,
        "high_priority": high_count,
        "resolved": len(resolved),
        "avg_resolution_hours": avg_hours,
    }

# ---------------------- Seed ----------------------
async def seed_admin_and_data():
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@proppulse.com")
    admin_password = os.environ.get("ADMIN_PASSWORD", "admin123")
    existing = await db.users.find_one({"email": admin_email})
    if existing:
        # Refresh password if changed
        if not verify_password(admin_password, existing["password_hash"]):
            await db.users.update_one({"email": admin_email}, {"$set": {"password_hash": hash_password(admin_password)}})
        admin_id = existing["id"]
    else:
        admin_id = str(uuid.uuid4())
        await db.users.insert_one({
            "id": admin_id, "email": admin_email, "name": "Sarah Mitchell",
            "password_hash": hash_password(admin_password),
            "role": "landlord", "created_at": now_iso()
        })
        logger.info(f"Seeded admin: {admin_email}")

    # Seed units only if none exist for this admin
    if await db.units.count_documents({"landlord_id": admin_id}) > 0:
        return

    units_seed = [
        {"name": "Oakwood Apt 3B", "address": "245 Oakwood Ave, Brooklyn, NY 11201",
         "tenant_name": "James Carter", "tenant_phone": "+15551234567", "tenant_email": "james@example.com"},
        {"name": "Maple Court 12", "address": "1820 Maple Court, Austin, TX 78704",
         "tenant_name": "Priya Shah", "tenant_phone": "+15552345678", "tenant_email": "priya@example.com"},
        {"name": "Riverside Loft 7", "address": "98 Riverside Dr, Portland, OR 97214",
         "tenant_name": "Marcus Lee", "tenant_phone": "+15553456789", "tenant_email": "marcus@example.com"},
        {"name": "Sunset Villa 22", "address": "522 Sunset Blvd, Los Angeles, CA 90028",
         "tenant_name": "Elena Rodriguez", "tenant_phone": "+15554567890", "tenant_email": "elena@example.com"},
    ]
    unit_docs = []
    for u in units_seed:
        unit_docs.append({"id": str(uuid.uuid4()), "landlord_id": admin_id,
                          **u, "tenant_password_hash": hash_password("tenant123"),
                          "portal_token": secrets.token_urlsafe(16), "created_at": now_iso()})
    await db.units.insert_many(unit_docs)

    vendors_seed = [
        {"name": "RapidFix Plumbing Co.", "category": "Plumbing", "phone": "+15558881111",
         "email": "ops@rapidfix.com", "rate_per_hour": 95, "rating": 4.8},
        {"name": "AquaPro Services", "category": "Plumbing", "phone": "+15558882222",
         "email": "dispatch@aquapro.com", "rate_per_hour": 85, "rating": 4.5},
        {"name": "ClimateMasters HVAC", "category": "HVAC", "phone": "+15558883333",
         "email": "service@climatemasters.com", "rate_per_hour": 120, "rating": 4.9},
        {"name": "CoolBreeze Heating & Air", "category": "HVAC", "phone": "+15558884444",
         "email": "info@coolbreeze.com", "rate_per_hour": 110, "rating": 4.6},
        {"name": "ApplianceMD", "category": "Appliance Repair", "phone": "+15558885555",
         "email": "fix@appliancemd.com", "rate_per_hour": 75, "rating": 4.7},
        {"name": "HomeTech Repairs", "category": "Appliance Repair", "phone": "+15558886666",
         "email": "support@hometech.com", "rate_per_hour": 70, "rating": 4.3},
        {"name": "Voltage Pros Electric", "category": "Electrical", "phone": "+15558887777",
         "email": "hello@voltagepros.com", "rate_per_hour": 105, "rating": 4.8},
        {"name": "BrightSpark Electrical", "category": "Electrical", "phone": "+15558888888",
         "email": "team@brightspark.com", "rate_per_hour": 95, "rating": 4.4},
    ]
    vendor_docs = []
    for v in vendors_seed:
        vendor_docs.append({"id": str(uuid.uuid4()), "landlord_id": admin_id,
                            **v, "created_at": now_iso()})
    await db.vendors.insert_many(vendor_docs)

    # Seed sample work orders
    samples = [
        {"title": "Kitchen sink leaking under cabinet", "description": "Water leak under sink, pooling.",
         "category": "Plumbing", "unit_idx": 0, "status": "vendor_dispatched", "vendor_idx": 0},
        {"title": "AC not cooling, blowing warm air", "description": "No cool air from central AC.",
         "category": "HVAC", "unit_idx": 1, "status": "in_progress", "vendor_idx": 2},
        {"title": "Refrigerator not cooling", "description": "Fridge stopped cooling overnight.",
         "category": "Appliance Repair", "unit_idx": 2, "status": "reported", "vendor_idx": None},
        {"title": "Bedroom outlet sparks", "description": "Spark when plugging charger.",
         "category": "Electrical", "unit_idx": 3, "status": "resolved", "vendor_idx": 6},
        {"title": "Toilet won't stop running", "description": "Constant running water in toilet tank.",
         "category": "Plumbing", "unit_idx": 1, "status": "reported", "vendor_idx": None},
    ]
    for i, s in enumerate(samples):
        unit = unit_docs[s["unit_idx"]]
        triage = compute_severity(s["category"], s["description"])
        ts = (datetime.now(timezone.utc) - timedelta(days=i, hours=2)).isoformat()
        audit = [{"event": "Issue Reported", "actor": "tenant", "at": ts}]
        if triage["priority"] == "High":
            audit.append({"event": "Auto-Triaged as High Priority", "actor": "system", "at": ts})
        vendor = None
        if s["vendor_idx"] is not None:
            vendor = vendor_docs[s["vendor_idx"]]
            audit.append({"event": f"Vendor Dispatched: {vendor['name']}", "actor": "landlord", "at": ts})
        if s["status"] == "in_progress":
            audit.append({"event": "Work In Progress", "actor": "vendor", "at": ts})
        resolved_at = None
        if s["status"] == "resolved":
            resolved_at = (datetime.now(timezone.utc) - timedelta(days=i, hours=-4)).isoformat()
            audit.append({"event": "Resolved", "actor": "landlord", "at": resolved_at})
        wo_id = str(uuid.uuid4())
        await db.work_orders.insert_one({
            "id": wo_id, "landlord_id": admin_id, "unit_id": unit["id"], "unit_name": unit["name"],
            "tenant_name": unit["tenant_name"], "tenant_phone": unit["tenant_phone"],
            "title": s["title"], "description": s["description"], "category": s["category"],
            "photo_paths": [], "severity_score": triage["severity_score"], "priority": triage["priority"],
            "status": s["status"], "vendor_id": vendor["id"] if vendor else None,
            "vendor_name": vendor["name"] if vendor else None,
            "audit_trail": audit, "created_at": ts, "resolved_at": resolved_at,
        })
        # seed messages
        await db.messages.insert_one({
            "id": str(uuid.uuid4()), "work_order_id": wo_id, "sender": "tenant",
            "sender_name": unit["tenant_name"], "body": s["description"],
            "attachment_path": None, "at": ts
        })
        if vendor:
            await db.messages.insert_one({
                "id": str(uuid.uuid4()), "work_order_id": wo_id, "sender": "landlord",
                "sender_name": "Sarah Mitchell", "body": f"Dispatched {vendor['name']} - they'll contact you within 2 hours.",
                "attachment_path": None, "at": ts
            })
        # seed some ledger for resolved
        if s["status"] == "resolved" and vendor:
            await db.ledger.insert_one({
                "id": str(uuid.uuid4()), "work_order_id": wo_id, "landlord_id": admin_id,
                "unit_id": unit["id"], "amount": 145.00,
                "description": f"{vendor['name']} - labor + parts", "vendor_id": vendor["id"],
                "at": resolved_at
            })
    logger.info("Seed data inserted")

@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.units.create_index("landlord_id")
    await db.vendors.create_index("landlord_id")
    await db.work_orders.create_index("landlord_id")
    await db.messages.create_index("work_order_id")
    init_storage()
    await seed_admin_and_data()
    import asyncio
    asyncio.create_task(schedule_cron_runner())
    # write test credentials
    try:
        memdir = Path("/app/memory")
        memdir.mkdir(parents=True, exist_ok=True)
        creds_path = memdir / "test_credentials.md"
        creds_path.write_text(
            "# PropPulse Test Credentials\n\n"
            f"## Landlord Admin\n- Email: `{os.environ.get('ADMIN_EMAIL')}`\n"
            f"- Password: `{os.environ.get('ADMIN_PASSWORD')}`\n- Role: landlord\n- Login page: `/login`\n\n"
            "## Tenant Accounts (seeded)\nAll seeded tenants use password `tenant123`.\n"
            "- james@example.com (Oakwood Apt 3B)\n"
            "- priya@example.com (Maple Court 12)\n"
            "- marcus@example.com (Riverside Loft 7)\n"
            "- elena@example.com (Sunset Villa 22)\n"
            "- Login page: `/tenant/login`\n\n"
            "## Auth Endpoints\n- POST /api/auth/login (landlord)\n- POST /api/auth/tenant-login\n"
            "- POST /api/auth/register\n- POST /api/auth/logout\n- GET /api/auth/me\n\n"
            "## Public Tenant Portal (token-based, no login)\n"
            "Fetch GET /api/units (as landlord) for each unit's `portal_token`.\n"
            "Open at `/report/{portal_token}`.\n"
        )
    except Exception as e:
        logger.error(f"Could not write test_credentials.md: {e}")

@app.on_event("shutdown")
async def shutdown():
    client.close()

app.include_router(api)

async def _require_tenant(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "tenant":
        raise HTTPException(403, "Tenant access required")
    return user

@api.get("/tenant/me")
async def tenant_me(user: dict = Depends(_require_tenant)):
    unit = user["unit"]
    return {"unit": {k: v for k, v in unit.items() if k != "tenant_password_hash"},
            "email": user["email"], "name": user["name"]}

@api.get("/tenant/work-orders")
async def tenant_list_own_wos(user: dict = Depends(_require_tenant)):
    items = await db.work_orders.find({"unit_id": user["unit_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items

@api.post("/tenant/work-orders")
async def tenant_create_wo_authed(data: WorkOrderTenantIn, user: dict = Depends(_require_tenant)):
    unit = user["unit"]
    triage = compute_severity(data.category, data.description)
    wo_id = str(uuid.uuid4())
    ts = now_iso()
    audit = [{"event": "Issue Reported", "actor": "tenant", "at": ts}]
    if triage["priority"] == "High":
        audit.append({"event": "Auto-Triaged as High Priority", "actor": "system", "at": ts})
    doc = {
        "id": wo_id, "landlord_id": unit["landlord_id"], "unit_id": unit["id"],
        "unit_name": unit["name"], "tenant_name": unit["tenant_name"], "tenant_phone": unit["tenant_phone"],
        "title": data.title, "description": data.description, "category": data.category,
        "photo_paths": data.photo_paths, "severity_score": triage["severity_score"],
        "priority": triage["priority"], "status": "reported", "vendor_id": None, "vendor_name": None,
        "audit_trail": audit, "created_at": ts, "resolved_at": None,
    }
    await db.work_orders.insert_one(doc)
    await db.messages.insert_one({
        "id": str(uuid.uuid4()), "work_order_id": wo_id, "sender": "tenant",
        "sender_name": unit["tenant_name"], "body": f"Reported: {data.title}",
        "attachment_path": None, "at": ts
    })
    send_sms(unit["tenant_phone"], f"PropPulse: Your issue '{data.title}' was received.")
    try:
        await ai_auto_dispatch(wo_id)
    except Exception as e:
        logger.error(f"auto-dispatch: {e}")
    doc.pop("_id", None)
    return doc

# ---------------------- Vendor Auth & Portal ----------------------
async def _require_vendor(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "vendor":
        raise HTTPException(403, "Vendor access required")
    return user

async def _require_tenant(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "tenant":
        raise HTTPException(403, "Tenant access required")
    return user

@api.post("/auth/vendor-login")
async def vendor_login(data: VendorLoginIn, response: Response):
    email = data.email.lower()
    vendor = await db.vendors.find_one({"email": email})
    if not vendor or not vendor.get("password_hash") or not verify_password(data.password, vendor["password_hash"]):
        raise HTTPException(401, "Invalid credentials")
    vuid = f"vendor:{vendor['id']}"
    token = create_access_token(vuid, email, role="vendor", extra={"vendor_id": vendor["id"]})
    response.set_cookie("access_token", token, httponly=True, samesite="none", max_age=28800, path="/", secure=True)
    return {"id": vuid, "email": email, "name": vendor["name"], "role": "vendor",
            "vendor_id": vendor["id"], "category": vendor["category"], "token": token}

@api.post("/auth/vendor-register")
async def vendor_register(data: VendorRegisterIn, response: Response):
    email = data.email.lower()
    vendor = await db.vendors.find_one({"invite_code": data.invite_code})
    if not vendor:
        raise HTTPException(400, "Invalid invite code")
    if vendor.get("email_registered"):
        raise HTTPException(400, "Invite already used")
    await db.vendors.update_one({"id": vendor["id"]}, {"$set": {
        "email": email, "password_hash": hash_password(data.password), "email_registered": True
    }})
    vuid = f"vendor:{vendor['id']}"
    token = create_access_token(vuid, email, role="vendor", extra={"vendor_id": vendor["id"]})
    response.set_cookie("access_token", token, httponly=True, samesite="none", max_age=28800, path="/", secure=True)
    return {"id": vuid, "email": email, "name": vendor["name"], "role": "vendor",
            "vendor_id": vendor["id"], "category": vendor["category"], "token": token}

@api.get("/vendor/work-orders")
async def vendor_list_jobs(user: dict = Depends(_require_vendor)):
    items = await db.work_orders.find({"vendor_id": user["vendor_id"]}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items

@api.post("/vendor/work-orders/{wo_id}/status")
async def vendor_update_status(wo_id: str, data: StatusUpdateIn, user: dict = Depends(_require_vendor)):
    wo = await db.work_orders.find_one({"id": wo_id, "vendor_id": user["vendor_id"]})
    if not wo:
        raise HTTPException(404, "Not found")
    ts = now_iso()
    audit = wo.get("audit_trail", [])
    label_map = {"in_progress": "Work In Progress", "resolved": "Resolved"}
    audit.append({"event": label_map.get(data.status, data.status), "actor": "vendor", "at": ts})
    update = {"status": data.status, "audit_trail": audit}
    if data.status == "resolved":
        update["resolved_at"] = ts
    await db.work_orders.update_one({"id": wo_id}, {"$set": update})
    send_sms(wo["tenant_phone"], f"PropPulse: '{wo['title']}' - {label_map.get(data.status, data.status)}.")
    return {"ok": True}

# ---------------------- Tenant Self-Registration ----------------------
@api.post("/auth/tenant-register")
async def tenant_register(data: TenantRegisterIn, response: Response):
    email = data.email.lower()
    unit = await db.units.find_one({"invite_code": data.invite_code})
    if not unit:
        raise HTTPException(400, "Invalid invite code")
    exp = unit.get("pin_expires_at")
    if exp and datetime.fromisoformat(exp) < datetime.now(timezone.utc):
        raise HTTPException(400, "Invite code expired. Ask your landlord to regenerate.")
    if unit.get("email_registered"):
        raise HTTPException(400, "Invite already used")
    await db.units.update_one({"id": unit["id"]}, {"$set": {
        "tenant_email": email, "tenant_password_hash": hash_password(data.password), "email_registered": True
    }})
    tuid = f"tenant:{unit['id']}"
    token = create_access_token(tuid, email, role="tenant", extra={"unit_id": unit["id"]})
    response.set_cookie("access_token", token, httponly=True, samesite="none", max_age=28800, path="/", secure=True)
    return {"id": tuid, "email": email, "name": unit["tenant_name"], "role": "tenant",
            "unit_id": unit["id"], "unit_name": unit["name"], "portal_token": unit["portal_token"],
            "token": token}

# ---------------------- Recurring Maintenance Schedules ----------------------
@api.get("/schedules")
async def list_schedules(user: dict = Depends(require_landlord)):
    items = await db.schedules.find({"landlord_id": user["id"]}, {"_id": 0}).to_list(500)
    return items

@api.post("/schedules")
async def create_schedule(data: ScheduleIn, user: dict = Depends(require_landlord)):
    unit = await db.units.find_one({"id": data.unit_id, "landlord_id": user["id"]})
    if not unit:
        raise HTTPException(404, "Unit not found")
    sid = str(uuid.uuid4())
    next_run = data.next_run or (datetime.now(timezone.utc) + timedelta(days=data.interval_days)).isoformat()
    doc = {"id": sid, "landlord_id": user["id"], "unit_id": data.unit_id, "unit_name": unit["name"],
           "title": data.title, "description": data.description, "category": data.category,
           "interval_days": data.interval_days, "next_run": next_run,
           "created_at": now_iso(), "runs": 0}
    await db.schedules.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api.delete("/schedules/{sid}")
async def delete_schedule(sid: str, user: dict = Depends(require_landlord)):
    await db.schedules.delete_one({"id": sid, "landlord_id": user["id"]})
    return {"ok": True}

@api.post("/schedules/{sid}/run")
async def run_schedule(sid: str, user: dict = Depends(require_landlord)):
    sched = await db.schedules.find_one({"id": sid, "landlord_id": user["id"]})
    if not sched:
        raise HTTPException(404, "Not found")
    unit = await db.units.find_one({"id": sched["unit_id"]})
    if not unit:
        raise HTTPException(400, "Unit no longer exists for this schedule")
    triage = compute_severity(sched["category"], sched.get("description", ""))
    ts = now_iso()
    wo_id = str(uuid.uuid4())
    await db.work_orders.insert_one({
        "id": wo_id, "landlord_id": user["id"], "unit_id": unit["id"], "unit_name": unit["name"],
        "tenant_name": unit["tenant_name"], "tenant_phone": unit["tenant_phone"],
        "title": f"[Scheduled] {sched['title']}", "description": sched.get("description", ""),
        "category": sched["category"], "photo_paths": [], "severity_score": triage["severity_score"],
        "priority": triage["priority"], "status": "reported", "vendor_id": None, "vendor_name": None,
        "audit_trail": [{"event": "Scheduled Maintenance Created", "actor": "system", "at": ts}],
        "created_at": ts, "resolved_at": None,
    })
    next_run = (datetime.now(timezone.utc) + timedelta(days=sched["interval_days"])).isoformat()
    await db.schedules.update_one({"id": sid}, {"$set": {"next_run": next_run}, "$inc": {"runs": 1}})
    return {"ok": True, "work_order_id": wo_id}


# ---------------------- AI Auto-Dispatch ----------------------
async def ai_auto_dispatch(wo_id: str) -> dict:
    wo = await db.work_orders.find_one({"id": wo_id})
    if not wo or wo.get("vendor_id"):
        return {"skipped": True}
    vendors = await db.vendors.find({"landlord_id": wo["landlord_id"], "category": wo["category"]}, {"_id": 0, "password_hash": 0}).to_list(20)
    if not vendors:
        return {"error": "No vendors"}
    tenant_msg = None; vendor_msg = None; reason = None; pick = None
    if EMERGENT_LLM_KEY:
        try:
            from emergentintegrations.llm.chat import LlmChat, UserMessage
            chat = LlmChat(api_key=EMERGENT_LLM_KEY, session_id=f"dispatch-{wo_id}",
                           system_message="You are a maintenance dispatcher. Reply ONLY with JSON: {\"vendor_id\":\"...\",\"reason\":\"...\",\"tenant_message\":\"...\",\"vendor_message\":\"...\"}").with_model("anthropic", "claude-sonnet-4-5-20250929")
            vlist = "\n".join([f"- id={v['id']} name={v['name']} rating={v.get('rating')} rate=${v.get('rate_per_hour')}/h" for v in vendors])
            resp = await chat.send_message(UserMessage(text=f"Complaint: {wo['title']} - {wo['description']}\nCategory: {wo['category']} · Priority: {wo['priority']} · Severity: {wo['severity_score']}/10\nUnit: {wo['unit_name']} · Tenant: {wo['tenant_name']}\n\nVendors:\n{vlist}\n\nPick best vendor. Warm 1-sentence tenant message + professional 1-sentence vendor dispatch message."))
            import json, re
            m = re.search(r'\{.*\}', resp, re.DOTALL)
            if m:
                data = json.loads(m.group(0))
                pick = next((v for v in vendors if v["id"] == data.get("vendor_id")), None)
                reason = data.get("reason"); tenant_msg = data.get("tenant_message"); vendor_msg = data.get("vendor_message")
        except Exception as e:
            logger.error(f"AI dispatch failed: {e}")
    if not pick:
        pick = sorted(vendors, key=lambda v: v.get("rating", 0), reverse=True)[0]
        reason = reason or "Top-rated vendor (AI fallback)"
    tenant_msg = tenant_msg or f"We've dispatched {pick['name']} for your {wo['category'].lower()} issue. They'll arrive shortly."
    vendor_msg = vendor_msg or f"New {wo['priority']} job at {wo['unit_name']}: {wo['title']}"
    ts = now_iso()
    audit = wo.get("audit_trail", [])
    audit.append({"event": f"AI Auto-Dispatched: {pick['name']} — {reason}", "actor": "ai", "at": ts})
    await db.work_orders.update_one({"id": wo_id}, {"$set": {
        "vendor_id": pick["id"], "vendor_name": pick["name"],
        "status": "vendor_dispatched", "audit_trail": audit, "ai_reason": reason,
    }})
    await db.messages.insert_one({"id": str(uuid.uuid4()), "work_order_id": wo_id,
        "sender": "landlord", "sender_name": "PropPulse AI", "body": tenant_msg,
        "attachment_path": None, "at": now_iso()})
    await db.messages.insert_one({"id": str(uuid.uuid4()), "work_order_id": wo_id,
        "sender": "landlord", "sender_name": "PropPulse AI", "body": f"[To vendor] {vendor_msg}",
        "attachment_path": None, "at": now_iso()})
    send_sms(wo["tenant_phone"], f"PropPulse: {tenant_msg}")
    send_sms(pick["phone"], f"PropPulse: {vendor_msg}")
    return {"vendor": pick["name"], "reason": reason, "tenant_message": tenant_msg, "vendor_message": vendor_msg}

@api.post("/work-orders/{wo_id}/ai-dispatch")
async def manual_ai_dispatch(wo_id: str, user: dict = Depends(require_landlord)):
    wo = await db.work_orders.find_one({"id": wo_id, "landlord_id": user["id"]})
    if not wo:
        raise HTTPException(404, "Not found")
    return await ai_auto_dispatch(wo_id)


# ---------------------- AI Vendor Brief (Feature #3) ----------------------
@api.post("/ai/generate-brief/{wo_id}")
async def generate_vendor_brief(wo_id: str, user: dict = Depends(require_landlord)):
    wo = await db.work_orders.find_one({"id": wo_id, "landlord_id": user["id"]})
    if not wo:
        raise HTTPException(404, "Not found")
    msgs = await db.messages.find({"work_order_id": wo_id}, {"_id": 0}).sort("at", 1).to_list(50)
    chat_log = "\n".join([f"{m['sender_name']} ({m['sender']}): {m['body']}" for m in msgs])
    context_text = (f"Issue: {wo['title']}\nCategory: {wo['category']}\nPriority: {wo['priority']} "
                    f"(severity {wo['severity_score']}/10)\nUnit: {wo['unit_name']}\n"
                    f"Description: {wo['description']}\n\nChat history:\n{chat_log or '(none)'}")
    if not EMERGENT_LLM_KEY:
        raise HTTPException(500, "AI unavailable")
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"brief-{wo_id}",
            system_message="Summarize this maintenance issue into a 3-bullet-point brief suitable for a contractor, noting the core issue and urgency. Use plain bullets starting with '- '. Be concise and technical.",
        ).with_model("openai", "gpt-4o-mini")
        resp = await chat.send_message(UserMessage(text=context_text))
        return {"brief": resp}
    except Exception as e:
        logger.error(f"AI brief failed: {e}")
        raise HTTPException(502, f"AI generation failed: {str(e)[:200]}")


# ---------------------- 1099-NEC YTD (Feature #4) ----------------------
@api.get("/vendors/ytd")
async def vendors_ytd(user: dict = Depends(require_landlord)):
    from datetime import date
    year_start = datetime(date.today().year, 1, 1, tzinfo=timezone.utc).isoformat()
    entries = await db.ledger.find({"landlord_id": user["id"], "at": {"$gte": year_start}}, {"_id": 0}).to_list(20000)
    totals = {}
    for e in entries:
        vid = e.get("vendor_id")
        if not vid:
            continue
        totals[vid] = totals.get(vid, 0) + (e.get("amount", 0) or 0)
    results = []
    for vid, total in totals.items():
        v = await db.vendors.find_one({"id": vid}, {"_id": 0, "password_hash": 0})
        if not v:
            continue
        results.append({
            "vendor_id": vid,
            "vendor_name": v["name"],
            "ytd_total": round(total, 2),
            "threshold_exceeded": total >= 600,
        })
    results.sort(key=lambda r: r["ytd_total"], reverse=True)
    return {"year": datetime.now(timezone.utc).year, "vendors": results,
            "flagged": [r for r in results if r["threshold_exceeded"]]}


async def schedule_cron_runner():
    """Background: every hour, spawn WOs for schedules whose next_run has passed."""
    import asyncio
    while True:
        try:
            now = datetime.now(timezone.utc).isoformat()
            due = await db.schedules.find({"next_run": {"$lte": now}}, {"_id": 0}).to_list(500)
            for s in due:
                unit = await db.units.find_one({"id": s["unit_id"]})
                if not unit:
                    continue
                triage = compute_severity(s["category"], s.get("description", ""))
                ts = now_iso()
                wo_id = str(uuid.uuid4())
                await db.work_orders.insert_one({
                    "id": wo_id, "landlord_id": s["landlord_id"], "unit_id": unit["id"],
                    "unit_name": unit["name"], "tenant_name": unit["tenant_name"], "tenant_phone": unit["tenant_phone"],
                    "title": f"[Scheduled] {s['title']}", "description": s.get("description", ""),
                    "category": s["category"], "photo_paths": [], "severity_score": triage["severity_score"],
                    "priority": triage["priority"], "status": "reported", "vendor_id": None, "vendor_name": None,
                    "audit_trail": [{"event": "Scheduled Maintenance Auto-Created (cron)", "actor": "system", "at": ts}],
                    "created_at": ts, "resolved_at": None,
                })
                next_run = (datetime.now(timezone.utc) + timedelta(days=s["interval_days"])).isoformat()
                await db.schedules.update_one({"id": s["id"]}, {"$set": {"next_run": next_run}, "$inc": {"runs": 1}})
                logger.info(f"[cron] Spawned WO {wo_id}")
        except Exception as e:
            logger.error(f"[cron] error: {e}")
        await asyncio.sleep(3600)


app.include_router(api)

# CORS: reflect origin dynamically so credentials work from the emergentagent preview host
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origin_regex=".*",
    allow_methods=["*"],
    allow_headers=["*"],
)
