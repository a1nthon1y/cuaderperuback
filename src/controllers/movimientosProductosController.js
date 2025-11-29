// controllers/movimientosController.js
const pool = require("../config/db");

// 📌 Listar movimientos (con filtros opcionales)
exports.getMovimientosProductos = async (req, res) => {
  try {
    const { tipo, producto_id, origen, fecha_desde, fecha_hasta, incluir_inactivos } = req.query;

    // ✅ Base query
    let query = `
      SELECT 
        mp.id, 
        pr.nombre AS producto, 
        mp.tipo, 
        mp.cantidad, 
        mp.motivo, 
        mp.origen,
        mp.stock_resultante,
        mp.fecha,
        mp.activo
      FROM movimientos_productos mp
      JOIN productos_realizados pr ON mp.producto_id = pr.id
      WHERE 1=1
    `;

    const params = [];

    // ✅ Mostrar solo los activos (por defecto)
    if (!incluir_inactivos || incluir_inactivos === "false") {
      query += ` AND mp.activo = true`;
    }

    // ✅ Filtros dinámicos
    if (tipo) {
      params.push(tipo);
      query += ` AND mp.tipo = $${params.length}`;
    }

    if (producto_id) {
      params.push(producto_id);
      query += ` AND mp.producto_id = $${params.length}`;
    }

    if (origen) {
      params.push(origen);
      query += ` AND mp.origen = $${params.length}`;
    }

    if (fecha_desde && fecha_hasta) {
      params.push(fecha_desde, fecha_hasta);
      query += ` AND mp.fecha BETWEEN $${params.length - 1} AND $${params.length}`;
    }

    query += " ORDER BY mp.fecha DESC";

    const result = await pool.query(query, params);
    res.json(result.rows);

  } catch (err) {
    console.error("Error getMovimientosProductos:", err);
    res.status(500).json({ error: "Error al obtener movimientos de productos" });
  }
};


// 📌 Crear movimiento manual
exports.createMovimientoProducto = async (req, res) => {
  const client = await pool.connect();
  try {
    const { producto_id, tipo, cantidad, motivo } = req.body;

    if (!producto_id || !tipo || !cantidad || cantidad <= 0) {
      return res.status(400).json({ error: "Datos inválidos" });
    }

    await client.query("BEGIN");

    const producto = await client.query(
      "SELECT stock_actual FROM productos_realizados WHERE id=$1",
      [producto_id]
    );
    if (producto.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    const stockActual = producto.rows[0].stock_actual;

    if (tipo === "salida" && stockActual < cantidad) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Stock insuficiente para realizar la salida" });
    }

    const stockResultante =
      tipo === "entrada" ? stockActual + cantidad : stockActual - cantidad;

    const result = await client.query(
      `INSERT INTO movimientos_productos 
        (producto_id, tipo, cantidad, motivo, origen, stock_resultante, activo, fecha) 
       VALUES ($1, $2, $3, $4, 'manual', $5, true, NOW()) 
       RETURNING *`,
      [producto_id, tipo, cantidad, motivo, stockResultante]
    );

    await client.query(
      `UPDATE productos_realizados 
       SET stock_actual = $2, actualizado_en = NOW()
       WHERE id = $1`,
      [producto_id, stockResultante]
    );

    await client.query("COMMIT");

    res.json(result.rows[0]);
  } catch (err) {
    await pool.query("ROLLBACK");
    console.error("Error createMovimientoProducto:", err);
    res.status(500).json({ error: "Error al registrar movimiento de producto" });
  } finally {
    client.release();
  }
};

// 📌 Eliminar movimiento (borrado lógico + reversión de stock)
exports.deleteMovimientoProducto = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query("BEGIN");

    const movimientoRes = await client.query(
      "SELECT * FROM movimientos_productos WHERE id = $1 AND activo = true",
      [id]
    );

    if (movimientoRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res
        .status(404)
        .json({ error: "Movimiento no encontrado o ya eliminado" });
    }

    const movimiento = movimientoRes.rows[0];
    const { producto_id, tipo, cantidad, origen } = movimiento;

    if (origen !== "manual") {
      await client.query("ROLLBACK");
      return res
        .status(400)
        .json({
          error: "Solo se pueden eliminar movimientos registrados manualmente",
        });
    }

    // ✅ Convertir valores numéricos
    const cantidadNum = Number(cantidad);

    if (isNaN(cantidadNum) || cantidadNum <= 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Cantidad inválida" });
    }

    // ⚙️ Revertir el stock del producto
    await client.query(
      `
  UPDATE productos_realizados
  SET stock_actual = stock_actual + 
    CASE WHEN $2 = 'entrada' THEN (-$3::numeric) ELSE ($3::numeric) END,
      actualizado_en = NOW()
  WHERE id = $1
`,
      [producto_id, tipo, cantidadNum]
    );


    // ⚙️ Borrado lógico
    await client.query(
      `UPDATE movimientos_productos SET activo = false, fecha = NOW() WHERE id = $1`,
      [id]
    );

    await client.query("COMMIT");

    res.json({
      message: "✅ Movimiento eliminado correctamente y stock revertido.",
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error deleteMovimientoProducto:", err);
    res
      .status(500)
      .json({ error: "Error interno al eliminar movimiento de producto" });
  } finally {
    client.release();
  }
};

// 📌 Editar movimiento manual (cantidad y motivo)
exports.updateMovimientoProducto = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    let { cantidad, motivo } = req.body;

    cantidad = Number(cantidad);

    if (!cantidad || cantidad <= 0) {
      return res.status(400).json({ error: "Cantidad inválida" });
    }

    await client.query("BEGIN");

    const movimientoRes = await client.query(
      "SELECT * FROM movimientos_productos WHERE id = $1 AND activo = true",
      [id]
    );

    if (movimientoRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return res
        .status(404)
        .json({ error: "Movimiento no encontrado o ya eliminado" });
    }

    const movimiento = movimientoRes.rows[0];
    const {
      producto_id,
      tipo,
      cantidad: cantidadOriginal,
      origen,
    } = movimiento;

    if (origen !== "manual") {
      await client.query("ROLLBACK");
      return res
        .status(400)
        .json({
          error: "Solo se pueden editar movimientos registrados manualmente",
        });
    }

    const cantidadOriginalNum = Number(cantidadOriginal);

    // ⚙️ Revertir efecto del movimiento original
    await client.query(
      `
  UPDATE productos_realizados
  SET stock_actual = stock_actual + 
    CASE WHEN $2 = 'entrada' THEN (-$3::numeric) ELSE ($3::numeric) END
  WHERE id = $1
`,
      [producto_id, tipo, cantidadOriginalNum]
    );


    // 📊 Consultar stock actual luego de revertir
    const productoRes = await client.query(
      "SELECT stock_actual FROM productos_realizados WHERE id = $1",
      [producto_id]
    );

    const stockActual = Number(productoRes.rows[0].stock_actual);

    if (isNaN(stockActual)) {
      await client.query("ROLLBACK");
      return res.status(500).json({ error: "Error al obtener stock actual" });
    }

    // ❌ Validar stock si el nuevo movimiento es salida
    if (tipo === "salida" && stockActual < cantidad) {
      await client.query("ROLLBACK");
      return res
        .status(400)
        .json({ error: "Stock insuficiente para actualizar el movimiento" });
    }

    // ✅ Calcular nuevo stock resultante
    const stockResultante =
      tipo === "entrada" ? stockActual + cantidad : stockActual - cantidad;

    // 🔄 Actualizar movimiento
    const result = await client.query(
      `
      UPDATE movimientos_productos
      SET cantidad = $1,
          motivo = $2,
          stock_resultante = $3,
          fecha = NOW()
      WHERE id = $4
      RETURNING *
    `,
      [cantidad, motivo, stockResultante, id]
    );

    // 🔄 Actualizar stock del producto
    await client.query(
      `
      UPDATE productos_realizados
      SET stock_actual = $2,
          actualizado_en = NOW()
      WHERE id = $1
    `,
      [producto_id, stockResultante]
    );

    await client.query("COMMIT");

    res.json({
      message: "✅ Movimiento actualizado correctamente.",
      movimiento: result.rows[0],
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error updateMovimientoProducto:", err);
    res
      .status(500)
      .json({ error: "Error interno al actualizar movimiento de producto" });
  } finally {
    client.release();
  }
};
