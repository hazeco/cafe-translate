# Cafe Translate — คู่มือติดตั้งและใช้งานฉบับสมบูรณ์ (0 บาท)

แอพแปลภาษาหน้าร้านสำหรับ**เจ้าของร้าน** (ไทย • English • Русский) เปิดใช้งานบน iPhone ผ่าน Safari แบบเต็มจอ (ไม่มีแถบเว็บ ไม่ต้องส่ง App Store ไม่หมดอายุ 7 วัน) ฟรี 100% ไม่ต้องผูกบัตร

---

## โครงสร้างโปรเจกต์

```text
cafe-translate/
├── worker/                        # หลังบ้าน (Cloudflare Workers + Hono + D1)
├── web/                           # หน้าบ้าน (React + Vite + Tailwind + shadcn/ui PWA)
├── .github/workflows/deploy.yml   # ระบบ Auto-Deploy (GitHub Actions)
├── SECURITY.md                    # มาตรฐานความปลอดภัย OWASP Top 10
└── README.md                      # คู่มือนี้
```


---

## ส่วนที่ 1: เตรียมคีย์ฟรี 2 ตัว (ทำครั้งเดียว)

1. **คีย์ Groq (`GROQ_API_KEY`)** — ใช้ทั้งฟังเสียงและแปลภาษา (ฟรี ไม่ต้องผูกบัตร)
   - สมัครที่ [console.groq.com](https://console.groq.com) → เมนู **API Keys** → **Create API Key**
2. **รหัสเข้าใช้งานร้าน (`APP_API_TOKEN`)** — ใช้ล็อกไม่ให้คนนอกแอบใช้โควตาฟรีของร้าน
   - ตั้งเป็นคำจำง่ายผสมตัวเลข (เช่น `cafe-latte-2026`) หรือสุ่มแบบปลอดภัยด้วยคำสั่ง:
     ```bash
     openssl rand -hex 24
     ```

> **กฎเหล็ก**: ห้ามใส่คีย์จริงลงในโค้ด, `wrangler.toml`, หรือ push ขึ้น GitHub เด็ดขาด (ไฟล์ `.dev.vars` และ `.env.local` ถูกกันไว้ใน `.gitignore` แล้ว)

---

## ส่วนที่ 2: รันทดสอบบนเครื่องตัวเอง (Dev Mode)

> ใช้ `bun` หรือ `npm` แทนกันได้ทุกคำสั่ง

### 1. ตั้งค่าและรันหลังบ้าน (Terminal ที่ 1)
```bash
cd worker
bun install
cp .dev.vars.example .dev.vars
```
เปิดไฟล์ `worker/.dev.vars` แล้วใส่คีย์ของคุณ:
```env
GROQ_API_KEY=gsk_xxxxxxxx
APP_API_TOKEN=รหัสเข้าใช้งานร้านของคุณ
```
สร้างตารางฐานข้อมูลจำลองในเครื่องแล้วเปิดเซิร์ฟเวอร์:
```bash
bun run db:migrate:local
bun run dev
```
หลังบ้านจะรันอยู่ที่ `http://localhost:8787` (ลองเปิด `http://localhost:8787/api/health` ต้องขึ้น `"ok": true`)

### 2. ตั้งค่าและรันหน้าบ้าน (Terminal ที่ 2)
```bash
cd web
bun install
cp .env.example .env.local
```
ตรวจสอบว่าใน `web/.env.local` เป็น URL ในเครื่อง:
```env
VITE_API_BASE_URL=http://localhost:8787
```
แล้วรันหน้าบ้าน:
```bash
bun run dev
```
เปิดเบราว์เซอร์ไปที่ `http://localhost:5173` → กด **ตั้งค่า** → กรอก **รหัสเข้าใช้งานร้าน** (ต้องตรงกับ `APP_API_TOKEN`) → กดบันทึกและเริ่มใช้งานได้เลย!

---

## ส่วนที่ 3: ขึ้นเว็บจริงครั้งแรก (ทำตามลำดับ 1 → 5 ครั้งเดียวจบ)

### ขั้นที่ 1: ล็อกอิน Cloudflare และสร้างฐานข้อมูล D1
```bash
cd worker
bunx wrangler login
bunx wrangler d1 create cafe_translate
```
- คัดลอก `database_id` ที่ได้ไปแทนที่ `PUT_YOUR_D1_DATABASE_ID_HERE` ในไฟล์ `worker/wrangler.toml`
- สร้างตารางบนฐานข้อมูลจริง:
  ```bash
  bun run db:migrate:remote
  ```

### ขั้นที่ 2: ดีพลอยหลังบ้านรอบแรก 1 ครั้ง และส่งคีย์ลับขึ้น Cloudflare
```bash
cd worker
bun run deploy
./scripts/push-secrets.sh
```
- **จด URL หลังบ้านที่ได้ไว้** เช่น `https://cafe-translate-api.<subdomain>.workers.dev`
- สคริปต์ `push-secrets.sh` จะอ่าน `GROQ_API_KEY` และ `APP_API_TOKEN` จาก `worker/.dev.vars` ส่งขึ้น Cloudflare Secrets ให้อัตโนมัติโดยไม่โชว์คีย์บนหน้าจอ

### ขั้นที่ 3: สร้างโปรเจกต์ Cloudflare Pages รอไว้ 1 ครั้ง และเปิด CORS
```bash
bunx wrangler pages project create cafe-translate --production-branch=main
```
- จะได้โดเมนหน้าบ้านคือ `https://cafe-translate.pages.dev`
- เปิดไฟล์ `worker/wrangler.toml` แก้บรรทัด `ALLOWED_ORIGINS` ให้มีโดเมนหน้าบ้านจริง:
  ```toml
  ALLOWED_ORIGINS = "https://cafe-translate.pages.dev,http://localhost:5173"
  ```
  *(เมื่อใช้งานจริงเต็มตัวสามารถลบ `http://localhost:5173` ออกได้)*

### ขั้นที่ 4: สร้าง Cloudflare API Token สำหรับ GitHub Actions (CI/CD)
1. เข้า [dash.cloudflare.com](https://dash.cloudflare.com) → คลิกไอคอนโปรไฟล์มุมขวาบน → **My Profile** → **API Tokens**
2. กด **Create Token** → **Create Custom Token**
3. ตั้งชื่อ `cafe-translate-cicd` แล้วเพิ่ม 4 สิทธิ์นี้:
   - `Account` → `Workers Scripts` → **Edit**
   - `Account` → `Cloudflare Pages` → **Edit**
   - `Account` → `D1` → **Edit**
   - `Account` → `Account Settings` → **Read**
4. ตรง **Account Resources** เลือกบัญชีของคุณ → กด **Continue to summary** → **Create Token** → คัดลอกเก็บไว้

### ขั้นที่ 5: ใส่ 3 ค่าใน GitHub Secrets แล้ว Push ขึ้น GitHub
ไปที่ GitHub Repo ของคุณ → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** เพิ่ม 3 ค่านี้:

| ชื่อ Secret | ค่าที่ใส่ |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Token จากขั้นที่ 4 |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID จากแถบขวาของ Cloudflare Dashboard |
| `VITE_API_BASE_URL` | URL หลังบ้านจากขั้นที่ 2 เช่น `https://cafe-translate-api.xxx.workers.dev` |

จากนั้น push โค้ดขึ้น GitHub:
```bash
git status        # เช็กว่าไม่มี .dev.vars หรือ .env.local ติดมา
git add .
git commit -m "feat: deploy cafe-translate"
git push -u origin main
```
**เสร็จเรียบร้อย!** GitHub Actions จะดีพลอยทั้งหลังบ้าน (Workers) และหน้าบ้าน (Pages) ให้อัตโนมัติทุกครั้งที่คุณ push ขึ้น `main` โดย **ไม่ต้องรัน `bun run deploy` เองอีกแล้ว**

---

## ส่วนที่ 4: วิธีติดตั้งลง iPhone ของเจ้าของร้าน (เต็มจอ ไม่มีแถบ Safari)

1. เปิด **Safari** บน iPhone เข้าลิงก์ `https://cafe-translate.pages.dev`
2. แตะปุ่ม **แชร์ (Share)** ด้านล่าง → เลือก **เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)** → กด **เพิ่ม**
3. เปิดแอพจากไอคอน **Cafe Translate** บนหน้าจอโฮม
4. กดปุ่ม **ตั้งค่า** มุมขวาบน → กรอก **รหัสเข้าใช้งานร้าน** 1 ครั้ง → กดบันทึก
5. แตะปุ่ม **แตะเพื่อพูด** ครั้งแรกแล้วกด **อนุญาต (Allow)** ไมโครโฟน

### วิธีทำให้เสียงภาษาไทยบน iPhone ชัดและเป็นธรรมชาติขึ้น (ฟรี)
ไปที่ **การตั้งค่า (Settings)** ของ iPhone → **การช่วยการเข้าถึง (Accessibility)** → **เนื้อหาที่อ่านออกเสียง (Spoken Content)** → **เสียง (Voices)** → **ไทย (Thai)** → กดดาวน์โหลดตัว **(Enhanced)** แล้วเปิดแอพใหม่ไปเลือกเสียงนั้นในหน้า **ตั้งค่า**

---

## คำถามที่พบบ่อย (FAQ)

- **ฟรีจริงไหม จะโดนเก็บเงินย้อนหลังไหม?**
  - **ฟรีจริง 100%** ตราบใดที่ไม่ได้ผูกบัตรและไม่ได้กดอัปเกรด Paid Plan ใน Groq / Cloudflare ถ้าใช้เกินโควตารายวันระบบจะแค่แจ้งให้รอ ไม่มีการเรียกเก็บเงินย้อนหลัง
- **หน้าบ้าน (`web/`) มีคีย์ลับหลุดไปไหม? ต้องตั้ง env ในหน้าเว็บ Cloudflare Pages ไหม?**
  - หน้าบ้าน **ไม่มีคีย์ลับใดๆ** มีแค่ `VITE_API_BASE_URL` (URL หลังบ้าน) และ **ไม่ต้องตั้ง env ใน Cloudflare Pages** เพราะ GitHub Actions บิลด์ด้วย `VITE_API_BASE_URL` จาก GitHub Secrets ให้แล้ว (แต่ถ้าอยากใส่เผื่อไว้ใน Pages ก็ไม่มีผลเสียอะไร เพียงแต่อย่าเปิด Git Auto-deploy ใน Pages ซ้ำกับ GitHub Actions)
- **แถบ "ตั้งค่าการเชื่อมต่อระบบ (สำหรับผู้ดูแล)" ในหน้าตั้งค่าคืออะไร?**
  - ไม่ใช่ระบบล็อกอิน Admin ครับ แค่เป็นแถบพับซ่อนช่องกรอก URL เซิร์ฟเวอร์และปุ่มทดสอบการเชื่อมต่อไว้ไม่ให้เจ้าของร้านเผลอไปแก้พัง
- **ทำไมบน iPhone บางครั้งไม่ได้ยินเสียง?**
  - ตรวจสอบ **สวิตช์เปิด-ปิดเสียงด้านข้างเครื่อง iPhone** ให้เปิดเสียงอยู่เสมอ (Safari ไม่อนุญาตให้เว็บแอพทะลุโหมดเงียบของ iPhone)
- **ถ้าพูดแล้วระบบฟังคำผิดทำยังไง?**
  - กดปุ่ม **แก้ไข** บนการ์ดต้นฉบับ ระบบจะหยุดฟังไมค์ให้ทันที แก้คำแล้วกด **แปลใหม่** ได้เลยครับ
