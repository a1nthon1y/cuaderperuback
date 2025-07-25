const pool = require("../config/db");

// Obtener todos los materiales
const getAllMateriales = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM materiales ORDER BY id ASC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener materiales" });
  }
};

// Crear un nuevo material
const createMaterial = async (req, res) => {
  try {
    const { nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado } = req.body;
    const result = await pool.query(
      "INSERT INTO materiales (nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado, creado_en) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW()) RETURNING *",
      [nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado]
    );
    res.status(201).json({ message: "Material creado exitosamente", material: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al crear material" });
  }
};

// Actualizar un material existente
const updateMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado } = req.body;
    const result = await pool.query(
      "UPDATE materiales SET nombre = $1, tipo = $2, descripcion = $3, stock_actual = $4, stock_minimo = $5, stock_maximo = $6, unidad_medida = $7, estado = $8 WHERE id = $9 RETURNING *",
      [nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Material no encontrado" });
    }
    res.json({ message: "Material actualizado correctamente", material: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al actualizar material" });
  }
};

//Eliminar un material
const deleteMaterial = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query("DELETE FROM materiales WHERE id = $1 RETURNING *", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Material no encontrado" });
    }
    res.json({ message: "Material eliminado correctamente", material: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: "Error al eliminar material" });
  }
};


// Activar o desactivar material
const toggleMaterialStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { estado } = req.body; // true o false

    const result = await pool.query(
      "UPDATE materiales SET estado = $1 WHERE id = $2 RETURNING id, nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado, creado_en",
      [estado, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Material no encontrado" });
    }

    res.json({ message: `Material ${estado ? "activado" : "desactivado"} correctamente`, material: result.rows[0] });
  } catch (error) {
    console.error("Error al actualizar estado del material:", error);
    res.status(500).json({ error: "Error al actualizar estado del material" });
  }
};


// Filtrar materiles activos
const getAllMaterialesActivos = async (req, res) => {
  try {
    const result = await pool.query("SELECT * FROM materiales WHERE estado = true ORDER BY id ASC");
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: "Error al obtener materiales" });
  }
};


module.exports = {
  getAllMateriales,
  createMaterial,
  updateMaterial,
  toggleMaterialStatus,
  getAllMaterialesActivos,
  deleteMaterial
};
