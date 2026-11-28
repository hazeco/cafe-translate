#!/usr/bin/env bash
set -euo pipefail

# สคริปต์ช่วยส่งคีย์ลับจาก worker/.dev.vars ขึ้น Cloudflare Workers Secrets โดยไม่แสดงคีย์บนหน้าจอ
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORKER_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
DEV_VARS="$WORKER_DIR/.dev.vars"

if [[ ! -f "$DEV_VARS" ]]; then
  echo "ไม่พบไฟล์ $DEV_VARS กรุณาสร้างจาก .dev.vars.example ก่อน"
  exit 1
fi

cd "$WORKER_DIR"

push_secret() {
  local key_name="$1"
  local value
  value="$(grep -E "^${key_name}=" "$DEV_VARS" | head -n 1 | cut -d'=' -f2- | tr -d '\r\n')"
  if [[ -z "$value" ]]; then
    echo "ข้าม ${key_name} (ไม่พบค่าใน .dev.vars)"
    return
  fi
  echo "กำลังอัปโหลด ${key_name} ขึ้น Cloudflare Workers Secrets..."
  printf '%s' "$value" | npx wrangler secret put "$key_name" >/dev/null
  echo "อัปโหลด ${key_name} สำเร็จ"
}

push_secret "GROQ_API_KEY"
push_secret "APP_API_TOKEN"
echo "เสร็จสิ้น! คีย์ลับถูกเก็บอย่างปลอดภัยบน Cloudflare Workers แล้ว"
