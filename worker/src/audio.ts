// ตัดเสียงเงียบหัวท้ายสำหรับไฟล์ WAV 16-bit PCM
// ถ้าเงียบทั้งไฟล์จะคืนค่า null เพื่อไม่ส่งไปเปลืองโควตา Groq/Gemini
export function trimWavSilence(input: Uint8Array): Uint8Array | null {
  if (input.length < 44) return input;
  const head = new TextDecoder().decode(input.slice(0, 4));
  if (head !== 'RIFF') return input;

  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const audioFormat = view.getUint16(20, true);
  const bitsPerSample = view.getUint16(34, true);
  if (audioFormat !== 1 || bitsPerSample !== 16) return input;

  const dataSize = view.getUint32(40, true);
  const start = 44;
  const end = Math.min(input.length, start + dataSize);

  let first = -1;
  let last = -1;
  const threshold = 650;

  for (let i = start; i + 1 < end; i += 2) {
    let sample = view.getInt16(i, true);
    if (sample < 0) sample = -sample;
    if (sample > threshold) {
      if (first < 0) first = i;
      last = i;
    }
  }

  if (first < 0) return null;

  // เผื่อหัวท้ายข้างละ 0.12 วินาที (16kHz * 2 bytes * 0.12s ≈ 3840 bytes) กันตัดหางเสียงขาด
  const pad = 3840;
  const cutStart = Math.max(start, first - pad);
  const cutEnd = Math.min(end, last + 2 + pad);
  const alignedStart = start + Math.floor((cutStart - start) / 2) * 2;
  const alignedEnd = start + Math.floor((cutEnd - start) / 2) * 2;
  const pcm = input.slice(alignedStart, alignedEnd);

  const out = new Uint8Array(44 + pcm.length);
  out.set(input.slice(0, 44), 0);
  out.set(pcm, 44);

  const outView = new DataView(out.buffer);
  outView.setUint32(4, out.length - 8, true);
  outView.setUint32(40, pcm.length, true);
  return out;
}
