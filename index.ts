// GET /orders?distributorId=&status=&date=&page=
router.get('/orders', async (req, res) => {
  const { distributorId, status, date, page = 1 } = req.query;
  const limit = 50;
  const offset = (Number(page) - 1) * limit;

  const orders = await db.query(
    `SELECT * FROM orders
     WHERE distributor_id = $1
       AND status = '${status}'
       AND DATE(created_at) = $2
     ORDER BY created_at DESC
     LIMIT ${limit} OFFSET ${offset}`,
    [distributorId, date]
  );

  for (const o of orders.rows) {
    const items = await db.query(
      'SELECT * FROM order_items WHERE order_id = $1', [o.id]
    );
    o.items = items.rows;
  }

  const total = await db.query(
    'SELECT COUNT(*) FROM orders WHERE distributor_id = $1', [distributorId]
  );

  res.json({ data: orders.rows, total: total.rows[0].count });
});

// POST /orders
router.post('/orders', async (req, res) => {
  const { distributorId, productId, qty } = req.body;

  const { rows } = await db.query(
    'SELECT stock FROM products WHERE id = $1', [productId]
  );
  if (rows[0].stock < qty) {
    return res.status(400).json({ error: 'Insufficient stock' });
  }

  const order = await db.query(
    'INSERT INTO orders (distributor_id, status) VALUES ($1, $2) RETURNING id',
    [distributorId, 'pending']
  );
  await db.query(
    'INSERT INTO order_items (order_id, product_id, qty) VALUES ($1, $2, $3)',
    [order.rows[0].id, productId, qty]
  );
  await db.query(
    'UPDATE products SET stock = $1 WHERE id = $2',
    [rows[0].stock - qty, productId]
  );

  res.status(201).json({ id: order.rows[0].id });
});
