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
  const { id } = req.params;

  try {
    // 1. Verificar si el proveedor existe
    const proveedor = await pool.query("SELECT * FROM proveedores WHERE id = $1", [id]);

    if (proveedor.rows.length === 0) {
      return res.status(404).json({ error: "Proveedor no encontrado" });
    }

    const estadoProveedor = proveedor.rows[0].estado;

    if (estadoProveedor) {
      return res.status(400).json({ error: "El proveedor debe estar desactivado para poder eliminarlo." });
    }

    // 2. Verificar si tiene compras asociadas
    const compras = await pool.query(
      "SELECT id FROM compras WHERE proveedor_id = $1",
      [id]
    );

    if (compras.rows.length > 0) {
      return res.status(400).json({
        error: "No se puede eliminar el proveedor porque tiene compras asociadas"
      });
    }

    // 3. Eliminar proveedor
    await pool.query("DELETE FROM proveedores WHERE id = $1", [id]);

    res.json({ message: "Proveedor eliminado correctamente" });

  } catch (error) {
    console.error("Error al eliminar proveedor:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

// Activar o desactivar proveedor
const toggleProveedorStatus = async (req, res) => {
  const { id } = req.params;
  const { estado } = req.body; // true o false

  try {
    // Verificar que el proveedor exista
    const result = await pool.query(
      "SELECT * FROM proveedores WHERE id = $1",
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Proveedor no encontrado" });
    }

    // Actualizar estado
    const update = await pool.query(
      `UPDATE proveedores 
       SET estado = $1 
       WHERE id = $2 
       RETURNING id, nombre, estado`,
      [estado, id]
    );

    const proveedorActualizado = update.rows[0];

    res.json({
      message: `Proveedor ${estado ? "activado" : "desactivado"} correctamente`,
      proveedor: proveedorActualizado
    });

  } catch (error) {
    console.error("Error al cambiar el estado del proveedor:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

module.exports = {
  getAllProveedores,
  createProveedor,
  updateProveedor,
  deleteProveedor,
  toggleProveedorStatus
};