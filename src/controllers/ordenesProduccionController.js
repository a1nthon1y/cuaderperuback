const pool = require("../config/db");

// Obtener todas las órdenes con datos del cliente
const getAllOrdenesProduccion = async (req, res) => {
  try {
    const ordenesResult = await pool.query(`
      SELECT op.*, c.nombre AS cliente_nombre
      FROM ordenes_produccion op
      LEFT JOIN clientes c ON op.cliente_id = c.id
      ORDER BY op.fecha_inicio DESC
    `);

    const ordenes = ordenesResult.rows;

    const resultados = [];

    for (const orden of ordenes) {
      // Obtener materiales de la orden
      const materialesResult = await pool.query(
        `SELECT material_id AS id, cantidad_necesaria
         FROM ordenes_materias_primas
         WHERE orden_id = $1`,
        [orden.id]
      );

      // Armar estructura
      resultados.push({
        ordenData: {
          id: orden.id,
          codigo: orden.codigo,
          tipo_cuaderno: orden.tipo_cuaderno,
          cantidad_producir: orden.cantidad_producir,
          estado: orden.estado,
          fecha_programada: orden.fecha_programada,
          fecha_inicio: orden.fecha_inicio,
          fecha_fin: orden.fecha_fin,
          cliente_id: orden.cliente_id,
          cliente_nombre: orden.cliente_nombre || null
        },
        materialesSeleccionados: materialesResult.rows
      });
    }

    res.json(resultados);
  } catch (error) {
    console.error("Error al obtener órdenes de producción:", error);
    res.status(500).json({ error: "Error al obtener órdenes de producción" });
  }
};


const getOrdenProduccionPorId = async (req, res) => {
  const { id } = req.params;

  try {
    // Obtener datos de la orden
    const ordenResult = await pool.query(
      `SELECT op.*, c.nombre AS cliente_nombre
       FROM ordenes_produccion op
       LEFT JOIN clientes c ON op.cliente_id = c.id
       WHERE op.id = $1`,
      [id]
    );

    if (ordenResult.rows.length === 0) {
      return res.status(404).json({ error: "Orden de producción no encontrada" });
    }

    const orden = ordenResult.rows[0];

    // Obtener materiales asociados a la orden
    const materialesResult = await pool.query(
      `SELECT material_id AS id, cantidad_necesaria
       FROM ordenes_materias_primas
       WHERE orden_id = $1`,
      [id]
    );

    const resultado = {
      ordenData: {
        id: orden.id,
        codigo: orden.codigo,
        tipo_cuaderno: orden.tipo_cuaderno,
        cantidad_producir: orden.cantidad_producir,
        estado: orden.estado,
        fecha_programada: orden.fecha_programada,
        fecha_inicio: orden.fecha_inicio,
        fecha_fin: orden.fecha_fin,
        cliente_id: orden.cliente_id,
        cliente_nombre: orden.cliente_nombre || null
      },
      materialesSeleccionados: materialesResult.rows
    };

    res.json(resultado);
  } catch (error) {
    console.error("Error al obtener la orden de producción:", error);
    res.status(500).json({ error: "Error al obtener la orden de producción" });
  }
};


// Crear una nueva orden de producción con materiales asociados
const createOrdenProduccion = async (req, res) => {
   const { ordenData, materialesSeleccionados } = req.body;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Insertar orden de producción
    const insertOrden = await client.query(
      `INSERT INTO ordenes_produccion 
       (codigo, tipo_cuaderno, cantidad_producir, estado, fecha_programada, fecha_inicio, fecha_fin, cliente_id) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        ordenData.codigo,
        ordenData.tipo_cuaderno,
        ordenData.cantidad_producir,
        ordenData.estado,
        ordenData.fecha_programada,
        ordenData.fecha_inicio,
        ordenData.fecha_fin,
        ordenData.cliente_id,
      ]
    );

    const ordenCreada = insertOrden.rows[0];

    // Insertar materiales asociados (ordenes_materias_primas)
    for (const material of materialesSeleccionados) {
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

// Editar una orden existente y sus materiales
const updateOrdenProduccion = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { ordenData, materialesSeleccionados } = req.body;

    await client.query("BEGIN");

    // Verificar si existe
    const exists = await client.query("SELECT id FROM ordenes_produccion WHERE id = $1", [id]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ message: "Orden no encontrada." });
    }

    const updateQuery = `
      UPDATE ordenes_produccion
      SET codigo = $1,
          tipo_cuaderno = $2,
          cantidad_producir = $3,
          estado = $4,
          fecha_programada = $5,
          fecha_inicio = $6,
          fecha_fin = $7,
          cliente_id = $8
      WHERE id = $9
    `;

    const values = [
      ordenData.codigo,
      ordenData.tipo_cuaderno,
      ordenData.cantidad_producir,
      ordenData.estado,
      ordenData.fecha_programada,
      ordenData.fecha_inicio,
      ordenData.fecha_fin,
      ordenData.cliente_id,
      id
    ];

    await client.query(updateQuery, values);

    // Eliminar materiales previos
    await client.query("DELETE FROM ordenes_materias_primas WHERE orden_id = $1", [id]);

    // Insertar nuevos materiales
    for (const material of materialesSeleccionados) {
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

// Eliminar una orden y sus materiales asociados
const deleteOrdenProduccion = async (req, res) => {
  const { id } = req.params;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query("DELETE FROM ordenes_materias_primas WHERE orden_id = $1", [id]);
    await client.query("DELETE FROM ordenes_produccion WHERE id = $1", [id]);

    await client.query("COMMIT");
    res.json({ message: "Orden eliminada correctamente." });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al eliminar orden:", error);
    res.status(500).json({ message: "Error al eliminar la orden de producción." });
  } finally {
    client.release();
  }
};

// Obtener materiales asociados a una orden específica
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
  createOrdenProduccion,
  updateOrdenProduccion,
  deleteOrdenProduccion,
  getMaterialesPorOrden,
  getOrdenProduccionPorId 
};
