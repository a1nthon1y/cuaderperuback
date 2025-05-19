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
  try {
    const { material_id, tipo_movimiento, cantidad, descripcion } = req.body;
    const result = await pool.query(
      "INSERT INTO movimientos_inventario (material_id, tipo_movimiento, cantidad, descripcion, fecha_movimiento) VALUES ($1, $2, $3, $4, NOW()) RETURNING *",
      [material_id, tipo_movimiento, cantidad, descripcion]
    );
    res.status(201).json({ message: "Movimiento creado exitosamente", movimiento: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al crear movimiento" });
  }
};

module.exports = {
  getAllMovimientos,
  createMovimiento,
};
