const pool = require("../config/db");
const ExcelJS = require("exceljs");
const PDFDocument = require("pdfkit");
const { format } = require("date-fns");

// Helpers de exportación
const sendExcel = async (res, workbook, filename) => {
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader("Content-Disposition", `attachment; filename=${filename}`);
  await workbook.xlsx.write(res);
  res.end();
};

const sendPDF = (res, buildCallback, filename) => {
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename=${filename}`);
  const doc = new PDFDocument({ margin: 30, size: "A4" });
  doc.pipe(res);
  buildCallback(doc);
  doc.end();
};

// Helper para tabla PDF
const drawTable = (doc, headers, rows, rowFormatter, startY = 80, rowHeight = 20) => {
  let y = startY;
  let x = 30;

  headers.forEach(h => {
    doc.fontSize(9).text(h.label, x, y, { width: h.width, align: "left" });
    x += h.width;
  });
  y += rowHeight;

  rows.forEach(r => {
    x = 30;
    const cols = rowFormatter(r);
    cols.forEach((text, idx) => {
      doc.text(text, x, y, { width: headers[idx].width });
      x += headers[idx].width;
    });
    y += rowHeight;
    if (y > 700) {
      doc.addPage();
      y = 50;
    }
  });
};

// 1. Reporte de inventario de insumos
exports.reporteInventario = async (req, res) => {
  try {
    const { export: exportType } = req.query;
    const result = await pool.query(`
      SELECT id, nombre, tipo, unidad_medida, stock_actual, stock_minimo, stock_maximo, estado
      FROM materiales
      ORDER BY nombre ASC
    `);

    const rows = result.rows;

    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Inventario");
      ws.columns = [
        { header: "ID", key: "id", width: 6 },
        { header: "Nombre", key: "nombre", width: 25 },
        { header: "Tipo", key: "tipo", width: 15 },
        { header: "Unidad", key: "unidad_medida", width: 12 },
        { header: "Stock Actual", key: "stock_actual", width: 14 },
        { header: "Mínimo", key: "stock_minimo", width: 10 },
        { header: "Máximo", key: "stock_maximo", width: 10 },
        { header: "Estado", key: "estado", width: 10 },
      ];
      rows.forEach(r => ws.addRow(r));
      return await sendExcel(res, wb, `reporte_inventario_${Date.now()}.xlsx`);
    }

    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Inventario", { align: "center" });
        doc.moveDown();
        drawTable(
          doc,
          [
            { label: "ID", width: 40 },
            { label: "Nombre", width: 90 },
            { label: "Tipo", width: 60 },
            { label: "Unidad", width: 60 },
            { label: "Stock", width: 50 },
            { label: "Mínimo", width: 50 },
            { label: "Máximo", width: 50 },
            { label: "Estado", width: 50 },
          ],
          rows,
          r => [
            r.id.toString(),
            r.nombre,
            r.tipo,
            r.unidad_medida,
            r.stock_actual.toString(),
            r.stock_minimo.toString(),
            r.stock_maximo.toString(),
            r.estado ? "Activo" : "Inactivo"
          ]
        );
      }, `reporte_inventario_${Date.now()}.pdf`);
    }

    res.json(rows);
  } catch (err) {
    console.error("Error reporteInventario:", err);
    res.status(500).json({ error: "Error al generar reporte de inventario" });
  }
};

// 2. Reporte de compras por rango de fechas
exports.reporteCompras = async (req, res) => {
  try {
    const { desde, hasta, export: exportType } = req.query;
    const from = desde || "1970-01-01";
    const to = hasta || format(new Date(), "yyyy-MM-dd");

    const result = await pool.query(
      `
      SELECT 
        c.id AS compra_id,
        c.fecha_compra,
        c.estado,
        c.fecha_estimada_llegada,
        c.observaciones,
        p.nombre AS proveedor,
        SUM(dc.cantidad * dc.precio_unitario) AS total
      FROM compras c
      JOIN proveedores p ON c.proveedor_id = p.id
      JOIN detalle_compras dc ON c.id = dc.compra_id
      WHERE c.fecha_compra BETWEEN $1 AND $2
      GROUP BY c.id, p.nombre
      ORDER BY c.id ASC
    `,
      [from, to]
    );

    const rows = result.rows;

    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Compras");
      ws.columns = [
        { header: "ID Compra", key: "compra_id", width: 12 },
        { header: "Fecha Compra", key: "fecha_compra", width: 18 },
        { header: "Estado", key: "estado", width: 15 },
        { header: "Fecha Estimada", key: "fecha_estimada_llegada", width: 18 },
        { header: "Proveedor", key: "proveedor", width: 25 },
        { header: "Total (S/)", key: "total", width: 15 },
        { header: "Observaciones", key: "observaciones", width: 30 },
      ];
      rows.forEach(r => ws.addRow(r));
      return await sendExcel(res, wb, `reporte_compras_${Date.now()}.xlsx`);
    }

    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Compras", { align: "center" });
        doc.moveDown();

        drawTable(
          doc,
          [
            { label: "ID", width: 40 },
            { label: "Fecha", width: 70 },
            { label: "Estado", width: 60 },
            { label: "Estimada", width: 70 },
            { label: "Proveedor", width: 90 },
            { label: "Total (S/)", width: 60 },
            { label: "Observaciones", width: 100 },
          ],
          rows,
          r => [
            r.compra_id.toString(),
            format(new Date(r.fecha_compra), "yyyy-MM-dd"),
            r.estado,
            r.fecha_estimada_llegada ? format(new Date(r.fecha_estimada_llegada), "yyyy-MM-dd") : "",
            r.proveedor,
            r.total,
            r.observaciones || "",
          ]
        );
      }, `reporte_compras_${Date.now()}.pdf`);
    }

    res.json(rows);
  } catch (err) {
    console.error("Error reporteCompras:", err);
    res.status(500).json({ error: "Error al generar reporte de compras" });
  }
};

// 3. Reporte de movimientos insumos
exports.reporteMovimientos = async (req, res) => {
  try {
    const { material_id, desde, hasta, export: exportType } = req.query;
    const filters = [];
    const params = [];
    let idx = 1;

    if (material_id) {
      filters.push(`material_id = $${idx++}`);
      params.push(material_id);
    }
    if (desde) {
      filters.push(`fecha_movimiento >= $${idx++}`);
      params.push(desde);
    }
    if (hasta) {
      filters.push(`fecha_movimiento <= $${idx++}`);
      params.push(hasta);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    const result = await pool.query(
      `
      SELECT mi.*, m.nombre AS material_nombre
      FROM movimientos_materias_primas mi
      JOIN materiales m ON mi.material_id = m.id
      ${whereClause}
      ORDER BY mi.fecha_movimiento DESC
    `,
      params
    );

    const rows = result.rows;

    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Movimientos");

      ws.columns = [
        { header: "ID", key: "id", width: 8 },
        { header: "Material", key: "material_nombre", width: 25 },
        { header: "Tipo", key: "tipo_movimiento", width: 15 },
        { header: "Cantidad", key: "cantidad", width: 12 },
        { header: "Descripción", key: "descripcion", width: 30 },
        { header: "Fecha", key: "fecha_movimiento", width: 20 },
      ];

      rows.forEach(r => {
        ws.addRow({
          ...r,
          fecha_movimiento: format(new Date(r.fecha_movimiento), "yyyy-MM-dd HH:mm"),
        });
      });

      return await sendExcel(res, wb, `reporte_movimientos_${Date.now()}.xlsx`);
    }

    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Movimientos de Inventario", { align: "center" });
        doc.moveDown();

        drawTable(
          doc,
          [
            { label: "ID", width: 30 },
            { label: "Material", width: 90 },
            { label: "Tipo", width: 60 },
            { label: "Cantidad", width: 50 },
            { label: "Descripción", width: 120 },
            { label: "Fecha", width: 80 },
          ],
          rows,
          r => [
            r.id.toString(),
            r.material_nombre,
            r.tipo_movimiento,
            r.cantidad.toString(),
            r.descripcion || "",
            format(new Date(r.fecha_movimiento), "yyyy-MM-dd HH:mm"),
          ]
        );
      }, `reporte_movimientos_${Date.now()}.pdf`);
    }

    res.json(rows);
  } catch (err) {
    console.error("Error reporteMovimientos:", err);
    res.status(500).json({ error: "Error al generar reporte de movimientos" });
  }
};

// 4. Reporte de produccion
exports.reporteProduccion = async (req, res) => {
  try {
    const { estado, export: exportType } = req.query;

    const filters = [];
    const params = [];
    let idx = 1;

    if (estado) {
      filters.push(`op.estado = $${idx++}`);
      params.push(estado);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    const result = await pool.query(
      `
      SELECT 
        op.id AS orden_id,
        op.codigo,
        op.cantidad_producir AS cantidad_programada,
        op.estado,
        op.fecha_programada,
        op.fecha_inicio,
        op.fecha_fin,
        c.nombre AS cliente,

        pr.cantidad_producida AS cantidad_real,
        pr.fecha_registro,
        prod.nombre AS producto

      FROM ordenes_produccion op
      LEFT JOIN clientes c ON op.cliente_id = c.id

      LEFT JOIN producciones_realizadas pr 
            ON pr.orden_id = op.id

      LEFT JOIN productos_realizados prod
            ON prod.id = op.producto_id

      ${whereClause}
      ORDER BY op.fecha_programada DESC
      `,
      params
    );

    const rows = result.rows.map(r => ({
      ...r,
      cumplimiento:
        r.cantidad_real && r.cantidad_programada
          ? ((r.cantidad_real / r.cantidad_programada) * 100).toFixed(1) + "%"
          : "0%",
    }));

    // EXCEL
    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Producción");

      ws.columns = [
        { header: "ID Orden", key: "orden_id", width: 10 },
        { header: "Producto", key: "producto", width: 20 },
        { header: "Código", key: "codigo", width: 15 },
        { header: "Programado", key: "cantidad_programada", width: 12 },
        { header: "Producido", key: "cantidad_real", width: 12 },
        { header: "Cumplimiento", key: "cumplimiento", width: 12 },
        { header: "Estado", key: "estado", width: 15 },
        { header: "Fecha Registro", key: "fecha_registro", width: 18 },
        { header: "Cliente", key: "cliente", width: 25 },
      ];

      rows.forEach(r => ws.addRow(r));

      return await sendExcel(res, wb, `reporte_produccion_${Date.now()}.xlsx`);
    }

    // PDF
    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Producción Mejorado", { align: "center" });
        doc.moveDown();

        drawTable(
          doc,
          [
            { label: "ID", width: 30 },
            { label: "Producto", width: 80 },
            { label: "Programado", width: 50 },
            { label: "Real", width: 50 },
            { label: "Cumpl.", width: 50 },
            { label: "Estado", width: 60 },
            { label: "Registro", width: 70 },
            { label: "Cliente", width: 90 },
          ],
          rows,
          r => [
            r.orden_id.toString(),
            r.producto,
            r.cantidad_programada?.toString() || "0",
            r.cantidad_real?.toString() || "0",
            r.cumplimiento,
            r.estado,
            r.fecha_registro ? format(new Date(r.fecha_registro), "yyyy-MM-dd") : "",
            r.cliente || "N/A",
          ]
        );
      }, `reporte_produccion_${Date.now()}.pdf`);
    }

    res.json(rows);
  } catch (err) {
    console.error("Error reporteProduccion:", err);
    res.status(500).json({ error: "Error al generar reporte de producción" });
  }
};

// 5. Reporte de productos

exports.reporteProductos = async (req, res) => {
  try {
    const { export: exportType } = req.query;
    const result = await pool.query(`
      SELECT id, nombre, categoria, precio_unitario, stock_actual, unidad_medida, estado, creado_en
      FROM productos_realizados
      ORDER BY nombre ASC
    `);
    const rows = result.rows;

    // Excel
    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Productos");
      ws.columns = [
        { header: "ID", key: "id", width: 6 },
        { header: "Nombre", key: "nombre", width: 25 },
        { header: "Categoría", key: "categoria", width: 20 },
        { header: "Precio Unitario", key: "precio_unitario", width: 15 },
        { header: "Stock", key: "stock_actual", width: 10 },
        { header: "Unidad", key: "unidad_medida", width: 12 },
        { header: "Estado", key: "estado", width: 10 },
        { header: "Creado en", key: "creado_en", width: 20 },
      ];
      rows.forEach(r =>
        ws.addRow({
          ...r,
          estado: r.estado ? "Activo" : "Inactivo",
          creado_en: format(new Date(r.creado_en), "dd/MM/yyyy HH:mm"),
        })
      );
      return await sendExcel(res, wb, `reporte_productos_${Date.now()}.xlsx`);
    }

    // PDF
    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Productos Realizados", { align: "center" });
        doc.moveDown();
        drawTable(
          doc,
          [
            { label: "ID", width: 30 },
            { label: "Nombre", width: 120 },
            { label: "Categoría", width: 80 },
            { label: "Precio", width: 60 },
            { label: "Stock", width: 50 },
            { label: "Unidad", width: 60 },
            { label: "Estado", width: 50 },
          ],
          rows,
          r => [
            r.id.toString(),
            r.nombre,
            r.categoria || "",
            r.precio_unitario.toFixed(2),
            r.stock_actual.toString(),
            r.unidad_medida,
            r.estado ? "Activo" : "Inactivo",
          ]
        );
      }, `reporte_productos_${Date.now()}.pdf`);
    }

    // JSON por defecto
    res.json(rows);
  } catch (err) {
    console.error("Error reporteProductos:", err);
    res.status(500).json({ error: "Error al generar reporte de productos" });
  }
};

// 6. REPORTE DE MOVIMIENTOS DE PRODUCTOS
exports.reporteMovimientosProductos = async (req, res) => {
  try {
    const { producto_id, desde, hasta, export: exportType } = req.query;

    const filters = [];
    const params = [];
    let idx = 1;

    if (producto_id) {
      filters.push(`mp.producto_id = $${idx++}`);
      params.push(producto_id);
    }
    if (desde) {
      filters.push(`mp.fecha >= $${idx++}`);
      params.push(desde);
    }
    if (hasta) {
      filters.push(`mp.fecha <= $${idx++}`);
      params.push(hasta);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    const result = await pool.query(
      `
      SELECT 
        mp.id,
        prod.nombre AS producto,
        mp.tipo,
        mp.cantidad,
        mp.motivo,
        mp.origen,
        mp.stock_resultante,
        mp.fecha,
        mp.activo
      FROM movimientos_productos mp
      JOIN productos_realizados prod ON prod.id = mp.producto_id
      ${whereClause}
      ORDER BY mp.fecha DESC
      `,
      params
    );

    const rows = result.rows;

    // =============================
    // EXPORTAR A EXCEL
    // =============================
    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Movimientos Productos");

      ws.columns = [
        { header: "ID", key: "id", width: 8 },
        { header: "Producto", key: "producto", width: 25 },
        { header: "Movimiento", key: "tipo", width: 15 },
        { header: "Cantidad", key: "cantidad", width: 12 },
        { header: "Motivo", key: "motivo", width: 25 },
        { header: "Origen", key: "origen", width: 20 },
        { header: "Stock Resultante", key: "stock_resultante", width: 18 },
        { header: "Fecha", key: "fecha", width: 20 },
        { header: "Activo", key: "activo", width: 10 },
      ];

      rows.forEach(r =>
        ws.addRow({
          ...r,
          fecha: format(new Date(r.fecha), "yyyy-MM-dd HH:mm"),
        })
      );

      return await sendExcel(res, wb, `reporte_movimientos_productos_${Date.now()}.xlsx`);
    }

    // =============================
    // EXPORTAR A PDF
    // =============================
    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Movimientos de Productos", { align: "center" });
        doc.moveDown();

        drawTable(
          doc,
          [
            { label: "ID", width: 30 },
            { label: "Producto", width: 100 },
            { label: "Tipo", width: 60 },
            { label: "Cant.", width: 40 },
            { label: "Motivo", width: 120 },
            { label: "Origen", width: 70 },
            { label: "Stock", width: 50 },
            { label: "Fecha", width: 80 },
          ],
          rows,
          r => [
            r.id.toString(),
            r.producto,
            r.tipo,
            r.cantidad.toString(),
            r.motivo || "",
            r.origen || "",
            r.stock_resultante?.toString() || "",
            format(new Date(r.fecha), "yyyy-MM-dd HH:mm"),
          ]
        );
      }, `reporte_movimientos_productos_${Date.now()}.pdf`);
    }

    res.json(rows);

  } catch (err) {
    console.error("Error reporteMovProductos:", err);
    res.status(500).json({ error: "Error al generar reporte" });
  }
};



// 7. Reporte de clientes
exports.reporteClientes = async (req, res) => {
  try {
    const { estado, export: exportType } = req.query;
    const filters = [];
    const params = [];

    if (estado) {
      filters.push("estado = $1");
      params.push(estado === "activo" ? true : false);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    const result = await pool.query(
      `
      SELECT 
        id, nombre, contacto, telefono, email, direccion, estado, creado_en
      FROM clientes 
      ${whereClause}
      ORDER BY nombre ASC
      `,
      params
    );

    const rows = result.rows;

    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Clientes");

      ws.columns = [
        { header: "ID", key: "id", width: 6 },
        { header: "Nombre", key: "nombre", width: 25 },
        { header: "Contacto", key: "contacto", width: 20 },
        { header: "Teléfono", key: "telefono", width: 15 },
        { header: "Email", key: "email", width: 25 },
        { header: "Dirección", key: "direccion", width: 30 },
        { header: "Estado", key: "estado", width: 10 },
        { header: "Creado en", key: "creado_en", width: 20 },
      ];

      rows.forEach(r => {
        ws.addRow({
          ...r,
          estado: r.estado ? "Activo" : "Inactivo",
          creado_en: format(new Date(r.creado_en), "yyyy-MM-dd HH:mm")
        });
      });

      return await sendExcel(res, wb, `reporte_clientes_${Date.now()}.xlsx`);
    }

    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Clientes", { align: "center" });
        doc.moveDown();

        drawTable(
          doc,
          [
            { label: "ID", width: 30 },
            { label: "Nombre", width: 90 },
            { label: "Contacto", width: 70 },
            { label: "Teléfono", width: 60 },
            { label: "Email", width: 90 },
            { label: "Dirección", width: 100 },
            { label: "Estado", width: 50 },
            { label: "Creado en", width: 70 },
          ],
          rows,
          r => [
            r.id.toString(),
            r.nombre,
            r.contacto,
            r.telefono,
            r.email,
            r.direccion,
            r.estado ? "Activo" : "Inactivo",
            format(new Date(r.creado_en), "yyyy-MM-dd HH:mm")
          ]
        );
      }, `reporte_clientes_${Date.now()}.pdf`);
    }

    res.json(rows);
  } catch (err) {
    console.error("Error reporteClientes:", err);
    res.status(500).json({ error: "Error al generar reporte de clientes" });
  }
};


// 8. Reporte de proveedores
exports.reporteProveedores = async (req, res) => {
  try {
    const { export: exportType } = req.query;

    const result = await pool.query(`
      SELECT 
        p.id, 
        p.nombre, 
        p.contacto, 
        p.telefono, 
        p.email, 
        p.direccion,
        COUNT(c.id) AS total_compras
      FROM proveedores p
      LEFT JOIN compras c ON c.proveedor_id = p.id
      GROUP BY p.id
      ORDER BY p.nombre ASC
    `);

    const rows = result.rows;

    if (exportType === "excel") {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet("Proveedores");

      ws.columns = [
        { header: "ID", key: "id", width: 6 },
        { header: "Nombre", key: "nombre", width: 25 },
        { header: "Contacto", key: "contacto", width: 20 },
        { header: "Teléfono", key: "telefono", width: 15 },
        { header: "Email", key: "email", width: 25 },
        { header: "Dirección", key: "direccion", width: 30 },
        { header: "Total Compras", key: "total_compras", width: 15 },
      ];

      rows.forEach(r => ws.addRow(r));
      return await sendExcel(res, wb, `reporte_proveedores_${Date.now()}.xlsx`);
    }

    if (exportType === "pdf") {
      return sendPDF(res, doc => {
        doc.fontSize(16).text("Reporte de Proveedores", { align: "center" });
        doc.moveDown();

        drawTable(
          doc,
          [
            { label: "ID", width: 40 },
            { label: "Nombre", width: 100 },
            { label: "Contacto", width: 80 },
            { label: "Teléfono", width: 80 },
            { label: "Email", width: 130 },
            { label: "Dirección", width: 120 },
            { label: "Compras", width: 60 },
          ],
          rows,
          r => [
            r.id.toString(),
            r.nombre,
            r.contacto || "",
            r.telefono || "",
            r.email || "",
            r.direccion || "",
            r.total_compras.toString()
          ]
        );
      }, `reporte_proveedores_${Date.now()}.pdf`);
    }

    // Si no se solicita exportación, responder con JSON
    res.json(rows);

  } catch (err) {
    console.error("Error reporteProveedores:", err);
    res.status(500).json({ error: "Error al generar reporte de proveedores" });
  }
};

