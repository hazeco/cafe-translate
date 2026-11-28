-- ตารางเก็บประวัติการสนทนาของร้าน cafe-translate
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  original TEXT NOT NULL,
  translated TEXT NOT NULL,
  source_lang TEXT NOT NULL,
  target_lang TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_history_created_at ON history (created_at DESC);

-- ตารางหมวดหมู่ประโยคของร้าน
CREATE TABLE IF NOT EXISTS phrase_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

-- ตารางประโยคที่ใช้บ่อยของร้าน
CREATE TABLE IF NOT EXISTS phrases (
  id TEXT PRIMARY KEY,
  category_id TEXT NOT NULL,
  th TEXT NOT NULL,
  en TEXT NOT NULL,
  ru TEXT NOT NULL,
  pinned INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_phrases_category ON phrases (category_id, created_at DESC);

-- ข้อมูลเริ่มต้น (Seed) สำหรับร้านกาแฟ — รันซ้ำได้ปลอดภัยด้วย INSERT OR IGNORE
INSERT OR IGNORE INTO phrase_categories (id, name, created_at) VALUES
  ('greeting', 'ทักทายและต้อนรับ', 1),
  ('ordering', 'สั่งเครื่องดื่มและอาหาร', 2),
  ('customize', 'รสชาติและปรับแต่ง', 3),
  ('payment', 'ราคาและชำระเงิน', 4),
  ('service', 'บริการในร้าน', 5);

INSERT OR IGNORE INTO phrases (id, category_id, th, en, ru, pinned, created_at) VALUES
  ('welcome', 'greeting', 'ยินดีต้อนรับค่ะ เชิญนั่งด้านในได้เลย', 'Welcome! Please feel free to have a seat inside.', 'Добро пожаловать! Проходите, присаживайтесь внутри.', 1, 1),
  ('order', 'ordering', 'รับเครื่องดื่มหรืออาหารอะไรดีคะ', 'What would you like to drink or eat today?', 'Что вы будете пить или есть?', 1, 2),
  ('hot_iced', 'customize', 'รับเป็นร้อน เย็น หรือปั่นดีคะ', 'Would you like it hot, iced, or blended?', 'Вам горячий, со льдом или фраппе?', 1, 3),
  ('sweetness', 'customize', 'รับหวานปกติ หวานน้อย หรือไม่หวานคะ', 'Normal sweetness, less sweet, or no sugar?', 'Обычной сладости, менее сладкий или без сахара?', 1, 4),
  ('payment', 'payment', 'ชำระเงินสดหรือสแกนจ่ายได้เลยค่ะ', 'You can pay by cash or scan the QR code.', 'Можно оплатить наличными или по QR-коду.', 1, 5),
  ('thanks', 'greeting', 'ขอบคุณมากค่ะ โอกาสหน้าเชิญใหม่นะคะ', 'Thank you very much! Hope to see you again.', 'Большое спасибо! Приходите к нам снова.', 0, 6),
  ('how_many', 'greeting', 'มากี่ท่านคะ', 'How many people in your group?', 'Сколько вас человек?', 0, 7),
  ('sorry_full', 'greeting', 'ขออภัยค่ะ ตอนนี้โต๊ะเต็ม รอสักครู่นะคะ', 'Sorry, all tables are full right now. Please wait a moment.', 'Извините, сейчас все столики заняты. Подождите немного, пожалуйста.', 0, 8),
  ('dine_takeaway', 'ordering', 'ทานที่ร้านหรือใส่แก้วกลับบ้านคะ', 'For here or takeaway?', 'Здесь или с собой?', 0, 9),
  ('recommend', 'ordering', 'เมนูแนะนำของร้านคือลาเต้เย็นกับชาไทยค่ะ', 'Our recommended drinks are iced latte and Thai tea.', 'Наши фирменные напитки — айс-латте и тайский чай.', 0, 10),
  ('sold_out', 'ordering', 'ขออภัยค่ะ เมนูนี้หมดแล้ว รับอย่างอื่นแทนไหมคะ', 'Sorry, this item is sold out. Would you like something else?', 'Извините, эта позиция закончилась. Хотите что-нибудь другое?', 0, 11),
  ('anything_else', 'ordering', 'รับขนมหรืออะไรเพิ่มเติมไหมคะ', 'Would you like any dessert or anything else?', 'Хотите десерт или что-нибудь ещё?', 0, 12),
  ('milk_option', 'customize', 'เปลี่ยนเป็นนมโอ๊ตหรือนมอัลมอนด์ได้นะคะ', 'You can switch to oat milk or almond milk.', 'Можно заменить молоко на овсяное или миндальное.', 0, 13),
  ('separate_ice', 'customize', 'แยกน้ำแข็งให้ไหมคะ', 'Would you like the ice on the side?', 'Подать лёд отдельно?', 0, 14),
  ('spicy_level', 'customize', 'ทานเผ็ดได้ไหมคะ เผ็ดน้อยหรือเผ็ดปกติคะ', 'Can you eat spicy food? Mild or normal spicy?', 'Вы едите острое? Слабоострое или обычное?', 0, 15),
  ('card_cash', 'payment', 'ร้านเรารับเงินสดและสแกนโอนค่ะ ยังไม่รับบัตรเครดิต', 'We accept cash and QR transfer only. No credit cards yet.', 'Мы принимаем только наличные и перевод по QR. Карты пока не принимаем.', 0, 16),
  ('receipt', 'payment', 'รับใบเสร็จไหมคะ', 'Would you like a receipt?', 'Вам нужен чек?', 0, 17),
  ('wait', 'service', 'รอสักครู่นะคะ กำลังทำให้ค่ะ', 'Please wait a moment, we are preparing your order.', 'Подождите минутку, мы уже готовим ваш заказ.', 0, 18),
  ('restroom', 'service', 'ห้องน้ำอยู่ทางด้านนี้ค่ะ', 'The restroom is right this way.', 'Туалет находится в этой стороне.', 0, 19),
  ('wifi', 'service', 'ร้านมี Wi-Fi ฟรีค่ะ รหัสอยู่บนป้ายที่โต๊ะนะคะ', 'We have free Wi-Fi. The password is on the table sign.', 'У нас есть бесплатный Wi-Fi. Пароль указан на табличке на столе.', 0, 20);
