const pool = require("../config/db");

// 📌 Listar productos activos
exports.getProductos = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT * FROM productos_realizados 
      ORDER BY id ASC
    `);
    res.json(result.rows);
  } catch (error) {
    console.error("Error al obtener productos:", error);
    res.status(500).json({ error: "Error al obtener productos" });
  }
};

// 📌 Crear producto (con movimiento inicial si tiene stock)
exports.createProducto = async (req, res) => {
  const client = await pool.connect();
  try {
    const { nombre, descripcion, stock_actual, precio_unitario, estado } = req.body;

    await client.query("BEGIN");

    // 1️⃣ Crear producto
    const result = await client.query(
      `INSERT INTO productos_realizados 
        (nombre, descripcion, stock_actual, precio_unitario, creado_en, actualizado_en, estado)
       VALUES ($1, $2, $3, $4, NOW(), NOW(), $5)
       RETURNING *`,
      [nombre, descripcion, stock_actual || 0, precio_unitario, estado ?? true]
    );

    const nuevoProducto = result.rows[0];

    // 2️⃣ Registrar movimiento inicial si hay stock
    if (nuevoProducto.stock_actual > 0) {
      await client.query(
        `INSERT INTO movimientos_productos 
          (producto_id, tipo, cantidad, stock_resultante, origen, motivo, fecha, activo)
         VALUES ($1, 'entrada', $2, $3, 'manual', 'Registro inicial de producto', NOW(), true)`,
        [nuevoProducto.id, nuevoProducto.stock_actual, nuevoProducto.stock_actual]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Producto creado exitosamente",
      producto: nuevoProducto,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al crear producto:", error);
    res.status(500).json({ error: "Error al crear producto" });
  } finally {
    client.release();
  }
};

// 📌 Actualizar producto (con registro de movimiento si cambia stock)
exports.updateProducto = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { nombre, descripcion, stock_actual, precio_unitario, estado } = req.body;

    await client.query("BEGIN");

    // 1️⃣ Obtener producto actual
    const result = await client.query(
      "SELECT * FROM productos_realizados WHERE id = $1",
      [id]
    );

    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    const productoActual = result.rows[0];
    const diferencia = stock_actual - productoActual.stock_actual;

    // 2️⃣ Actualizar producto
    const updateResult = await client.query(
      `UPDATE productos_realizados
         SET nombre = $1,
             descripcion = $2,
             stock_actual = $3,
             precio_unitario = $4,
             estado = $5,
             actualizado_en = NOW()
       WHERE id = $6
       RETURNING *`,
      [
        nombre || productoActual.nombre,
        descripcion || productoActual.descripcion,
        stock_actual,
        precio_unitario !== undefined ? precio_unitario : productoActual.precio_unitario,
        estado !== undefined ? estado : productoActual.estado,
        id,
      ]
    );

    const productoActualizado = updateResult.rows[0];

    // 3️⃣ Si cambió el stock, registrar un movimiento
    if (diferencia !== 0) {
      await client.query(
        `INSERT INTO movimientos_productos
          (producto_id, tipo, cantidad, stock_resultante, origen, motivo, fecha, activo)
         VALUES ($1, $2, $3, $4, 'manual', 'Ajuste de stock por actualización', NOW(), true)`,
        [
          id,
          diferencia > 0 ? "entrada" : "salida",
          Math.abs(diferencia),
          stock_actual,
        ]
      );
    }

    await client.query("COMMIT");
    res.json({ message: "Producto actualizado correctamente", producto: productoActualizado });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al actualizar producto:", error);
    res.status(500).json({ error: "Error al actualizar producto" });
  } finally {
    client.release();
  }
};

// 📌 Eliminar producto (solo si no tiene movimientos)
exports.deleteProducto = async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar si tiene movimientos
    const movimientos = await pool.query(
      "SELECT COUNT(*) FROM movimientos_productos WHERE producto_id = $1",
      [id]
    );

    if (parseInt(movimientos.rows[0].count) > 0) {
      return res.status(400).json({
        error: "No se puede eliminar el producto porque tiene movimientos registrados. Desactívalo en su lugar.",
      });
    }

    const result = await pool.query("DELETE FROM productos_realizados WHERE id = $1 RETURNING *", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    res.json({ message: "Producto eliminado correctamente", producto: result.rows[0] });
  } catch (error) {
    console.error("Error al eliminar producto:", error);
    res.status(500).json({ error: "Error al eliminar producto" });
  }
};

// 📌 Activar o desactivar producto
exports.toggleProductoStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado } = req.body; // true o false

    const result = await pool.query(
      `UPDATE productos_realizados
         SET estado = $1, actualizado_en = NOW()
       WHERE id = $2
       RETURNING id, nombre, descripcion, stock_actual, precio_unitario, estado, creado_en, actualizado_en`,
      [estado, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Producto no encontrado" });
    }

    res.json({
      message: `Producto ${estado ? "activado" : "desactivado"} correctamente`,
      producto: result.rows[0],
    });
  } catch (error) {
    console.error("Error al actualizar estado del producto:", error);
    res.status(500).json({ error: "Error al actualizar estado del producto" });
  }
};
