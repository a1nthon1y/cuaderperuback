const pool = require("../config/db");

const getAllProducciones = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM producciones ORDER BY fecha_produccion DESC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener producciones" });
  }
};

const createProduccion = async (req, res) => {
  try {
    const { orden_id, unidades_producidas, observaciones } = req.body;
    const result = await pool.query(
      "INSERT INTO producciones (orden_id, unidades_producidas, observaciones, fecha_produccion) VALUES ($1, $2, $3, NOW()) RETURNING *",
      [orden_id, unidades_producidas, observaciones]
    );
    res.status(201).json({ message: "Producción registrada", produccion: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al registrar producción" });
  }
};

module.exports = {
  getAllProducciones,
  createProduccion,
};
