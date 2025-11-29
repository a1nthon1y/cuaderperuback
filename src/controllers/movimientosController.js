const pool = require("../config/db");

// Obtener todos los movimientos
const getAllMovimientos = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM movimientos_materias_primas ORDER BY id ASC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener movimientos" });
  }
};

// Crear un nuevo movimiento
const createMovimiento = async (req, res) => {
  const client = await pool.connect();
  try {
    const { material_id, tipo_movimiento, cantidad, descripcion } = req.body;

    await client.query("BEGIN");

    // 1. Insertar el movimiento
    const result = await client.query(
      `INSERT INTO movimientos_materias_primas 
        (material_id, tipo_movimiento, cantidad, descripcion, fecha_movimiento)
       VALUES ($1, $2, $3, $4, NOW()) RETURNING *`,
      [material_id, tipo_movimiento, cantidad, descripcion]
    );

    // 2. Actualizar stock
    await client.query(
      `UPDATE materiales 
       SET stock_actual = stock_actual ${tipo_movimiento === 'entrada' ? '+' : '-'} $1 
       WHERE id = $2`,
      [cantidad, material_id]
    );

    await client.query("COMMIT");

    res.status(201).json({ message: "Movimiento creado y stock actualizado", movimiento: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(500).json({ error: "Error al crear movimiento" });
  } finally {
    client.release();
  }
};
// Editar un movimiento existente y ajustar el stock
const updateMovimiento = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { material_id, tipo_movimiento, cantidad, descripcion } = req.body;

    await client.query("BEGIN");

    // 1. Obtener el movimiento actual
    const movimientoActualResult = await client.query(
      "SELECT * FROM movimientos_materias_primas WHERE id = $1",
      [id]
    );

    if (movimientoActualResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Movimiento no encontrado" });
    }

    const movimientoActual = movimientoActualResult.rows[0];

    // 2. Revertir el stock según el movimiento actual
    const ajusteRevertir = movimientoActual.tipo_movimiento === 'entrada'
      ? -movimientoActual.cantidad
      : movimientoActual.cantidad;

    await client.query(
      `UPDATE materiales
       SET stock_actual = stock_actual + $1
       WHERE id = $2`,
      [ajusteRevertir, movimientoActual.material_id]
    );

    // 3. Aplicar el nuevo ajuste de stock según los nuevos datos
    const nuevoAjuste = tipo_movimiento === 'entrada'
      ? cantidad
      : -cantidad;

    await client.query(
      `UPDATE materiales
       SET stock_actual = stock_actual + $1
       WHERE id = $2`,
      [nuevoAjuste, material_id]
    );

    // 4. Actualizar el movimiento
    const result = await client.query(
      `UPDATE movimientos_materias_primas
       SET material_id = $1,
           tipo_movimiento = $2,
           cantidad = $3,
           descripcion = $4
       WHERE id = $5
       RETURNING *`,
      [material_id, tipo_movimiento, cantidad, descripcion, id]
    );

    await client.query("COMMIT");

    res.json({ message: "Movimiento actualizado correctamente", movimiento: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al editar movimiento:", error);
    res.status(500).json({ error: "Error al editar movimiento" });
  } finally {
    client.release();
  }
};


// Eliminar un movimiento y revertir stock
const deleteMovimiento = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    // 1. Obtener los datos del movimiento antes de eliminarlo
    const movimientoResult = await client.query(
      "SELECT * FROM movimientos_materias_primas WHERE id = $1",
      [id]
    );

    if (movimientoResult.rows.length === 0) {
      return res.status(404).json({ error: "Movimiento no encontrado" });
    }

    const movimiento = movimientoResult.rows[0];
    const { material_id, tipo_movimiento, cantidad } = movimiento;

    await client.query("BEGIN");

    // 2. Eliminar el movimiento
    await client.query("DELETE FROM movimientos_materias_primas WHERE id = $1", [id]);

    // 3. Revertir el stock del material
    const ajuste = tipo_movimiento === 'entrada' ? -cantidad : +cantidad;
    await client.query(
      `UPDATE materiales 
       SET stock_actual = stock_actual + $1 
       WHERE id = $2`,
      [ajuste, material_id]
    );

    await client.query("COMMIT");

    res.json({ message: "Movimiento eliminado y stock revertido correctamente" });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al eliminar movimiento:", error);
    res.status(500).json({ error: "Error al eliminar movimiento" });
  } finally {
    client.release();
  }
};


module.exports = {
  getAllMovimientos,
  createMovimiento,
  deleteMovimiento,
  updateMovimiento
};
