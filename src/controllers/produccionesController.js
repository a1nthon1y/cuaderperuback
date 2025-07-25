const pool = require("../config/db");

// Obtener todas las producciones realizadas
const getAllProducciones = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM producciones_realizadas");
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: "Error al obtener producciones" });
  }
};

// Iniciar una orden de producción (descuenta stock)
// const iniciarProduccion = async (req, res) => {
//   const { orden_id } = req.params;
//   const client = await pool.connect();

//   try {
//     await client.query("BEGIN");

//     const ordenResult = await client.query(
//       `SELECT estado FROM ordenes_produccion WHERE id = $1`,
//       [orden_id]
//     );

//     if (ordenResult.rows.length === 0) {
//       await client.query("ROLLBACK");
//       return res.status(404).json({ error: "Orden no encontrada" });
//     }

//     const estado = ordenResult.rows[0].estado;

//     if (estado === "iniciado") {
//       await client.query("ROLLBACK");
//       return res.status(400).json({ error: "La orden ya fue iniciada" });
//     }

//     if (estado === "finalizado") {
//       await client.query("ROLLBACK");
//       return res.status(400).json({ error: "La orden ya fue finalizada" });
//     }

//     const materialesResult = await client.query(
//       `SELECT material_id, cantidad_necesaria
//        FROM ordenes_materias_primas
//        WHERE orden_id = $1`,
//       [orden_id]
//     );

//     for (const material of materialesResult.rows) {
//       const stockResult = await client.query(
//         `SELECT stock FROM materiales WHERE id = $1`,
//         [material.material_id]
//       );

//       const stockActual = stockResult.rows[0].stock;

//       if (stockActual < material.cantidad_necesaria) {
//         await client.query("ROLLBACK");
//         return res.status(400).json({
//           error: `Stock insuficiente para material con ID ${material.material_id}`,
//         });
//       }

//       await client.query(
//         `UPDATE materiales SET stock = stock - $1 WHERE id = $2`,
//         [material.cantidad_necesaria, material.material_id]
//       );
//     }

//     await client.query(
//       `UPDATE ordenes_produccion
//        SET estado = 'iniciado', fecha_inicio = NOW()
//        WHERE id = $1`,
//       [orden_id]
//     );

//     await client.query("COMMIT");
//     res.json({ message: "Producción iniciada" });
//   } catch (err) {
//     await client.query("ROLLBACK");
//     res.status(500).json({ error: "Error al iniciar producción" });
//   } finally {
//     client.release();
//   }
// };
//antress
// Iniciar una orden de producción (descuenta stock)
const iniciarProduccion = async (req, res) => {
  const { orden_id } = req.params;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const ordenResult = await client.query(
      `SELECT estado FROM ordenes_produccion WHERE id = $1`,
      [orden_id]
    );

    if (ordenResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Orden no encontrada" });
    }

    const estado = ordenResult.rows[0].estado;
    if (estado !== "pendiente") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "La orden ya fue iniciada o finalizada" });
    }

    const materialesResult = await client.query(
      `SELECT material_id, cantidad_necesaria
       FROM ordenes_materias_primas
       WHERE orden_id = $1`,
      [orden_id]
    );

    for (const material of materialesResult.rows) {
      const stockResult = await client.query(
        `SELECT stock FROM materiales WHERE id = $1`,
        [material.material_id]
      );

      const stockActual = stockResult.rows[0].stock;
      if (stockActual < material.cantidad_necesaria) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          error: `Stock insuficiente para material con ID ${material.material_id}`,
        });
      }

      await client.query(
        `UPDATE materiales SET stock = stock - $1 WHERE id = $2`,
        [material.cantidad_necesaria, material.material_id]
      );
    }

    await client.query(
      `UPDATE ordenes_produccion
       SET estado = 'iniciado', fecha_inicio = NOW()
       WHERE id = $1`,
      [orden_id]
    );

    await client.query("COMMIT");
    res.json({ message: "Producción iniciada" });
  } catch (err) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: "Error al iniciar producción" });
  } finally {
    client.release();
  }
};



// Registrar producción parcial o total
const registrarProduccion = async (req, res) => {
  const { orden_id } = req.params;
  const { cantidad_producida } = req.body;

  try {
    const estadoResult = await pool.query(
      `SELECT estado, cantidad_producir
       FROM ordenes_produccion
       WHERE id = $1`,
      [orden_id]
    );

    if (estadoResult.rows.length === 0) {
      return res.status(404).json({ error: "Orden no encontrada" });
    }

    const { estado, cantidad_producir } = estadoResult.rows[0];
    if (estado !== "iniciado") {
      return res.status(400).json({ error: "La orden no está en estado 'iniciado'" });
    }

    const totalResult = await pool.query(
      `SELECT COALESCE(SUM(cantidad_producida), 0) AS total_producido
       FROM producciones_realizadas
       WHERE orden_id = $1`,
      [orden_id]
    );

    const totalProduccion = parseFloat(totalResult.rows[0].total_producido || 0);
    const nuevoTotal = totalProduccion + parseFloat(cantidad_producida);

    if (nuevoTotal > cantidad_producir) {
      return res.status(400).json({ error: "Supera la cantidad a producir" });
    }

    const insertResult = await pool.query(
      `INSERT INTO producciones_realizadas (orden_id, cantidad_producida, fecha_registro)
       VALUES ($1, $2, NOW()) RETURNING *`,
      [orden_id, cantidad_producida]
    );

    // Auto-finalizar si ya se alcanzó la meta
    if (nuevoTotal === cantidad_producir) {
      await pool.query(
        `UPDATE ordenes_produccion
         SET estado = 'finalizado', fecha_fin = NOW()
         WHERE id = $1`,
        [orden_id]
      );
    }

    res.status(201).json({
      message: "Producción registrada",
      produccion: insertResult.rows[0],
      finalizado: nuevoTotal === cantidad_producir,
    });
  } catch (err) {
    res.status(500).json({ error: "Error al registrar producción" });
  }
};


// Finalizar producción manualmente (si fuera necesario)
const finalizarProduccion = async (req, res) => {
  const { orden_id } = req.params;

  try {
    const result = await pool.query(
      `UPDATE ordenes_produccion
       SET estado = 'finalizado', fecha_fin = NOW()
       WHERE id = $1 AND estado != 'finalizado'`,
      [orden_id]
    );

    if (result.rowCount === 0) {
      return res.status(400).json({ error: "Orden no encontrada o ya finalizada" });
    }

    res.json({ message: "Producción finalizada manualmente" });
  } catch (err) {
    res.status(500).json({ error: "Error al finalizar producción" });
  }
};

const editarProduccion = async (req, res) => {
  const { id } = req.params; // ID del registro en producciones_realizadas
  const { cantidad_producida } = req.body;

  try {
    const produccionResult = await pool.query(
      `SELECT * FROM producciones_realizadas WHERE id = $1`,
      [id]
    );

    if (produccionResult.rows.length === 0) {
      return res.status(404).json({ error: "Producción no encontrada" });
    }

    const produccion = produccionResult.rows[0];

    // Actualizar cantidad_producida
    await pool.query(
      `UPDATE producciones_realizadas
       SET cantidad_producida = $1
       WHERE id = $2`,
      [cantidad_producida, id]
    );

    res.json({ message: "Producción actualizada correctamente" });
  } catch (err) {
    res.status(500).json({ error: "Error al editar producción" });
  }
};



 // ELIMINAR PRODUCCIÓN
const eliminarProduccion = async (req, res) => {
  const { id } = req.params;

  try {
    // Obtener orden_id de la producción
    const prodResult = await pool.query(
      `SELECT orden_id FROM producciones_realizadas WHERE id = $1`,
      [id]
    );

    if (prodResult.rows.length === 0) {
      return res.status(404).json({ error: "Producción no encontrada" });
    }

    const orden_id = prodResult.rows[0].orden_id;

    // Contar cuántas producciones hay para esa orden
    const countResult = await pool.query(
      `SELECT COUNT(*) FROM producciones_realizadas WHERE orden_id = $1`,
      [orden_id]
    );

    const total = parseInt(countResult.rows[0].count);
    if (total > 1) {
      return res.status(400).json({
        error: "No se puede eliminar la orden porque tiene producciones registradas",
      });
    }

    // Si es la única producción registrada, se permite eliminar
    const result = await pool.query(
      `DELETE FROM producciones_realizadas WHERE id = $1`,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: "Producción no encontrada" });
    }

    res.json({ message: "Producción eliminada correctamente" });
  } catch (err) {
    res.status(500).json({ error: "Error al eliminar producción" });
  }
};



module.exports = {
  getAllProducciones,
  iniciarProduccion,
  registrarProduccion,
  finalizarProduccion,
  editarProduccion,
  eliminarProduccion
};
