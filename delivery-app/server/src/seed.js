import bcrypt from 'bcryptjs';
import { openDb } from './db.js';

export function seed(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM restaurants').get().n > 0) return;
  const R = db.prepare('INSERT INTO restaurants (name,cuisine,description,lat,lng,address,min_order_cents,prep_minutes) VALUES (?,?,?,?,?,?,?,?)');
  const M = db.prepare('INSERT INTO menu_items (restaurant_id,category,name,description,price_cents) VALUES (?,?,?,?,?)');
  const data = [
    ['La Parrilla', 'Grill', 'Carnes a la brasa', 40.4168, -3.7038, 'Calle Mayor 12', 1200, 25,
      [['Platos', 'Entrecot', '300 g con patatas', 1890], ['Platos', 'Pollo asado', 'Medio pollo', 1290], ['Bebidas', 'Agua', '50 cl', 150]]],
    ['Sushi Kai', 'Sushi', 'Sushi y poke', 40.4200, -3.7000, 'Calle Alcala 40', 1500, 20,
      [['Rolls', 'California Roll', '8 piezas', 950], ['Rolls', 'Spicy Tuna', '8 piezas', 1050], ['Poke', 'Poke salmon', 'Arroz, salmon, aguacate', 1190]]],
    ['Pizzeria Napoli', 'Pizza', 'Pizza al horno de lena', 40.4130, -3.7100, 'Calle Toledo 5', 1000, 18,
      [['Pizzas', 'Margherita', 'Tomate, mozzarella', 890], ['Pizzas', 'Diavola', 'Salami picante', 1090], ['Bebidas', 'Cola', '33 cl', 200]]],
  ];
  for (const [n, c, d, lat, lng, a, min, prep, items] of data) {
    const id = Number(R.run(n, c, d, lat, lng, a, min, prep).lastInsertRowid);
    for (const [cat, name, desc, price] of items) M.run(id, cat, name, desc, price);
  }
}

export function seedDemoUsers(db, password) {
  const U = db.prepare('INSERT OR IGNORE INTO users (email,password_hash,name,role,restaurant_id) VALUES (?,?,?,?,?)');
  const h = bcrypt.hashSync(password, 10);
  U.run('admin@demo.local', h, 'Admin', 'admin', null);
  U.run('courier@demo.local', h, 'Demo Courier', 'courier', null);
  U.run('customer@demo.local', h, 'Demo Customer', 'customer', null);
  U.run('restaurant1@demo.local', h, 'La Parrilla Staff', 'restaurant', 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.env.NODE_ENV === 'production') { console.error('Refusing to create demo users in production'); process.exit(1); }
  const db = openDb(process.env.DB_PATH || './data.sqlite');
  seed(db);
  seedDemoUsers(db, 'demo-password-1');
  console.log('seeded (demo accounts password: demo-password-1)');
}
