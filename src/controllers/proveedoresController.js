const pool = require("../config/db");

// Obtener todos los proveedores
const getAllProveedores = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM proveedores ORDER BY id ASC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener proveedores" });
  }
};

// Crear un nuevo proveedor
const createProveedor = async (req, res) => {
  try {
    const { nombre, contacto, telefono, email, direccion } = req.body;
    const result = await pool.query(
      "INSERT INTO proveedores (nombre, contacto, telefono, email, direccion) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [nombre, contacto, telefono, email, direccion]
    );
    res.status(201).json({ message: "Proveedor creado exitosamente", proveedor: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al crear proveedor" });
  }
};

// Actualizar un proveedor existente
const updateProveedor = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, contacto, telefono, email, direccion } = req.body;
    const result = await pool.query(
      "UPDATE proveedores SET nombre = $1, contacto = $2, telefono = $3, email = $4, direccion = $5 WHERE id = $6 RETURNING *",
      [nombre, contacto, telefono, email, direccion, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Proveedor no encontrado" });
    }
    res.json({ message: "Proveedor actualizado correctamente", proveedor: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al actualizar proveedor" });
  }
};

// Eliminar un proveedor
const deleteProveedor = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query("DELETE FROM proveedores WHERE id = $1 RETURNING *", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Proveedor no encontrado" });
    }
    res.json({ message: "Proveedor eliminado correctamente", proveedor: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al eliminar proveedor" });
  }
};

module.exports = {
  getAllProveedores,
  createProveedor,
  updateProveedor,
  deleteProveedor,
};