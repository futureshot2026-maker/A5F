import bcrypt from 'bcryptjs';
import { openDb } from './db.js';

// Demo data only — Palestinian stores across every category in
// SPEC_MULTISTORE.md, with realistic ILS prices (price_cents fields hold
// agorot, see palestine.js).
export function seed(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM stores').get().n > 0) return;

  const insertStore = db.prepare(`INSERT INTO stores
    (name,category,mall_id,description,city_id,lat,lng,address,phone,min_order_cents,prep_minutes)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const insertProduct = db.prepare(`INSERT INTO products
    (store_id,category,name,description,price_cents,sku,unit,stock_qty,image_emoji,requires_prescription,age_restricted,brand)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insertOption = db.prepare('INSERT INTO product_options (product_id,name,min_choices,max_choices) VALUES (?,?,?,?)');
  const insertChoice = db.prepare('INSERT INTO product_option_choices (option_id,label,price_delta_cents) VALUES (?,?,?)');

  // p: {category,name,description,price_cents, unit?,stock_qty?,image_emoji?,
  //     requires_prescription?,age_restricted?,brand?,sku?, options?:[{name,min,max,choices:[{label,price_delta_cents}]}]}
  function addStore({ name, category, mallId = null, description, city_id, lat, lng, address, phone = null, min_order_cents = 0, prep_minutes = 20 }, products = []) {
    const storeId = Number(insertStore.run(name, category, mallId, description, city_id, lat, lng, address, phone, min_order_cents, prep_minutes).lastInsertRowid);
    for (const p of products) {
      const productId = Number(insertProduct.run(
        storeId, p.category, p.name, p.description ?? '', p.price_cents, p.sku ?? null,
        p.unit ?? 'piece', p.stock_qty ?? null, p.image_emoji ?? null,
        p.requires_prescription ? 1 : 0, p.age_restricted ? 1 : 0, p.brand ?? null,
      ).lastInsertRowid);
      for (const opt of p.options ?? []) {
        const optionId = Number(insertOption.run(productId, opt.name, opt.min ?? 1, opt.max ?? 1).lastInsertRowid);
        for (const c of opt.choices) insertChoice.run(optionId, c.label, c.price_delta_cents ?? 0);
      }
    }
    return storeId;
  }

  // ---- restaurants (category: restaurant) ----
  const restaurants = [
    ['فلافل الحارة', 'فلافل طازجة وحمص بيتي', 'ramallah', 31.9038, 35.2034, 'شارع الإرسال، رام الله', 1500, 15,
      [['أطباق', 'فلافل سندوتش', '5 أقراص فلافل مع خضار وطحينة', 600],
       ['أطباق', 'حمص بالفلافل', 'حمص، زيت زيتون، فلافل', 1200],
       ['مشروبات', 'عصير ليمون بالنعناع', 'طازج', 500]]],
    ['بيتزا البيرة', 'بيتزا إيطالية بلمسة محلية', 'ramallah', 31.9086, 35.2122, 'شارع رام الله، البيرة', 2500, 25,
      [['بيتزا', 'بيتزا مارجريتا', 'جبنة موزاريلا وصلصة طماطم', 3000],
       ['بيتزا', 'بيتزا فراخ وذرة', 'فراخ مشوية وذرة وجبنة', 3800],
       ['مشروبات', 'كولا 330 مل', '', 400]]],
    ['كنافة نابلس الأصيل', 'كنافة نابلسية على الطريقة التقليدية', 'nablus', 32.2211, 35.2544, 'شارع الكتلة، نابلس', 1000, 10,
      [['حلويات', 'كنافة نابلسية', 'جبنة، قطر، قشطة', 1500],
       ['حلويات', 'قطايف بالقشطة', '', 1000],
       ['مشروبات', 'قهوة عربية', '', 500]]],
  ];
  const storeIds = {};
  for (const [name, desc, city, lat, lng, addr, min, prep, items] of restaurants) {
    const id = addStore({ name, category: 'restaurant', description: desc, city_id: city, lat, lng, address: addr, min_order_cents: min, prep_minutes: prep },
      items.map(([cat, n, d, price]) => ({ category: cat, name: n, description: d, price_cents: price })));
    storeIds[name] = id;
  }

  // ---- groceries (category: grocery, allows_substitution) ----
  storeIds['بقالة الأمل'] = addStore(
    { name: 'بقالة الأمل', category: 'grocery', description: 'بقالة حي تبيع المواد الغذائية الأساسية', city_id: 'ramallah', lat: 31.9010, lng: 35.2050, address: 'شارع عين مصباح، رام الله', phone: '+970599100100', min_order_cents: 1000, prep_minutes: 15 },
    [
      { category: 'حبوب وبقوليات', name: 'أرز بسمتي', description: 'أرز بسمتي فاخر', price_cents: 1200, unit: 'kg', stock_qty: 40, image_emoji: '🍚', sku: 'GR-RICE-1' },
      { category: 'حبوب وبقوليات', name: 'سكر أبيض', description: '', price_cents: 500, unit: 'kg', stock_qty: 60, image_emoji: '🍬', sku: 'GR-SUGAR-1' },
      { category: 'زيوت', name: 'زيت زيتون بلدي', description: 'عصرة أولى باردة', price_cents: 4500, unit: 'l', stock_qty: 25, image_emoji: '🫒', sku: 'GR-OIL-1' },
      { category: 'معلبات', name: 'معلبة حمص', description: '400غ', price_cents: 450, unit: 'piece', stock_qty: 80, image_emoji: '🥫', sku: 'GR-CAN-1' },
      { category: 'عناية', name: 'مناديل مبللة للأطفال', description: '', price_cents: 1500, unit: 'piece', stock_qty: 30, image_emoji: '🧻', sku: 'GR-WIPES-1' },
      { category: 'أدوات منزلية', name: 'سكين مطبخ احترافي', description: 'شفرة حادة - للبالغين فقط', price_cents: 3500, unit: 'piece', stock_qty: 15, image_emoji: '🔪', sku: 'GR-KNIFE-1', age_restricted: true },
    ],
  );
  storeIds['سوبرماركت النجمة'] = addStore(
    { name: 'سوبرماركت النجمة', category: 'grocery', description: 'سوبرماركت متوسط الحجم', city_id: 'nablus', lat: 32.2225, lng: 35.2560, address: 'شارع فيصل، نابلس', phone: '+970599100200', min_order_cents: 1500, prep_minutes: 20 },
    [
      { category: 'خضار وفواكه', name: 'بندورة طازجة', description: '', price_cents: 400, unit: 'kg', stock_qty: 50, image_emoji: '🍅', sku: 'NJ-TOM-1' },
      { category: 'ألبان', name: 'لبنة بلدية', description: '500غ', price_cents: 1000, unit: 'piece', stock_qty: 20, image_emoji: '🥛', sku: 'NJ-LAB-1' },
      { category: 'مياه ومشروبات', name: 'مياه معدنية 1.5 لتر', description: '', price_cents: 250, unit: 'piece', stock_qty: 100, image_emoji: '💧', sku: 'NJ-WATER-1' },
    ],
  );

  // ---- pharmacies (category: pharmacy, requires_delivery_code) ----
  storeIds['صيدلية الشفاء'] = addStore(
    { name: 'صيدلية الشفاء', category: 'pharmacy', description: 'صيدلية مرخصة', city_id: 'ramallah', lat: 31.9070, lng: 35.2080, address: 'شارع الطيرة، رام الله', phone: '+970599200100', min_order_cents: 0, prep_minutes: 10 },
    [
      { category: 'أدوية بدون وصفة', name: 'باراسيتامول 500مغ', description: '20 قرص', price_cents: 500, unit: 'piece', stock_qty: 100, image_emoji: '💊', sku: 'PH-PARA-1', brand: 'جينيريك' },
      { category: 'فيتامينات', name: 'فيتامين سي 1000مغ', description: '30 قرص فوار', price_cents: 1800, unit: 'piece', stock_qty: 40, image_emoji: '💊', sku: 'PH-VITC-1' },
      { category: 'عناية بالطفل', name: 'مناديل مبللة للأطفال', description: '', price_cents: 1500, unit: 'piece', stock_qty: 30, image_emoji: '🧻', sku: 'PH-WIPES-1' },
      { category: 'أدوية بوصفة', name: 'أموكسيسيلين 500مغ', description: 'مضاد حيوي — يصرف بوصفة طبية فقط', price_cents: 2200, unit: 'piece', stock_qty: 25, image_emoji: '💊', sku: 'PH-AMOX-1', requires_prescription: true },
    ],
  );
  storeIds['صيدلية السلام'] = addStore(
    { name: 'صيدلية السلام', category: 'pharmacy', description: 'صيدلية مرخصة', city_id: 'bethlehem', lat: 31.7040, lng: 35.2010, address: 'شارع المهد، بيت لحم', phone: '+970599200200', min_order_cents: 0, prep_minutes: 10 },
    [
      { category: 'أدوية بدون وصفة', name: 'باراسيتامول 500مغ', description: '20 قرص', price_cents: 500, unit: 'piece', stock_qty: 90, image_emoji: '💊', sku: 'PS-PARA-1' },
      { category: 'فيتامينات', name: 'فيتامين سي 1000مغ', description: '30 قرص فوار', price_cents: 1800, unit: 'piece', stock_qty: 35, image_emoji: '💊', sku: 'PS-VITC-1' },
    ],
  );

  // ---- mall + 3 child stores (category: mall / other) ----
  const mallId = addStore({ name: 'مول رام الله', category: 'mall', description: 'مجمع تجاري يضم عدة محلات', city_id: 'ramallah', lat: 31.9125, lng: 35.1980, address: 'شارع الإرسال الرئيسي، رام الله', phone: '+970599300000' });
  storeIds['مول رام الله'] = mallId;
  storeIds['ملابس المول'] = addStore(
    { name: 'ملابس المول', category: 'other', mallId, description: 'ملابس رجالية ونسائية', city_id: 'ramallah', lat: 31.9125, lng: 35.1980, address: 'مول رام الله، الطابق الأول', phone: '+970599300001', min_order_cents: 0, prep_minutes: 10 },
    [
      { category: 'ملابس رجالية', name: 'قميص رجالي قطن', description: '', price_cents: 6000, unit: 'piece', stock_qty: 25, image_emoji: '👔', sku: 'MC-SHIRT-1' },
      { category: 'ملابس نسائية', name: 'فستان سهرة', description: '', price_cents: 15000, unit: 'piece', stock_qty: 10, image_emoji: '👗', sku: 'MC-DRESS-1' },
    ],
  );
  storeIds['أحذية المول'] = addStore(
    { name: 'أحذية المول', category: 'other', mallId, description: 'أحذية رياضية وكلاسيكية', city_id: 'ramallah', lat: 31.9125, lng: 35.1980, address: 'مول رام الله، الطابق الأرضي', phone: '+970599300002', min_order_cents: 0, prep_minutes: 10 },
    [
      { category: 'أحذية رياضية', name: 'حذاء رياضي', description: '', price_cents: 12000, unit: 'piece', stock_qty: 15, image_emoji: '👟', sku: 'MS-SHOE-1' },
    ],
  );
  storeIds['إكسسوارات المول'] = addStore(
    { name: 'إكسسوارات المول', category: 'other', mallId, description: 'حقائب وإكسسوارات', city_id: 'ramallah', lat: 31.9125, lng: 35.1980, address: 'مول رام الله، الطابق الثاني', phone: '+970599300003', min_order_cents: 0, prep_minutes: 10 },
    [
      { category: 'حقائب', name: 'حقيبة يد نسائية', description: '', price_cents: 9000, unit: 'piece', stock_qty: 12, image_emoji: '👜', sku: 'MA-BAG-1' },
    ],
  );

  // ---- mobile shops (category: mobile_shop, requires_delivery_code, cod_limit) ----
  storeIds['موبايل زون'] = addStore(
    { name: 'موبايل زون', category: 'mobile_shop', description: 'هواتف ذكية وإكسسواراتها', city_id: 'ramallah', lat: 31.9060, lng: 35.2100, address: 'شارع ركب، رام الله', phone: '+970599400100', min_order_cents: 0, prep_minutes: 10 },
    [
      {
        category: 'هواتف', name: 'آيفون 13', description: '128/256 جيجا', price_cents: 220000, unit: 'piece', stock_qty: 8, image_emoji: '📱', sku: 'MZ-IP13-1', brand: 'Apple',
        options: [
          { name: 'اللون', min: 1, max: 1, choices: [{ label: 'أسود' }, { label: 'أبيض' }, { label: 'أزرق' }] },
          { name: 'سعة التخزين', min: 1, max: 1, choices: [{ label: '128GB' }, { label: '256GB', price_delta_cents: 15000 }] },
        ],
      },
      {
        category: 'إكسسوارات', name: 'غطاء حماية سيليكون', description: '', price_cents: 2500, unit: 'piece', stock_qty: 40, image_emoji: '📦', sku: 'MZ-CASE-1',
        options: [{ name: 'اللون', min: 1, max: 1, choices: [{ label: 'أسود' }, { label: 'شفاف', price_delta_cents: 300 }] }],
      },
      { category: 'إكسسوارات', name: 'شاحن سريع 20 واط', description: '', price_cents: 4000, unit: 'piece', stock_qty: 30, image_emoji: '🔌', sku: 'MZ-CHRG-1' },
    ],
  );
  storeIds['عالم الجوال'] = addStore(
    { name: 'عالم الجوال', category: 'mobile_shop', description: 'هواتف ذكية وإكسسواراتها', city_id: 'nablus', lat: 32.2230, lng: 35.2530, address: 'شارع غرناطة، نابلس', phone: '+970599400200', min_order_cents: 0, prep_minutes: 10 },
    [
      {
        category: 'هواتف', name: 'سامسونج جالاكسي S23', description: '128/256 جيجا', price_cents: 190000, unit: 'piece', stock_qty: 6, image_emoji: '📱', sku: 'AJ-S23-1', brand: 'Samsung',
        options: [
          { name: 'اللون', min: 1, max: 1, choices: [{ label: 'أسود' }, { label: 'كريمي' }] },
          { name: 'سعة التخزين', min: 1, max: 1, choices: [{ label: '128GB' }, { label: '256GB', price_delta_cents: 12000 }] },
        ],
      },
      { category: 'إكسسوارات', name: 'سماعات لاسلكية', description: '', price_cents: 9000, unit: 'piece', stock_qty: 20, image_emoji: '🎧', sku: 'AJ-EAR-1' },
    ],
  );

  // ---- electronics (category: electronics, cod_limit) ----
  storeIds['إلكترو بلس'] = addStore(
    { name: 'إلكترو بلس', category: 'electronics', description: 'أجهزة كهربائية ومنزلية', city_id: 'ramallah', lat: 31.9000, lng: 35.1990, address: 'شارع المنارة، رام الله', phone: '+970599500100', min_order_cents: 0, prep_minutes: 15 },
    [
      { category: 'تلفزيونات', name: 'تلفزيون سامسونج 55 بوصة', description: '4K Smart TV', price_cents: 320000, unit: 'piece', stock_qty: 5, image_emoji: '📺', sku: 'EP-TV55-1', brand: 'Samsung' },
      { category: 'أجهزة منزلية', name: 'غسالة ملابس أوتوماتيك', description: '8 كغ', price_cents: 280000, unit: 'piece', stock_qty: 4, image_emoji: '🧺', sku: 'EP-WASH-1' },
      { category: 'إكسسوارات', name: 'سماعات بلوتوث', description: '', price_cents: 8000, unit: 'piece', stock_qty: 25, image_emoji: '🎧', sku: 'EP-BT-1' },
    ],
  );

  // ---- bakery (category: bakery) ----
  storeIds['مخبز الصباح'] = addStore(
    { name: 'مخبز الصباح', category: 'bakery', description: 'مخبوزات طازجة يومياً', city_id: 'ramallah', lat: 31.9055, lng: 35.2070, address: 'شارع البيرة القديمة، البيرة', phone: '+970599600100', min_order_cents: 500, prep_minutes: 10 },
    [
      { category: 'خبز', name: 'خبز طابون', description: '', price_cents: 200, unit: 'piece', stock_qty: 60, image_emoji: '🍞', sku: 'MS-TABOON-1' },
      { category: 'معجنات', name: 'كعك بالسمسم', description: '', price_cents: 150, unit: 'piece', stock_qty: 80, image_emoji: '🥨', sku: 'MS-KAAK-1' },
      { category: 'معجنات', name: 'كرواسون بالزعتر', description: '', price_cents: 300, unit: 'piece', stock_qty: 40, image_emoji: '🥐', sku: 'MS-CROIS-1' },
    ],
  );

  return storeIds;
}

export function seedDemoUsers(db, password) {
  const U = db.prepare('INSERT OR IGNORE INTO users (email,password_hash,name,phone,role,store_id) VALUES (?,?,?,?,?,?)');
  const h = bcrypt.hashSync(password, 10);
  const storeIdFor = (name) => db.prepare('SELECT id FROM stores WHERE name=?').get(name)?.id ?? null;
  U.run('admin@demo.local', h, 'مدير النظام', '+970599111222', 'admin', null);
  U.run('courier@demo.local', h, 'مندوب تجريبي', '+970599123456', 'courier', null);
  U.run('customer@demo.local', h, 'زبون تجريبي', '+970599654321', 'customer', null);
  U.run('restaurant1@demo.local', h, 'طاقم فلافل الحارة', '+970599333444', 'merchant', storeIdFor('فلافل الحارة'));
  U.run('grocery1@demo.local', h, 'طاقم بقالة الأمل', '+970599333555', 'merchant', storeIdFor('بقالة الأمل'));
  U.run('pharmacy1@demo.local', h, 'طاقم صيدلية الشفاء', '+970599333666', 'merchant', storeIdFor('صيدلية الشفاء'));
  U.run('mobileshop1@demo.local', h, 'طاقم موبايل زون', '+970599333777', 'merchant', storeIdFor('موبايل زون'));
  U.run('electronics1@demo.local', h, 'طاقم إلكترو بلس', '+970599333888', 'merchant', storeIdFor('إلكترو بلس'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.env.NODE_ENV === 'production') { console.error('Refusing to create demo users in production'); process.exit(1); }
  const db = openDb(process.env.DB_PATH || './data.sqlite');
  seed(db);
  seedDemoUsers(db, 'demo-password-1');
  console.log('seeded (demo accounts password: demo-password-1)');
}
