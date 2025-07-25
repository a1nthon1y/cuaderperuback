const pool = require("../config/db");

/**
 * Obtener todas las compras con proveedor y materiales
 */
const getAllCompras = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        c.id AS compra_id,
        c.fecha_compra,
        c.estado,
        c.fecha_estimada_llegada,
        c.observaciones,
        p.id AS proveedor_id,
        p.nombre AS proveedor_nombre,
        json_agg(json_build_object(
          'material_id', m.id,
          'material_nombre', m.nombre,
          'unidad_medida', m.unidad_medida,
          'cantidad', dc.cantidad,
          'precio_unitario', dc.precio_unitario
        )) AS materiales
      FROM compras c
      JOIN proveedores p ON c.proveedor_id = p.id
      JOIN detalle_compras dc ON c.id = dc.compra_id
      JOIN materiales m ON dc.material_id = m.id
      GROUP BY c.id, p.id
      ORDER BY c.fecha_compra DESC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Error al obtener compras:", error);
    res.status(500).json({ error: "Error al obtener compras" });
  }
};

/**
 * Crear nueva orden de compra
 */
const createCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { proveedor_id, detalles, fecha_estimada_llegada, observaciones } = req.body;

    await client.query("BEGIN");

    const compraResult = await client.query(
      `INSERT INTO compras (proveedor_id, fecha_compra, estado, fecha_estimada_llegada, observaciones) 
       VALUES ($1, NOW(), 'pendiente', $2, $3) 
       RETURNING id, proveedor_id, fecha_compra, estado, fecha_estimada_llegada, observaciones`,
      [proveedor_id, fecha_estimada_llegada, observaciones]
    );
    const compra = compraResult.rows[0];
    const compraId = compra.id;

    for (const item of detalles) {
      const { material_id, cantidad, precio_unitario } = item;

      await client.query(
        `INSERT INTO detalle_compras (compra_id, material_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)`,
        [compraId, material_id, cantidad, precio_unitario]
      );

      await client.query(
        `UPDATE materiales SET stock_actual = stock_actual + $1 WHERE id = $2`,
        [cantidad, material_id]
      );
    }

    await client.query("COMMIT");

    const compraCompletaResult = await client.query(`
      SELECT 
        c.id AS compra_id,
        c.fecha_compra,
        c.estado,
        c.fecha_estimada_llegada,
        c.observaciones,
        p.id AS proveedor_id,
        p.nombre AS proveedor_nombre,
        json_agg(json_build_object(
          'material_id', m.id,
          'material_nombre', m.nombre,
          'unidad_medida', m.unidad_medida,
          'cantidad', dc.cantidad,
          'precio_unitario', dc.precio_unitario
        )) AS materiales
      FROM compras c
      JOIN proveedores p ON c.proveedor_id = p.id
      JOIN detalle_compras dc ON c.id = dc.compra_id
      JOIN materiales m ON dc.material_id = m.id
      WHERE c.id = $1
      GROUP BY c.id, p.id
    `, [compraId]);

    res.status(201).json({
      message: "Compra registrada",
      compra: compraCompletaResult.rows[0]
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al registrar compra:", error);
    res.status(500).json({ error: error.message || "Error al registrar compra" });
  } finally {
    client.release();
  }
};

/**
 * Actualizar Compra
 */
const updateCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { proveedor_id, detalles, fecha_estimada_llegada, observaciones } = req.body;

    const compraActual = await client.query("SELECT estado FROM compras WHERE id = $1", [id]);
    if (compraActual.rows.length === 0) {
      return res.status(404).json({ error: "Compra no encontrada" });
    }
    if (compraActual.rows[0].estado !== "pendiente") {
      return res.status(400).json({ error: "Solo se pueden editar compras en estado pendiente" });
    }

    await client.query("BEGIN");

    await client.query(
      `UPDATE compras 
       SET proveedor_id = $1, fecha_estimada_llegada = $2, observaciones = $3 
       WHERE id = $4`,
      [proveedor_id, fecha_estimada_llegada, observaciones, id]
    );

    await client.query(`DELETE FROM detalle_compras WHERE compra_id = $1`, [id]);

    for (const item of detalles) {
      const { material_id, cantidad, precio_unitario } = item;
      await client.query(
        `INSERT INTO detalle_compras (compra_id, material_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)`,
        [id, material_id, cantidad, precio_unitario]
      );
    }

    await client.query("COMMIT");
    res.json({ message: "Compra actualizada correctamente" });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al actualizar compra:", error);
    res.status(500).json({ error: "Error al actualizar compra" });
  } finally {
    client.release();
  }
};

/**
 * Cambiar estado de compra
 */
/**
 * Cambiar estado de compra
 */
const updateEstadoCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { estado } = req.body;

    await client.query("BEGIN");

    // 1. Verificar estado actual
    const compraActual = await client.query(`SELECT estado FROM compras WHERE id = $1`, [id]);
    if (compraActual.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Compra no encontrada" });
    }

    const estadoAnterior = compraActual.rows[0].estado;

    // 🚫 No permitir cambios si ya está "recibido"
    if (estadoAnterior === "recibido") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "No se puede cambiar el estado. La compra ya fue recibida." });
    }

    // 2. Actualizar estado
    const result = await client.query(
      `UPDATE compras SET estado = $1 WHERE id = $2 RETURNING *`,
      [estado, id]
    );

    // 3. Si pasa a "recibido", sumar stock
    if (estado === "recibido") {
      const detalles = await client.query(
        `SELECT material_id, cantidad FROM detalle_compras WHERE compra_id = $1`,
        [id]
      );

      for (const item of detalles.rows) {
        await client.query(
          `UPDATE materiales SET stock_actual = stock_actual + $1 WHERE id = $2`,
          [item.cantidad, item.material_id]
        );
      }
    }

    await client.query("COMMIT");
    res.json({ message: "Estado actualizado", compra: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al actualizar estado:", error);
    res.status(500).json({ error: "Error al actualizar estado" });
  } finally {
    client.release();
  }
};


/**
 * Eliminar Compra
 */
const deleteCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query("BEGIN");
    await client.query("DELETE FROM detalle_compras WHERE compra_id = $1", [id]);
    const result = await client.query("DELETE FROM compras WHERE id = $1 RETURNING *", [id]);
    await client.query("COMMIT");

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Compra no encontrada" });
    }

    res.json({ message: "Compra eliminada correctamente", compra: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al eliminar compra:", error);
    res.status(500).json({ error: "Error al eliminar compra" });
  } finally {
    client.release();
  }
};

module.exports = {
  getAllCompras,
  createCompra,
  updateEstadoCompra,
  deleteCompra,
  updateCompra
};
