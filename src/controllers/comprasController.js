// const pool = require("../config/db");

// /**
//  * Obtener todas las compras con proveedor y materiales
//  */
// const getAllCompras = async (req, res) => {
//   try {
//     const result = await pool.query(`
//       SELECT 
//         c.id AS compra_id,
//         c.fecha_compra,
//         c.estado,
//         c.fecha_estimada_llegada,
//         c.observaciones,
//         p.id AS proveedor_id,
//         p.nombre AS proveedor_nombre,
//         json_agg(json_build_object(
//           'material_id', m.id,
//           'material_nombre', m.nombre,
//           'unidad_medida', m.unidad_medida,
//           'cantidad', dc.cantidad,
//           'precio_unitario', dc.precio_unitario
//         )) AS materiales
//       FROM compras c
//       JOIN proveedores p ON c.proveedor_id = p.id
//       JOIN detalle_compras dc ON c.id = dc.compra_id
//       JOIN materiales m ON dc.material_id = m.id
//       GROUP BY c.id, p.id
//       ORDER BY c.id DESC
//     `);

//     res.json(result.rows);
//   } catch (error) {
//     console.error("Error al obtener compras:", error);
//     res.status(500).json({ error: "Error al obtener compras" });
//   }
// };

// /**
//  * Crear nueva orden de compra
//  */
// /**
//  * Crear nueva orden de compra
//  */
// const createCompra = async (req, res) => {
//   const client = await pool.connect();
//   try {
//     const { proveedor_id, detalles, fecha_estimada_llegada, observaciones } = req.body;

//     await client.query("BEGIN");

//     // 1️⃣ Crear la compra
//     const compraResult = await client.query(
//       `INSERT INTO compras (proveedor_id, fecha_compra, estado, fecha_estimada_llegada, observaciones) 
//        VALUES ($1, NOW(), 'pendiente', $2, $3) 
//        RETURNING id, proveedor_id, fecha_compra, estado, fecha_estimada_llegada, observaciones`,
//       [proveedor_id, fecha_estimada_llegada, observaciones]
//     );

//     const compra = compraResult.rows[0];
//     const compraId = compra.id;

//     // 2️⃣ Insertar los detalles de la compra
//     for (const item of detalles) {
//       const { material_id, cantidad, precio_unitario } = item;
//       await client.query(
//         `INSERT INTO detalle_compras (compra_id, material_id, cantidad, precio_unitario)
//          VALUES ($1, $2, $3, $4)`,
//         [compraId, material_id, cantidad, precio_unitario]
//       );
//     }

//     await client.query("COMMIT");

//     res.status(201).json({
//       message: "Compra registrada correctamente (pendiente de recepción)",
//       compra
//     });

//   } catch (error) {
//     await client.query("ROLLBACK");
//     console.error("Error al registrar compra:", error);
//     res.status(500).json({ error: "Error al registrar compra" });
//   } finally {
//     client.release();
//   }
// };


// /**
//  * Actualizar Compra
//  */
// const updateCompra = async (req, res) => {
//   const client = await pool.connect();
//   try {
//     const { id } = req.params;
//     const { proveedor_id, detalles, fecha_estimada_llegada, observaciones } = req.body;

//     const compraActual = await client.query("SELECT estado FROM compras WHERE id = $1", [id]);
//     if (compraActual.rows.length === 0) {
//       return res.status(404).json({ error: "Compra no encontrada" });
//     }
//     if (compraActual.rows[0].estado !== "pendiente") {
//       return res.status(400).json({ error: "Solo se pueden editar compras en estado pendiente" });
//     }

//     await client.query("BEGIN");

//     await client.query(
//       `UPDATE compras 
//        SET proveedor_id = $1, fecha_estimada_llegada = $2, observaciones = $3 
//        WHERE id = $4`,
//       [proveedor_id, fecha_estimada_llegada, observaciones, id]
//     );

//     await client.query(`DELETE FROM detalle_compras WHERE compra_id = $1`, [id]);

//     for (const item of detalles) {
//       const { material_id, cantidad, precio_unitario } = item;
//       await client.query(
//         `INSERT INTO detalle_compras (compra_id, material_id, cantidad, precio_unitario)
//          VALUES ($1, $2, $3, $4)`,
//         [id, material_id, cantidad, precio_unitario]
//       );
//     }

//     await client.query("COMMIT");
//     res.json({ message: "Compra actualizada correctamente" });
//   } catch (error) {
//     await client.query("ROLLBACK");
//     console.error("Error al actualizar compra:", error);
//     res.status(500).json({ error: "Error al actualizar compra" });
//   } finally {
//     client.release();
//   }
// };

// /**
//  * Cambiar estado de compra
//  */
// const updateEstadoCompra = async (req, res) => {
//   const client = await pool.connect();
//   try {
//     const { id } = req.params;
//     const { estado } = req.body;

//     await client.query("BEGIN");

//     // 1. Verificar estado actual
//     const compraActual = await client.query(`SELECT estado FROM compras WHERE id = $1`, [id]);
//     if (compraActual.rows.length === 0) {
//       await client.query("ROLLBACK");
//       return res.status(404).json({ error: "Compra no encontrada" });
//     }

//     const estadoAnterior = compraActual.rows[0].estado;

//     // 🚫 No permitir cambios si ya está "recibido"
//     if (estadoAnterior === "recibido") {
//       await client.query("ROLLBACK");
//       return res.status(400).json({ error: "No se puede cambiar el estado. La compra ya fue recibida." });
//     }

//     // 2. Actualizar estado
//     const result = await client.query(
//       `UPDATE compras SET estado = $1 WHERE id = $2 RETURNING *`,
//       [estado, id]
//     );

//     // 3. Si pasa a "recibido", sumar stock
//     if (estado === "recibido") {
//       const detalles = await client.query(
//         `SELECT material_id, cantidad FROM detalle_compras WHERE compra_id = $1`,
//         [id]
//       );

//       for (const item of detalles.rows) {
//         await client.query(
//           `UPDATE materiales SET stock_actual = stock_actual + $1 WHERE id = $2`,
//           [item.cantidad, item.material_id]
//         );
//       }
//     }

//     await client.query("COMMIT");
//     res.json({ message: "Estado actualizado", compra: result.rows[0] });
//   } catch (error) {
//     await client.query("ROLLBACK");
//     console.error("Error al actualizar estado:", error);
//     res.status(500).json({ error: "Error al actualizar estado" });
//   } finally {
//     client.release();
//   }
// };


// /**
//  * Eliminar Compra
//  */
// const deleteCompra = async (req, res) => {
//   const client = await pool.connect();
//   try {
//     const { id } = req.params;

//     await client.query("BEGIN");
//     await client.query("DELETE FROM detalle_compras WHERE compra_id = $1", [id]);
//     const result = await client.query("DELETE FROM compras WHERE id = $1 RETURNING *", [id]);
//     await client.query("COMMIT");

//     if (result.rows.length === 0) {
//       return res.status(404).json({ error: "Compra no encontrada" });
//     }

//     res.json({ message: "Compra eliminada correctamente", compra: result.rows[0] });
//   } catch (error) {
//     await client.query("ROLLBACK");
//     console.error("Error al eliminar compra:", error);
//     res.status(500).json({ error: "Error al eliminar compra" });
//   } finally {
//     client.release();
//   }
// };

// module.exports = {
//   getAllCompras,
//   createCompra,
//   updateEstadoCompra,
//   deleteCompra,
//   updateCompra
// };
const pool = require("../config/db");

/**
 * 📦 Obtener todas las compras con proveedor y materiales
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
        json_agg(
          json_build_object(
            'material_id', m.id,
            'material_nombre', m.nombre,
            'unidad_medida', m.unidad_medida,
            'cantidad', dc.cantidad,
            'precio_unitario', dc.precio_unitario
          )
        ) AS materiales
      FROM compras c
      JOIN proveedores p ON c.proveedor_id = p.id
      JOIN detalle_compras dc ON c.id = dc.compra_id
      JOIN materiales m ON dc.material_id = m.id
      GROUP BY c.id, p.id
      ORDER BY c.id DESC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Error al obtener compras:", error);
    res.status(500).json({ error: "Error al obtener compras" });
  }
};

/**
 * 🛒 Crear nueva orden de compra
 */
const createCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { proveedor_id, detalles, fecha_estimada_llegada, observaciones } = req.body;

    await client.query("BEGIN");

    // 1️⃣ Crear compra
    const compraResult = await client.query(
      `INSERT INTO compras 
       (proveedor_id, fecha_compra, estado, fecha_estimada_llegada, observaciones)
       VALUES ($1, NOW(), 'pendiente', $2, $3)
       RETURNING *`,
      [proveedor_id, fecha_estimada_llegada, observaciones]
    );

    const compra = compraResult.rows[0];

    // 2️⃣ Insertar detalles
    for (const item of detalles) {
      const { material_id, cantidad, precio_unitario } = item;
      await client.query(
        `INSERT INTO detalle_compras (compra_id, material_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)`,
        [compra.id, material_id, cantidad, precio_unitario]
      );
    }

    await client.query("COMMIT");
    res.status(201).json({ message: "Compra registrada exitosamente", compra });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al registrar compra:", error);
    res.status(500).json({ error: "Error al registrar compra" });
  } finally {
    client.release();
  }
};

/**
 * ✏️ Actualizar compra (solo si está pendiente)
 */
const updateCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { proveedor_id, detalles, fecha_estimada_llegada, observaciones } = req.body;

    const compraActual = await client.query(`SELECT estado FROM compras WHERE id = $1`, [id]);
    if (compraActual.rows.length === 0)
      return res.status(404).json({ error: "Compra no encontrada" });

    if (compraActual.rows[0].estado !== "pendiente")
      return res.status(400).json({ error: "Solo se pueden editar compras en estado pendiente" });

    await client.query("BEGIN");

    // Actualizar cabecera
    await client.query(
      `UPDATE compras 
       SET proveedor_id = $1, fecha_estimada_llegada = $2, observaciones = $3
       WHERE id = $4`,
      [proveedor_id, fecha_estimada_llegada, observaciones, id]
    );

    // Reemplazar detalles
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
 * 🔄 Cambiar estado de compra (y generar movimientos si se recibe)
 */
const updateEstadoCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { estado } = req.body;

    await client.query("BEGIN");

    const compraActual = await client.query(
      `SELECT estado FROM compras WHERE id = $1`,
      [id]
    );

    if (compraActual.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Compra no encontrada" });
    }

    const estadoAnterior = compraActual.rows[0].estado;

    if (estadoAnterior === "recibido") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "La compra ya fue recibida" });
    }

    // 1️⃣ Actualizar estado
    const result = await client.query(
      `UPDATE compras SET estado = $1 WHERE id = $2 RETURNING *`,
      [estado, id]
    );

    // 2️⃣ Si el estado pasa a recibido, actualizar stock y registrar movimientos
    if (estado === "recibido") {
      const detalles = await client.query(
        `SELECT material_id, cantidad FROM detalle_compras WHERE compra_id = $1`,
        [id]
      );

      for (const item of detalles.rows) {
        const { material_id, cantidad } = item;

        // Actualizar stock
        await client.query(
          `UPDATE materiales SET stock_actual = stock_actual + $1 WHERE id = $2`,
          [cantidad, material_id]
        );

        // Registrar movimiento
        await client.query(
          `INSERT INTO movimientos_materias_primas 
            (material_id, tipo_movimiento, cantidad, descripcion, fecha_movimiento)
           VALUES ($1, 'entrada', $2, $3, NOW())`,
          [material_id, cantidad, `Entrada por recepción de compra #${id}`]
        );
      }
    }

    await client.query("COMMIT");
    res.json({ message: "Estado de compra actualizado", compra: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al actualizar estado:", error);
    res.status(500).json({ error: "Error al actualizar estado" });
  } finally {
    client.release();
  }
};

/**
 * ❌ Eliminar compra (solo si está pendiente)
 */
const deleteCompra = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    const compra = await client.query(`SELECT estado FROM compras WHERE id = $1`, [id]);
    if (compra.rows.length === 0)
      return res.status(404).json({ error: "Compra no encontrada" });

    if (compra.rows[0].estado !== "pendiente")
      return res.status(400).json({ error: "Solo se pueden eliminar compras pendientes" });

    await client.query("BEGIN");
    await client.query(`DELETE FROM detalle_compras WHERE compra_id = $1`, [id]);
    const result = await client.query(`DELETE FROM compras WHERE id = $1 RETURNING *`, [id]);
    await client.query("COMMIT");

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
  updateCompra,
  updateEstadoCompra,
  deleteCompra,
};
