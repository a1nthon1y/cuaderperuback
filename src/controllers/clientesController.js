const pool = require("../config/db");

// Obtener todos los clientes
const getClientes = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM clientes ORDER BY id ASC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener clientes" });
  }
};

// Crear cliente
const createCliente = async (req, res) => {
  try {
    const { nombre, contacto, telefono, email, direccion } = req.body;
    const result = await pool.query(
      `INSERT INTO clientes (nombre, contacto, telefono, email, direccion, estado, creado_en)
       VALUES ($1, $2, $3, $4, $5, TRUE, NOW()) RETURNING *`,
      [nombre, contacto, telefono, email, direccion]
    );
    res.status(201).json({ message: "Cliente registrado", cliente: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al crear cliente" });
  }
};

// Editar cliente
const updateCliente = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, contacto, telefono, email, direccion } = req.body;

    const result = await pool.query(
      `UPDATE clientes 
       SET nombre = $1, contacto = $2, telefono = $3, email = $4, direccion = $5
       WHERE id = $6 RETURNING *`,
      [nombre, contacto, telefono, email, direccion, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    res.json({ message: "Cliente actualizado", cliente: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al actualizar cliente" });
  }
};

// Activar o desactivar cliente
const toggleClienteStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado } = req.body;

    const result = await pool.query(
      `UPDATE clientes SET estado = $1 WHERE id = $2 RETURNING *`,
      [estado, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    res.json({ message: `Cliente ${estado ? "activado" : "desactivado"} correctamente`, cliente: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al cambiar estado del cliente" });
  }
};


// Eliminar cliente si no tiene órdenes relacionadas
const deleteCliente = async (req, res) => {
  const { id } = req.params;

  try {
    // 1. Verificar si existe el cliente
    const cliente = await pool.query("SELECT * FROM clientes WHERE id = $1", [id]);

    if (cliente.rows.length === 0) {
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    const estadoCliente = cliente.rows[0].estado;

    if (estadoCliente) {
      return res.status(400).json({ error: "El cliente debe estar desactivado para poder eliminarlo." });
    }

    // 2. Verificar si tiene órdenes de producción asociadas
    const ordenes = await pool.query(
      "SELECT id FROM ordenes_produccion WHERE cliente_id = $1",
      [id]
    );

    if (ordenes.rows.length > 0) {
      return res.status(400).json({
        error: "No se puede eliminar el cliente porque tiene órdenes de producción asociadas"
      });
    }

    // 3. Eliminar cliente
    await pool.query("DELETE FROM clientes WHERE id = $1", [id]);

    res.json({ message: "Cliente eliminado correctamente" });

  } catch (error) {
    console.error("Error al eliminar cliente:", error);
    res.status(500).json({ error: "Error interno del servidor" });
  }
};

module.exports = {
  getClientes,
  createCliente,
  updateCliente,
  toggleClienteStatus,
  deleteCliente
};

