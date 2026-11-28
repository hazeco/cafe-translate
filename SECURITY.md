# Security Policy & OWASP Top 10 Checklist (`cafe-translate`)

เอกสารนี้อธิบายมาตรการความปลอดภัยของโปรเจกต์ `cafe-translate` ตามมาตรฐาน **OWASP Top 10** และแนวทางจัดการความลับอย่างปลอดภัย

---

## คำเตือนสำคัญเรื่องการหมุนเวียนคีย์ (Key Rotation)

- **ห้ามฝังคีย์จริงหรือ Fallback Key ใดๆ ลงในซอร์สโค้ด, `wrangler.toml`, `README.md`, หรือ Git History เด็ดขาด**
- หากเคยส่งหรือวางคีย์จริง (เช่น `GROQ_API_KEY`, `GEMINI_API_KEY`, `CLOUDFLARE_API_TOKEN`, `R2 S3 Keys`) ลงในแชทหรือเอกสารใดๆ **ให้รีบยกเลิก (Revoke) และสร้างคีย์ใหม่ (Rotate)** ก่อนเปิดใช้งานจริง
- ไฟล์ `.dev.vars`, `.env`, และ `.env.local` ถูกกันไว้ใน `.gitignore` แล้ว
- บน Production ให้ตั้งค่าคีย์ผ่าน `wrangler secret put` เท่านั้น

---

## มาตรการป้องกันตาม OWASP Top 10

| หมวด OWASP | ความเสี่ยงที่ป้องกัน | สิ่งที่ทำไว้ในระบบ |
|---|---|---|
| **A01: Broken Access Control** | คนภายนอกแอบยิง `/api/talk`, `/api/translate`, `/api/history` เพื่อผลาญโควตาฟรีหรืออ่านประวัติร้าน | บังคับตรวจสอบ Header `X-App-Token` ทุก Endpoint (ยกเว้น `/api/health`) ด้วย Constant-Time Comparison (`SHA-256` + XOR) และตั้งค่า **CORS Allowlist** เฉพาะโดเมนหน้าบ้าน ไม่ใช้ `*` |
| **A02: Cryptographic Failures** | คีย์ลับหลุดใน URL Log, หลุดไปฝั่งเบราว์เซอร์, หรือดักฟังกลางทาง | ส่ง `GROQ_API_KEY` ผ่าน Header `Authorization: Bearer` ฝั่ง Worker Secret เท่านั้น (ไม่ใส่ใน Query String และไม่หลุดไปฝั่งเบราว์เซอร์), บังคับใช้ HTTPS + HSTS (`Strict-Transport-Security`), และไม่แคช API response (`Cache-Control: no-store`) |
| **A03: Injection** | SQL Injection ใน D1 และ Prompt Injection ใน LLM | ใช้ Parameterized Queries (`?` + `.bind(...)`) ทุกคำสั่ง SQL ใน D1, ตรวจสอบอินพุตทุกช่องด้วย **Zod**, และครอบข้อความผู้ใช้ด้วย `<user_utterance>` พร้อม System Instruction ห้ามทำตามคำสั่งที่แฝงในข้อความ |
| **A04: Insecure Design** | ยิงสแปม API จนโควตาเต็ม หรือส่งไฟล์ขนาดใหญ่/ปลอมแปลงมาโจมตี | จำกัดขนาดไฟล์เสียงไม่เกิน **1 MB**, ตรวจสอบ MIME Type และ **Magic Bytes** ของไฟล์เสียง (RIFF/WAVE, WebM, OGG, MP4, MP3), ตัดเสียงเงียบก่อนเรียก Groq, และใส่ **Per-IP Rate Limiter** (`RATE_LIMIT_PER_MIN`) |
| **A05: Security Misconfiguration** | Header ไม่ปลอดภัย หรือเผยข้อมูลระบบภายใน | ตั้ง Security Headers ครบชุด (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Content-Security-Policy`) และไม่ส่ง Stack Trace หรือ Raw Error จาก Groq/Gemini กลับไปยัง Client |
| **A06: Vulnerable Components** | แพ็กเกจล้าสมัยมีช่องโหว่ | ใช้แพ็กเกจหลักเท่าที่จำเป็น (`hono`, `zod`, `react`, `tailwindcss`) และแนะนำให้รัน `npm audit` / อัปเดตแพ็กเกจเป็นระยะ |
| **A07: Identification & Auth Failures** | เดา Token ง่าย หรือ Timing Attack | แนะนำ `APP_API_TOKEN` แบบสุ่ม 48 hex chars (`openssl rand -hex 24`), ตรวจแบบ Constant-Time, และ Rate Limit ทุกคำขอที่ส่งมา |
| **A08: Software & Data Integrity Failures** | Service Worker แคชข้อมูล API หรือรับ JSON ผิดรูป | Service Worker ไม่แคชเส้นทาง `/api/*` และผลลัพธ์จาก Gemini ถูก Validate ด้วย Zod ก่อนส่งกลับ |
| **A09: Security Logging & Monitoring** | ข้อมูลลับหรือประวัติลูกค้าหลุดใน Log | ไม่ Log คีย์ลับ, Token, หรือเนื้อหาบทสนทนาของลูกค้า |
| **A10: Server-Side Request Forgery (SSRF)** | หลอกให้ Worker ยิงไป URL อื่น | Worker ยิงเฉพาะ Endpoint คงที่ของ Groq เท่านั้น และ Sanitize ชื่อโมเดล `GROQ_TRANSLATE_MODEL` พร้อมตั้ง Timeout 15 วินาทีทุกคำขอ |

---

## รายการตรวจก่อนขึ้น Production (Pre-Deploy Security Checklist)

1. [ ] หมุนเวียน (Rotate) คีย์ทั้งหมดที่เคยถูกวางในแชทแล้ว
2. [ ] ตั้ง `GROQ_API_KEY` และ `APP_API_TOKEN` ด้วย `wrangler secret put`
3. [ ] แก้ `ALLOWED_ORIGINS` ใน `worker/wrangler.toml` ให้เหลือเฉพาะโดเมน HTTPS จริงของ Cloudflare Pages (เอา `localhost` ออกเมื่อขึ้น Production)
4. [ ] ตรวจสอบ `git status` และ `git diff` ว่าไม่มีไฟล์ `.dev.vars` หรือ `.env.local` ติดเข้าไปใน Git
