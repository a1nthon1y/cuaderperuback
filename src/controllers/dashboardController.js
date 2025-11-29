const pool = require('../config/db');

exports.getDashboardData = async (req, res) => {
    try {
        const [
            totalStockMaterias,
            movimientosHoy,
            comprasMes,
            produccionesSemana,
            totalProveedores,
            clientesActivos,
            graficoProduccionMensual,
            materialesCriticos,
            ultimosMovimientos,
            ultimasCompras,

            // 🔹 NUEVOS INDICADORES
            ordenesActivas,
            resumenEstadosOrdenes,
            produccionMensualProductos,
            rankingProductos,
            stockProductosTerminados
        ] = await Promise.all([

            // 🔹 Total del stock actual de materiales
            pool.query(`
                SELECT COALESCE(SUM(stock_actual), 0) AS total
                FROM materiales;
            `),

            // 🔹 Movimientos de hoy
            pool.query(`
                SELECT COUNT(*) AS total
                FROM movimientos_materias_primas
                WHERE DATE(fecha_movimiento) = CURRENT_DATE;
            `),

            // 🔹 Compras realizadas en el mes actual
            pool.query(`
                SELECT COALESCE(SUM(dc.cantidad * dc.precio_unitario), 0) AS total
                FROM compras c
                JOIN detalle_compras dc ON dc.compra_id = c.id
                WHERE c.fecha_compra >= DATE_TRUNC('month', CURRENT_DATE);
            `),

            // 🔹 Producciones finalizadas en la última semana
            pool.query(`
                SELECT COUNT(*) AS total
                FROM ordenes_produccion
                WHERE estado = 'finalizado'
                AND fecha_inicio >= CURRENT_DATE - INTERVAL '7 days';
            `),

            // 🔹 Proveedores registrados
            pool.query(`SELECT COUNT(*) AS total FROM proveedores;`),

            // 🔹 Clientes activos
            pool.query(`
                SELECT COUNT(*) AS total
                FROM clientes
                WHERE estado = true;
            `),

            // 🔹 Producción mensual últimos 6 meses
            pool.query(`
                SELECT 
                    TO_CHAR(op.fecha_inicio, 'YYYY-MM') AS mes,
                    SUM(pr.cantidad_producida) AS total
                FROM producciones_realizadas pr
                JOIN ordenes_produccion op ON op.id = pr.orden_id
                GROUP BY mes
                ORDER BY mes DESC
                LIMIT 6;
            `),

            // 🔹 Materiales críticos
            pool.query(`
                SELECT id, nombre, stock_actual, stock_minimo
                FROM materiales
                WHERE stock_actual <= stock_minimo
                ORDER BY stock_actual ASC
                LIMIT 6;
            `),

            // 🔹 Últimos movimientos
            pool.query(`
                SELECT 
                    m.id,
                    m.tipo_movimiento,
                    m.cantidad,
                    m.fecha_movimiento,
                    mat.nombre AS material
                FROM movimientos_materias_primas m
                JOIN materiales mat ON mat.id = m.material_id
                ORDER BY m.fecha_movimiento DESC
                LIMIT 5;
            `),

            // 🔹 Últimas compras
            pool.query(`
                SELECT 
                    c.id,
                    c.fecha_compra,
                    p.nombre AS proveedor,
                    SUM(dc.cantidad * dc.precio_unitario) AS total
                FROM compras c
                JOIN proveedores p ON p.id = c.proveedor_id
                JOIN detalle_compras dc ON c.id = dc.compra_id
                GROUP BY c.id, c.fecha_compra, p.nombre
                ORDER BY c.fecha_compra DESC
                LIMIT 5;
            `),

            // --------------------------------------------------------------
            // 🔥 NUEVOS INDICADORES PARA PRODUCCIÓN
            // --------------------------------------------------------------

            // 🔹 Órdenes activas (pendientes + en proceso)
            pool.query(`
                SELECT COUNT(*) AS total
                FROM ordenes_produccion
                WHERE estado IN ('pendiente', 'proceso');
            `),

            // 🔹 Resumen por estado
            pool.query(`
                SELECT estado, COUNT(*) AS total
                FROM ordenes_produccion
                GROUP BY estado;
            `),

            // 🔹 Producción total de productos terminados en el mes
            pool.query(`
SELECT 
    prod.nombre AS producto,
    SUM(pr.cantidad_producida) AS total
FROM producciones_realizadas pr
JOIN ordenes_produccion op ON op.id = pr.orden_id
JOIN productos_realizados prod ON prod.id = op.producto_id
WHERE pr.fecha_registro >= DATE_TRUNC('month', CURRENT_DATE)
GROUP BY prod.nombre;


            `),

            // 🔹 Ranking de productos más producidos (últimos 30 días)
            pool.query(`
SELECT 
    prod.nombre AS producto,
    SUM(pr.cantidad_producida) AS total
FROM producciones_realizadas pr
JOIN ordenes_produccion op ON op.id = pr.orden_id
JOIN productos_realizados prod ON prod.id = op.producto_id
WHERE pr.fecha_registro >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY prod.nombre
ORDER BY total DESC
LIMIT 5;

            `),

            // 🔹 Control actual del stock de productos terminados
            pool.query(`
                SELECT 
                    id,
                    nombre,
                    stock_actual
                FROM productos_realizados
                ORDER BY stock_actual DESC;
            `)
        ]);

        res.json({
            // --------------------------------------------------------------
            // 📌 INDICADORES ACTUALES
            // --------------------------------------------------------------
            totalStockMaterias: totalStockMaterias.rows[0].total,
            movimientosHoy: movimientosHoy.rows[0].total,
            comprasDelMes: comprasMes.rows[0].total,
            produccionesSemana: produccionesSemana.rows[0].total,
            totalProveedores: totalProveedores.rows[0].total,
            clientesActivos: clientesActivos.rows[0].total,
            graficoProduccionMensual: graficoProduccionMensual.rows,
            materialesCriticos: materialesCriticos.rows,
            ultimosMovimientos: ultimosMovimientos.rows,
            ultimasCompras: ultimasCompras.rows,

            // --------------------------------------------------------------
            // 🔥 NUEVOS INDICADORES
            // --------------------------------------------------------------
            ordenesActivas: ordenesActivas.rows[0].total,
            estadosOrdenes: resumenEstadosOrdenes.rows,
            produccionMensualProductos: produccionMensualProductos.rows,
            rankingProductos: rankingProductos.rows,
            stockProductosTerminados: stockProductosTerminados.rows
        });

    } catch (error) {
        console.error('Error en getDashboardData:', error.message);
        res.status(500).json({ message: 'Error al obtener los datos del dashboard' });
    }
};
