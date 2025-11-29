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

// Crear un nuevo material con movimiento inicial
const createMaterial = async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      nombre,
      tipo,
      descripcion,
      stock_actual,
      stock_minimo,
      stock_maximo,
      unidad_medida,
      estado
    } = req.body;

    await client.query("BEGIN");

    // 1️⃣ Insertar el material
    const resultMaterial = await client.query(
      `INSERT INTO materiales 
        (nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado, creado_en)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
       RETURNING *`,
      [nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado]
    );

    const nuevoMaterial = resultMaterial.rows[0];

    // 2️⃣ Registrar movimiento inicial (si el stock inicial > 0)
    if (stock_actual && stock_actual > 0) {
      await client.query(
        `INSERT INTO movimientos_materias_primas 
          (material_id, tipo_movimiento, cantidad, descripcion, fecha_movimiento)
         VALUES ($1, $2, $3, $4, NOW())`,
        [
          nuevoMaterial.id,
          'entrada',
          stock_actual,
          'Registro inicial de stock del material'
        ]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Material creado exitosamente con movimiento inicial",
      material: nuevoMaterial
    });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("❌ Error al crear material:", error);
    res.status(500).json({ error: "Error al crear material" });
  } finally {
    client.release();
  }
};

module.exports = { createMaterial };


// Actualizar un material existente
// Actualizar un material existente con registro de movimiento si cambia stock
const updateMaterial = async (req, res) => {
  const client = await pool.connect();

  try {
    const { id } = req.params;
    const {
      nombre,
      tipo,
      descripcion,
      stock_actual,
      stock_minimo,
      stock_maximo,
      unidad_medida,
      estado
    } = req.body;

    await client.query("BEGIN");

    // 1️⃣ Obtener stock anterior
    const materialResult = await client.query("SELECT stock_actual FROM materiales WHERE id = $1", [id]);
    if (materialResult.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ error: "Material no encontrado" });
    }

    const stockAnterior = materialResult.rows[0].stock_actual;
    const diferencia = stock_actual - stockAnterior;

    // 2️⃣ Actualizar material
    const result = await client.query(
      `UPDATE materiales
       SET nombre = $1, tipo = $2, descripcion = $3, stock_actual = $4,
           stock_minimo = $5, stock_maximo = $6, unidad_medida = $7, estado = $8
       WHERE id = $9
       RETURNING *`,
      [nombre, tipo, descripcion, stock_actual, stock_minimo, stock_maximo, unidad_medida, estado, id]
    );

    const materialActualizado = result.rows[0];

    // 3️⃣ Si el stock cambió, registrar un movimiento
    if (diferencia !== 0) {
      await client.query(
        `INSERT INTO movimientos_materias_primas
          (material_id, tipo_movimiento, cantidad, descripcion, fecha_movimiento)
         VALUES ($1, $2, $3, $4, NOW())`,
        [
          id,
          diferencia > 0 ? 'entrada' : 'salida',
          Math.abs(diferencia),
          'Ajuste de stock por actualización de material'
        ]
      );
    }

    await client.query("COMMIT");

    res.json({
      message: "Material actualizado correctamente",
      material: materialActualizado
    });

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error al actualizar material:", error);
    res.status(500).json({ error: "Error al actualizar material" });
  } finally {
    client.release();
  }
};


//Eliminar un material
// Eliminar un material (solo si no tiene movimientos)
const deleteMaterial = async (req, res) => {
  try {
    const { id } = req.params;

    // Verificar si el material tiene movimientos
    const movimientos = await pool.query(
      "SELECT COUNT(*) FROM movimientos_materias_primas WHERE material_id = $1",
      [id]
    );

    if (parseInt(movimientos.rows[0].count) > 0) {
      return res.status(400).json({
        error: "No se puede eliminar el material porque tiene movimientos registrados. Desactívalo en su lugar."
      });
    }

    const result = await pool.query("DELETE FROM materiales WHERE id = $1 RETURNING *", [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Material no encontrado" });
    }

    res.json({ message: "Material eliminado correctamente", material: result.rows[0] });
  } catch (error) {
    console.error("Error al eliminar material:", error);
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
