import bcrypt from 'bcryptjs';
import { openDb } from './db.js';

// Demo data only — Palestinian cities, restaurants and dishes with
// realistic ILS prices (price_cents fields hold agorot, see palestine.js).
export function seed(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM restaurants').get().n > 0) return;
  const R = db.prepare('INSERT INTO restaurants (name,cuisine,description,city_id,lat,lng,address,min_order_cents,prep_minutes) VALUES (?,?,?,?,?,?,?,?,?)');
  const M = db.prepare('INSERT INTO menu_items (restaurant_id,category,name,description,price_cents) VALUES (?,?,?,?,?)');
  const data = [
    ['فلافل الحارة', 'فلافل', 'فلافل طازجة وحمص بيتي', 'ramallah', 31.9038, 35.2034, 'شارع الإرسال، رام الله', 1500, 15,
      [['أطباق', 'فلافل سندوتش', '5 أقراص فلافل مع خضار وطحينة', 600],
       ['أطباق', 'حمص بالفلافل', 'حمص، زيت زيتون، فلافل', 1200],
       ['مشروبات', 'عصير ليمون بالنعناع', 'طازج', 500]]],
    ['بيتزا البيرة', 'بيتزا', 'بيتزا إيطالية بلمسة محلية', 'ramallah', 31.9086, 35.2122, 'شارع رام الله، البيرة', 2500, 25,
      [['بيتزا', 'بيتزا مارجريتا', 'جبنة موزاريلا وصلصة طماطم', 3000],
       ['بيتزا', 'بيتزا فراخ وذرة', 'فراخ مشوية وذرة وجبنة', 3800],
       ['مشروبات', 'كولا 330 مل', '', 400]]],
    ['كنافة نابلس الأصيل', 'حلويات', 'كنافة نابلسية على الطريقة التقليدية', 'nablus', 32.2211, 35.2544, 'شارع الكتلة، نابلس', 1000, 10,
      [['حلويات', 'كنافة نابلسية', 'جبنة، قطر، قشطة', 1500],
       ['حلويات', 'قطايف بالقشطة', '', 1000],
       ['مشروبات', 'قهوة عربية', '', 500]]],
    ['بيت المقلوبة', 'أكل بيتي', 'مقلوبة ومنسف على الطريقة الفلسطينية', 'bethlehem', 31.7054, 35.2024, 'شارع النجمة، بيت لحم', 3000, 35,
      [['أطباق رئيسية', 'مقلوبة دجاج', 'أرز، باذنجان، دجاج', 4000],
       ['أطباق رئيسية', 'منسف', 'لحم، لبن جميد، أرز، شراك', 4800],
       ['سلطات', 'فتوش', 'سلطة خضار وخبز محمص', 1200]]],
    ['شاورما الخليل', 'شاورما', 'شاورما دجاج ولحمة طازجة', 'hebron', 31.5326, 35.0998, 'شارع عين سارة، الخليل', 2000, 15,
      [['أطباق', 'شاورما دجاج صحن', 'مع أرز وبطاطا', 2200],
       ['أطباق', 'شاورما لحمة صحن', '', 2600],
       ['إضافات', 'بطاطا مقلية', '', 800]]],
    ['برجر جنين', 'برجر', 'برجر بيتي 100% لحم بقري', 'jenin', 32.4611, 35.3008, 'شارع حيفا، جنين', 2000, 18,
      [['برجر', 'برجر لحمة كلاسيك', '150غ لحم بقري، جبنة، خس، طماطم', 2200],
       ['برجر', 'برجر دجاج مقرمش', '', 2000],
       ['إضافات', 'بطاطا حلوة مقلية', '', 900]]],
    ['مسخن تولكرم الأصلي', 'أكل بيتي', 'مسخن على الطريقة التولكرمية', 'tulkarm', 32.3104, 35.0286, 'الشارع العام، طولكرم', 2500, 30,
      [['أطباق رئيسية', 'مسخن دجاج', 'خبز طابون، سماق، بصل، دجاج', 3000],
       ['أطباق رئيسية', 'مسخن نصف دجاجة', '', 4500],
       ['مشروبات', 'لبن عيران', '', 500]]],
    ['مشاوي قلقيلية', 'مشاوي', 'مشاوي على الفحم', 'qalqilya', 32.1894, 34.9706, 'شارع الجلاء، قلقيلية', 2500, 25,
      [['مشاوي', 'مشاوي مشكلة', 'كباب وشيش طاووق وكفتة', 4500],
       ['مشاوي', 'شيش طاووق صحن', '', 3200],
       ['إضافات', 'خبز طازج وسلطة', '', 700]]],
    ['عصائر أريحا الطازجة', 'عصائر', 'عصائر وسموذي من فواكه أريحا', 'jericho', 31.8667, 35.4500, 'شارع السياحية، أريحا', 1000, 8,
      [['مشروبات', 'عصير برتقال طازج', '', 700],
       ['مشروبات', 'سموذي مانجو', 'مانجو أريحا', 900],
       ['أطباق خفيفة', 'سلطة فواكه', '', 1000]]],
    ['سمك بحر غزة', 'أسماك', 'أسماك طازجة من ساحل غزة', 'gaza', 31.5017, 34.4668, 'شارع الرشيد، مدينة غزة', 3000, 30,
      [['أطباق رئيسية', 'سمك مشوي صحن', 'مع أرز وسلطة', 4500],
       ['أطباق رئيسية', 'سمك مقلي', '', 3500],
       ['إضافات', 'أرز بالشعيرية', '', 1000]]],
  ];
  for (const [n, c, d, cityId, lat, lng, a, min, prep, items] of data) {
    const id = Number(R.run(n, c, d, cityId, lat, lng, a, min, prep).lastInsertRowid);
    for (const [cat, name, desc, price] of items) M.run(id, cat, name, desc, price);
  }
}

export function seedDemoUsers(db, password) {
  const U = db.prepare('INSERT OR IGNORE INTO users (email,password_hash,name,phone,role,restaurant_id) VALUES (?,?,?,?,?,?)');
  const h = bcrypt.hashSync(password, 10);
  U.run('admin@demo.local', h, 'مدير النظام', '+970599111222', 'admin', null);
  U.run('courier@demo.local', h, 'مندوب تجريبي', '+970599123456', 'courier', null);
  U.run('customer@demo.local', h, 'زبون تجريبي', '+970599654321', 'customer', null);
  U.run('restaurant1@demo.local', h, 'طاقم فلافل الحارة', '+970599333444', 'restaurant', 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.env.NODE_ENV === 'production') { console.error('Refusing to create demo users in production'); process.exit(1); }
  const db = openDb(process.env.DB_PATH || './data.sqlite');
  seed(db);
  seedDemoUsers(db, 'demo-password-1');
  console.log('seeded (demo accounts password: demo-password-1)');
}
