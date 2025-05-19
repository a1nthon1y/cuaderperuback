const pool = require("../config/db");

const getAllOrdenesProduccion = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM ordenes_produccion ORDER BY fecha_creacion DESC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener órdenes de producción" });
  }
};

const createOrdenProduccion = async (req, res) => {
  try {
    const { producto, cantidad, estado } = req.body;
    const result = await pool.query(
      "INSERT INTO ordenes_produccion (producto, cantidad, estado, fecha_creacion) VALUES ($1, $2, $3, NOW()) RETURNING *",
      [producto, cantidad, estado]
    );
    res.status(201).json({ message: "Orden de producción registrada", orden: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al registrar orden de producción" });
  }
};

module.exports = {
  getAllOrdenesProduccion,
  createOrdenProduccion,
};
