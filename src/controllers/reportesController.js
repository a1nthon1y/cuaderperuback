const pool = require("../config/db");

const getReporteCompras = async (req, res) => {
  const { desde, hasta } = req.query;
  try {
    const result = await pool.query(
      "SELECT * FROM compras WHERE fecha_compra BETWEEN $1 AND $2 ORDER BY fecha_compra ASC",
      [desde, hasta]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al generar reporte de compras" });
  }
};

module.exports = {
  getReporteCompras,
};
