const pool = require("../config/db");

// Obtener todos los registros de auditoría
const getAllAuditorias = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM auditoria ORDER BY fecha DESC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener registros de auditoría" });
  }
};

// Registrar una nueva auditoría
const createAuditoria = async (req, res) => {
  try {
    const { usuario_id, accion, modulo, descripcion } = req.body;
    const result = await pool.query(
      "INSERT INTO auditoria (usuario_id, accion, modulo, descripcion, fecha) VALUES ($1, $2, $3, $4, NOW()) RETURNING *",
      [usuario_id, accion, modulo, descripcion]
    );
    res.status(201).json({ message: "Auditoría registrada", auditoria: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al registrar auditoría" });
  }
};

module.exports = {
  getAllAuditorias,
  createAuditoria,
};
