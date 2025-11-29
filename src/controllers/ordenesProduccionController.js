const pool = require("../config/db");

/**
 * UTIL: generar código secuencial con sequence de PostgreSQL
 * Debes tener en la DB:
 *   CREATE SEQUENCE orden_codigo_seq;
 */
async function generarCodigoOrden(client) {
  const result = await client.query("SELECT nextval('orden_codigo_seq') AS numero");
  const numero = result.rows[0].numero;
  return `ORD-${numero.toString().padStart(6, "0")}`;
}

// ===============================
// Obtener todas las órdenes
// ===============================
const getAllOrdenesProduccion = async (req, res) => {
  try {
    const ordenesResult = await pool.query(`
      SELECT op.*, c.nombre AS cliente_nombre, pr.nombre AS producto_nombre
      FROM ordenes_produccion op
      LEFT JOIN clientes c ON op.cliente_id = c.id
      LEFT JOIN productos_realizados pr ON op.producto_id = pr.id
      ORDER BY op.id DESC
    `);

    const ordenes = ordenesResult.rows;
    const resultados = [];

    for (const orden of ordenes) {
      const materialesResult = await pool.query(
        `SELECT material_id AS id, cantidad_necesaria
         FROM ordenes_materias_primas
         WHERE orden_id = $1`,
        [orden.id]
      );

      resultados.push({
        ordenData: {
          id: orden.id,
          codigo: orden.codigo,
          producto_id: orden.producto_id,
          producto_nombre: orden.producto_nombre || null,
          cantidad_producir: orden.cantidad_producir,
          estado: orden.estado,
          fecha_programada: orden.fecha_programada,
          fecha_inicio: orden.fecha_inicio,
          fecha_fin: orden.fecha_fin,
          cliente_id: orden.cliente_id,
          cliente_nombre: orden.cliente_nombre || null,
        },
        materialesSeleccionados: materialesResult.rows,
      });
    }

    res.json(resultados);
  } catch (error) {
    console.error("Error al obtener órdenes de producción:", error);
    res.status(500).json({ error: "Error al obtener órdenes de producción" });
  }
};

// ===============================
// Obtener detalle completo de una orden
// ===============================
const getDetalleOrdenProduccion = async (req, res) => {
  const { id } = req.params;

  try {
    // 1. Datos de la orden con cliente y producto
    const ordenResult = await pool.query(
      `SELECT op.*, 
              c.nombre AS cliente_nombre, 
              pr.nombre AS producto_nombre
       FROM ordenes_produccion op
       LEFT JOIN clientes c ON op.cliente_id = c.id
       LEFT JOIN productos_realizados pr ON op.producto_id = pr.id
       WHERE op.id = $1`,
      [id]
    );

    if (ordenResult.rowCount === 0) {
      return res.status(404).json({ error: "Orden no encontrada" });
    }
    const orden = ordenResult.rows[0];

    // 2. Materiales asociados
    const materialesResult = await pool.query(
      `SELECT omp.*, m.nombre, m.descripcion, m.stock
       FROM ordenes_materias_primas omp
       INNER JOIN materiales m ON omp.material_id = m.id
       WHERE omp.orden_id = $1`,
      [id]
    );

    // 3. Producciones realizadas asociadas
    const produccionesResult = await pool.query(
      `SELECT prr.*, u.nombre AS responsable_nombre
       FROM producciones_realizadas prr
       LEFT JOIN usuarios u ON prr.usuario_id = u.id
       WHERE prr.orden_id = $1
       ORDER BY prr.fecha DESC`,
      [id]
    );

    // 4. Movimientos asociados al producto realizado
    const movimientosResult = await pool.query(
      `SELECT mp.*, u.nombre AS usuario_nombre
       FROM movimientos_productos mp
       LEFT JOIN usuarios u ON mp.usuario_id = u.id
       WHERE mp.producto_id = $1
       ORDER BY mp.fecha DESC`,
      [orden.producto_id]
    );

    // Construcción del resultado
    const detalle = {
      ordenData: {
        id: orden.id,
        codigo: orden.codigo,
        producto_id: orden.producto_id,
        producto_nombre: orden.producto_nombre || null,
        cantidad_producir: orden.cantidad_producir,
        estado: orden.estado,
        fecha_programada: orden.fecha_programada,
        fecha_inicio: orden.fecha_inicio,
        fecha_fin: orden.fecha_fin,
        cliente_id: orden.cliente_id,
        cliente_nombre: orden.cliente_nombre || null,
      },
      materialesSeleccionados: materialesResult.rows,
      producciones: produccionesResult.rows,
      movimientos: movimientosResult.rows,
    };

    res.json(detalle);
  } catch (error) {
    console.error("Error al obtener detalle de la orden:", error);
    res.status(500).json({ error: "Error al obtener detalle de la orden" });
  }
};
// ===============================
// Crear orden de producción
// ===============================
const createOrdenProduccion = async (req, res) => {
  const { ordenData, materialesSeleccionados } = req.body;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const nuevoCodigo = await generarCodigoOrden(client);

    // Forzar estado y fechas
    const insertOrden = await client.query(
      `INSERT INTO ordenes_produccion 
       (codigo, producto_id, cantidad_producir, estado, fecha_programada, fecha_inicio, fecha_fin, cliente_id) 
       VALUES ($1, $2, $3, 'pendiente', $4, NULL, NULL, $5) 
       RETURNING *`,
      [
        nuevoCodigo,
        ordenData.producto_id,
        ordenData.cantidad_producir,
        ordenData.fecha_programada,
        ordenData.cliente_id,
      ]
    );

    const ordenCreada = insertOrden.rows[0];

    for (const material of materialesSeleccionados) {
      // Validar existencia del material
      const existeMaterial = await client.query(
        "SELECT id FROM materiales WHERE id = $1",
        [material.id]
      );
      if (existeMaterial.rowCount === 0) {
        throw new Error(`El material con ID ${material.id} no existe`);
      }

      await client.query(
        `INSERT INTO ordenes_materias_primas (orden_id, material_id, cantidad_necesaria) 
         VALUES ($1, $2, $3)`,
        [ordenCreada.id, material.id, material.cantidad_necesaria]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Orden de producción creada con sus materiales.",
      orden: ordenCreada,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al crear orden de producción:", error);
    res.status(500).json({ error: "No se pudo registrar la orden de producción." });
  } finally {
    client.release();
  }
};

// ===============================
// Actualizar orden
// ===============================
const updateOrdenProduccion = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { ordenData, materialesSeleccionados } = req.body;

    await client.query("BEGIN");

    const exists = await client.query("SELECT id FROM ordenes_produccion WHERE id = $1", [id]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ message: "Orden no encontrada." });
    }

    // Solo actualizar campos permitidos
    await client.query(
      `UPDATE ordenes_produccion
       SET producto_id = $1,
           cantidad_producir = $2,
           fecha_programada = $3,
           cliente_id = $4
       WHERE id = $5`,
      [ordenData.producto_id, ordenData.cantidad_producir, ordenData.fecha_programada, ordenData.cliente_id, id]
    );

    await client.query("DELETE FROM ordenes_materias_primas WHERE orden_id = $1", [id]);

    for (const material of materialesSeleccionados) {
      const existeMaterial = await client.query("SELECT id FROM materiales WHERE id = $1", [material.id]);
      if (existeMaterial.rowCount === 0) {
        throw new Error(`El material con ID ${material.id} no existe`);
      }

      await client.query(
        "INSERT INTO ordenes_materias_primas (orden_id, material_id, cantidad_necesaria) VALUES ($1, $2, $3)",
        [id, material.id, material.cantidad_necesaria]
      );
    }

    await client.query("COMMIT");
    res.json({ message: "Orden actualizada correctamente." });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al actualizar orden:", error);
    res.status(500).json({ message: "Error al actualizar la orden de producción." });
  } finally {
    client.release();
  }
};

// ===============================
// Eliminar orden
// ===============================
const deleteOrdenProduccion = async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Validar si tiene producciones asociadas
    const producciones = await client.query(
      "SELECT id FROM producciones_realizadas WHERE orden_id = $1",
      [id]
    );
    if (producciones.rowCount > 0) {
      throw new Error("No se puede eliminar: la orden tiene producciones asociadas.");
    }

    await client.query("DELETE FROM ordenes_materias_primas WHERE orden_id = $1", [id]);
    await client.query("DELETE FROM ordenes_produccion WHERE id = $1", [id]);

    await client.query("COMMIT");
    res.json({ message: "Orden eliminada correctamente." });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al eliminar orden:", error);
    res.status(400).json({ message: error.message || "Error al eliminar la orden de producción." });
  } finally {
    client.release();
  }
};

// ===============================
// Obtener materiales por orden
// ===============================
const getMaterialesPorOrden = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(`
      SELECT omp.*, m.nombre, m.descripcion, m.stock
      FROM ordenes_materias_primas omp
      INNER JOIN materiales m ON omp.material_id = m.id
      WHERE omp.orden_id = $1
    `, [id]);

    res.json(result.rows);
  } catch (error) {
    console.error("Error al obtener materiales por orden:", error);
    res.status(500).json({ message: "Error al obtener materiales de la orden." });
  }
};

module.exports = {
  getAllOrdenesProduccion,
  getDetalleOrdenProduccion,
  createOrdenProduccion,
  updateOrdenProduccion,
  deleteOrdenProduccion,
  getMaterialesPorOrden
};
