const pool = require("../config/db");

const getResumenInventario = async (req, res) => {
  try {
    const result = await pool.query("SELECT nombre, stock_actual, stock_minimo, stock_maximo FROM materiales ORDER BY nombre ASC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener resumen de inventario" });
  }
};

module.exports = {
  getResumenInventario,
};
