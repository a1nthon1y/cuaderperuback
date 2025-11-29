const pool = require("../config/db");

// Obtener todas las producciones realizadas
const getAllProducciones = async (req, res) => {
  try {
    const query = `
      SELECT 
        pr.id,
        pr.cantidad_producida,
        pr.fecha_registro,
        pr.movimiento_id,
        op.id AS orden_id,
        op.codigo AS codigo_orden,
        op.estado AS estado_orden,
        op.fecha_inicio,
        op.fecha_fin,
        p.id AS producto_id,
        p.nombre AS producto_nombre,
        p.descripcion AS producto_descripcion,
        p.stock_actual AS stock_producto,
        p.unidad_medida,
        COALESCE(m.tipo, '-') AS tipo_movimiento,
        COALESCE(m.cantidad, 0) AS cantidad_movimiento,
        COALESCE(m.motivo, '-') AS motivo_movimiento
      FROM producciones_realizadas pr
      JOIN ordenes_produccion op ON pr.orden_id = op.id
      JOIN productos_realizados p ON op.producto_id = p.id
      LEFT JOIN movimientos_productos m ON pr.movimiento_id = m.id
      ORDER BY pr.fecha_registro DESC
    `;

    const result = await pool.query(query);
    res.json(result.rows);

  } catch (error) {
    console.error("Error al obtener producciones realizadas:", error);
    res.status(500).json({ error: "Error al obtener producciones realizadas" });
  }
};


// Iniciar una orden de producción (descuenta stock y registra movimiento)
const iniciarProduccion = async (req, res) => {
  const { orden_id } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // 1️⃣ Verificar existencia y estado de la orden
    const ordenResult = await client.query(
      `SELECT id, estado 
       FROM ordenes_produccion 
       WHERE id = $1`,
      [orden_id]
    );

    if (ordenResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Orden no encontrada" });
    }

    const estado = ordenResult.rows[0].estado;
    if (estado !== "pendiente") {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "La orden ya fue iniciada o finalizada",
      });
    }

    // 2️⃣ Obtener los materiales necesarios
    const materialesResult = await client.query(
      `SELECT material_id, cantidad_necesaria
       FROM ordenes_materias_primas
       WHERE orden_id = $1`,
      [orden_id]
    );

    if (materialesResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "No hay materiales asociados a esta orden de producción",
      });
    }

    // 3️⃣ Validar stock suficiente para cada material
    for (const material of materialesResult.rows) {
      const stockResult = await client.query(
        `SELECT nombre, stock_actual 
         FROM materiales 
         WHERE id = $1`,
        [material.material_id]
      );

      if (stockResult.rows.length === 0) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          error: `El material con ID ${material.material_id} no existe`,
        });
      }

      const { nombre, stock_actual } = stockResult.rows[0];

      if (stock_actual < material.cantidad_necesaria) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          error: `Stock insuficiente para el material "${nombre}" (ID ${material.material_id}). Disponible: ${stock_actual}, requerido: ${material.cantidad_necesaria}`,
        });
      }
    }

    // 4️⃣ Descontar stock y registrar movimientos de salida
    for (const material of materialesResult.rows) {
      const { material_id, cantidad_necesaria } = material;

      // Descontar stock
      await client.query(
        `UPDATE materiales 
         SET stock_actual = stock_actual - $1 
         WHERE id = $2`,
        [cantidad_necesaria, material_id]
      );

      // Registrar movimiento de salida
      await client.query(
        `INSERT INTO movimientos_materias_primas 
          (material_id, tipo_movimiento, cantidad, descripcion, fecha_movimiento)
         VALUES ($1, 'salida', $2, $3, NOW())`,
        [
          material_id,
          cantidad_necesaria,
          `Salida por inicio de producción (Orden #${orden_id})`,
        ]
      );
    }

    // 5️⃣ Actualizar estado de la orden
    await client.query(
      `UPDATE ordenes_produccion
       SET estado = 'iniciado', fecha_inicio = NOW()
       WHERE id = $1`,
      [orden_id]
    );

    await client.query("COMMIT");

    res.json({ message: "Producción iniciada y movimientos registrados correctamente" });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error al iniciar producción:", err);
    res.status(500).json({ error: "Error al iniciar producción" });
  } finally {
    client.release();
  }
};


// Registrar producción parcial o total
// Registrar producción parcial o total
const registrarProduccion = async (req, res) => {
  const { orden_id } = req.params;
  const { cantidad_producida } = req.body;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1️⃣ Verificar estado y obtener datos de la orden
    const estadoResult = await client.query(
      `SELECT estado, cantidad_producir, producto_id
       FROM ordenes_produccion
       WHERE id = $1`,
      [orden_id]
    );

    if (estadoResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Orden no encontrada" });
    }

    const { estado, cantidad_producir, producto_id } = estadoResult.rows[0];
    if (estado !== "iniciado") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "La orden no está en estado 'iniciado'" });
    }

    // 2️⃣ Calcular el total producido hasta ahora
    const totalResult = await client.query(
      `SELECT COALESCE(SUM(cantidad_producida), 0) AS total_producido
       FROM producciones_realizadas
       WHERE orden_id = $1`,
      [orden_id]
    );

    const totalProduccion = parseFloat(totalResult.rows[0].total_producido || 0);
    const nuevoTotal = totalProduccion + parseFloat(cantidad_producida);

    if (nuevoTotal > cantidad_producir) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "Supera la cantidad a producir" });
    }

    // 3️⃣ Registrar la producción parcial
    const insertResult = await client.query(
      `INSERT INTO producciones_realizadas (orden_id, cantidad_producida, fecha_registro)
       VALUES ($1, $2, NOW()) RETURNING *`,
      [orden_id, cantidad_producida]
    );

    // 4️⃣ Determinar tipo de producción (parcial o final)
    const esFinal = nuevoTotal === cantidad_producir;
    const motivo = esFinal ? "Producción finalizada" : "Producción parcial";
    const origen = "Producción";

    // 5️⃣ Registrar movimiento de entrada y obtener su ID
    const movimientoResult = await client.query(
      `INSERT INTO movimientos_productos (producto_id, orden_id, tipo, cantidad, motivo, origen, fecha)
   VALUES ($1, $2, 'entrada', $3, $4, $5, NOW())
   RETURNING id`,
      [producto_id, orden_id, cantidad_producida, motivo, origen]
    );

    const movimientoId = movimientoResult.rows[0].id;

    // 5.1️⃣ Vincular movimiento con la producción recién creada
    await client.query(
      `UPDATE producciones_realizadas
   SET movimiento_id = $1
   WHERE id = $2`,
      [movimientoId, insertResult.rows[0].id]
    );


    // 6️⃣ Actualizar stock del producto terminado
    await client.query(
      `UPDATE productos_realizados
       SET stock_actual = stock_actual + $1
       WHERE id = $2`,
      [cantidad_producida, producto_id]
    );

    // 7️⃣ Si ya se completó la producción → cerrar la orden
    let finalizado = false;
    if (esFinal) {
      finalizado = true;
      await client.query(
        `UPDATE ordenes_produccion
         SET estado = 'finalizado', fecha_fin = NOW()
         WHERE id = $1`,
        [orden_id]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Producción registrada correctamente",
      produccion: insertResult.rows[0],
      finalizado,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Error al registrar producción:", err);
    res.status(500).json({ error: "Error al registrar producción" });
  } finally {
    client.release();
  }
};


// Finalizar producción manualmente
const finalizarProduccion = async (req, res) => {
  const { orden_id } = req.params;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Obtener datos de la orden
    const ordenResult = await client.query(
      `SELECT estado, cantidad_producir, producto_id
       FROM ordenes_produccion
       WHERE id = $1`,
      [orden_id]
    );

    if (ordenResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Orden no encontrada" });
    }

    const { estado, cantidad_producir, producto_id } = ordenResult.rows[0];

    if (estado === "finalizado") {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "La orden ya está finalizada" });
    }

    // 2. Calcular cuánto falta por producir
    const totalResult = await client.query(
      `SELECT COALESCE(SUM(cantidad_producida), 0) AS total_producido
       FROM producciones_realizadas
       WHERE orden_id = $1`,
      [orden_id]
    );

    const totalProducido = parseFloat(totalResult.rows[0].total_producido);
    const pendiente = cantidad_producir - totalProducido;

    if (pendiente <= 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "No hay producción pendiente para cerrar la orden" });
    }

    // 3. Marcar orden como finalizada
    await client.query(
      `UPDATE ordenes_produccion
       SET estado = 'finalizado', fecha_fin = NOW()
       WHERE id = $1`,
      [orden_id]
    );

    // 4. Crear registro en producciones_realizadas por lo pendiente
    const prodInsert = await client.query(
      `INSERT INTO producciones_realizadas (orden_id, cantidad_producida, fecha_registro)
       VALUES ($1, $2, NOW()) RETURNING id`,
      [orden_id, pendiente]
    );

    const produccionId = prodInsert.rows[0].id;

    // 5. Crear movimiento de entrada (ligado a esa producción)
    const movInsert = await client.query(
      `INSERT INTO movimientos_productos (producto_id, orden_id, tipo, cantidad, fecha)
       VALUES ($1, $2, 'entrada', $3, NOW()) RETURNING id`,
      [producto_id, orden_id, pendiente]
    );

    const movimientoId = movInsert.rows[0].id;

    // 6. Asociar movimiento con la producción realizada
    await client.query(
      `UPDATE producciones_realizadas
       SET movimiento_id = $1
       WHERE id = $2`,
      [movimientoId, produccionId]
    );

    // 7. Actualizar stock con lo pendiente
    await client.query(
      `UPDATE productos_realizados
       SET stock_actual = stock_actual + $1
       WHERE id = $2`,
      [pendiente, producto_id]
    );

    await client.query("COMMIT");

    res.json({
      message: "Producción finalizada manualmente y stock actualizado",
      orden_id,
      producido: totalProducido,
      pendiente_cerrado: pendiente,
      total_final: cantidad_producir
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error al finalizar producción:", err);
    res.status(500).json({ error: "Error al finalizar producción" });
  } finally {
    client.release();
  }
};



// Editar producción con ajuste de stock y movimiento
const editarProduccion = async (req, res) => {
  const { id } = req.params; // ID del registro en producciones_realizadas
  const { cantidad_producida } = req.body;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Obtener la producción y la orden asociada
    const produccionResult = await client.query(
      `SELECT pr.*, op.producto_id, op.estado
       FROM producciones_realizadas pr
       JOIN ordenes_produccion op ON pr.orden_id = op.id
       WHERE pr.id = $1`,
      [id]
    );

    if (produccionResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Producción no encontrada" });
    }

    const produccion = produccionResult.rows[0];

    // 2. Validar que la orden esté en producción
    if (produccion.estado !== "iniciado") {
      await client.query("ROLLBACK");
      return res.status(400).json({
        error: "No se puede editar porque la orden ya está finalizada o pendiente",
      });
    }

    const productoId = produccion.producto_id;
    const cantidadAnterior = produccion.cantidad_producida;
    const diferencia = cantidad_producida - cantidadAnterior;

    // 3. Actualizar producción
    await client.query(
      `UPDATE producciones_realizadas
       SET cantidad_producida = $1
       WHERE id = $2`,
      [cantidad_producida, id]
    );

    // 4. Actualizar stock del producto terminado
    await client.query(
      `UPDATE productos_realizados
       SET stock_actual = stock_actual + $1
       WHERE id = $2`,
      [diferencia, productoId]
    );

    // 5. Insertar movimiento de ajuste
    await client.query(
      `INSERT INTO movimientos_productos (producto_id, orden_id, tipo, cantidad, motivo, fecha)
       VALUES ($1, $2, $3, $4, $5, NOW())`,
      [
        productoId,
        produccion.orden_id,
        diferencia > 0 ? "entrada" : "salida",
        Math.abs(diferencia),
        `Ajuste por edición de producción (antes: ${cantidadAnterior}, ahora: ${cantidad_producida})`,
      ]
    );

    await client.query("COMMIT");

    res.json({
      message: "Producción editada correctamente",
      produccion_id: id,
      producto_id: productoId,
      ajuste: diferencia,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error editarProduccion:", err);
    res.status(500).json({ error: "Error al editar producción" });
  } finally {
    client.release();
  }
};

// ELIMINAR PRODUCCIÓN
const eliminarProduccion = async (req, res) => {
  const { id } = req.params; // id de producciones_realizadas

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Obtener la producción a eliminar
    const prodResult = await client.query(
      `SELECT orden_id, cantidad_producida, movimiento_id 
       FROM producciones_realizadas 
       WHERE id = $1`,
      [id]
    );

    if (prodResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Producción no encontrada" });
    }

    const { orden_id, cantidad_producida, movimiento_id } = prodResult.rows[0];

    // 2. Eliminar la producción
    await client.query(
      `DELETE FROM producciones_realizadas WHERE id = $1`,
      [id]
    );

    // 3. Recalcular lo producido en la orden
    const totalResult = await client.query(
      `SELECT COALESCE(SUM(cantidad_producida), 0) AS total 
       FROM producciones_realizadas 
       WHERE orden_id = $1`,
      [orden_id]
    );
    const total_producido = parseInt(totalResult.rows[0].total);

    // 4. Obtener datos de la orden
    const ordenResult = await client.query(
      `SELECT cantidad_producir, estado, producto_id 
       FROM ordenes_produccion 
       WHERE id = $1`,
      [orden_id]
    );

    const { cantidad_producir, estado, producto_id } = ordenResult.rows[0];

    // 5. Determinar nuevo estado
    let nuevoEstado = estado;
    let fechaFin = null;

    if (total_producido === 0) {
      nuevoEstado = "pendiente";
    } else if (total_producido < cantidad_producir) {
      nuevoEstado = "iniciado";
    } else if (total_producido >= cantidad_producir) {
      nuevoEstado = "finalizado";
      fechaFin = new Date();
    }

    // 6. Actualizar la orden
    await client.query(
      `UPDATE ordenes_produccion 
       SET estado = $1, fecha_fin = CASE WHEN $1 = 'finalizado' THEN $2 ELSE NULL END 
       WHERE id = $3`,
      [nuevoEstado, fechaFin, orden_id]
    );

    // 7. Revertir el movimiento y stock asociado SOLO a esa producción
    if (movimiento_id) {
      // 7.1 Eliminar movimiento exacto
      await client.query(
        `DELETE FROM movimientos_productos WHERE id = $1`,
        [movimiento_id]
      );
    } else {
      // 🔄 fallback si no estaba ligado a movimiento_id
      await client.query(
        `DELETE FROM movimientos_productos 
         WHERE orden_id = $1 AND producto_id = $2 AND tipo = 'entrada' AND cantidad = $3
         LIMIT 1`,
        [orden_id, producto_id, cantidad_producida]
      );
    }

    // 7.2 Revertir stock SOLO de lo eliminado
    await client.query(
      `UPDATE productos_realizados 
       SET stock_actual = stock_actual - $1 
       WHERE id = $2`,
      [cantidad_producida, producto_id]
    );

    await client.query("COMMIT");

    res.json({
      message: "Producción eliminada correctamente",
      orden_id,
      total_producido,
      nuevo_estado: nuevoEstado,
    });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Error al eliminar producción:", err);
    res.status(500).json({ error: "Error al eliminar producción" });
  } finally {
    client.release();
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
