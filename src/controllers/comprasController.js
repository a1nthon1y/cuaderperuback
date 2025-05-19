const pool = require("../config/db");

const getAllCompras = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM compras ORDER BY fecha_compra DESC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener compras" });
  }
};

const createCompra = async (req, res) => {
  try {
    const { proveedor_id, material_id, cantidad, precio_unitario } = req.body;
    const total = cantidad * precio_unitario;
    const result = await pool.query(
      "INSERT INTO compras (proveedor_id, material_id, cantidad, precio_unitario, total, fecha_compra) VALUES ($1, $2, $3, $4, $5, NOW()) RETURNING *",
      [proveedor_id, material_id, cantidad, precio_unitario, total]
    );
    res.status(201).json({ message: "Compra registrada", compra: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al registrar compra" });
  }
};

module.exports = {
  getAllCompras,
  createCompra,
};

