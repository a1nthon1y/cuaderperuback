const pool = require("../config/db");

// Obtener todos los movimientos
const getAllMovimientos = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM movimientos_inventario ORDER BY id ASC");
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
      `INSERT INTO movimientos_inventario 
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

// Eliminar un movimiento y revertir stock
const deleteMovimiento = async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    // 1. Obtener los datos del movimiento antes de eliminarlo
    const movimientoResult = await client.query(
      "SELECT * FROM movimientos_inventario WHERE id = $1",
      [id]
    );

    if (movimientoResult.rows.length === 0) {
      return res.status(404).json({ error: "Movimiento no encontrado" });
    }

    const movimiento = movimientoResult.rows[0];
    const { material_id, tipo_movimiento, cantidad } = movimiento;

    await client.query("BEGIN");

    // 2. Eliminar el movimiento
    await client.query("DELETE FROM movimientos_inventario WHERE id = $1", [id]);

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
  deleteMovimiento
};
