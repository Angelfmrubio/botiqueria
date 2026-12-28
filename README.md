# Botiquería — control de farmacia

Aplicación web para una farmacia independiente que todavía lleva todo en un cuaderno. Se abre en el teléfono, no hay que instalar nada y funciona sin internet una vez cargada.

## Qué hace

- **Vender**: buscar el producto, tocar, cobrar. El total del día y la ganancia estimada quedan a la vista.
- **Inventario**: existencias, mínimo por producto, precio, costo, lote, vencimiento y proveedor. Entradas de mercancía, toma física con ajuste de diferencias y filtros por bajos, vencimientos y sin rotación.
- **Equivalentes y genéricos**: los productos se agrupan por principio activo, así el farmacéutico ve el equivalente disponible cuando no hay marca.
- **Pedidos y vencidos en la misma pantalla del inventario**: lista de lo que hay que pedir por proveedor con cantidad sugerida y costo estimado, y los vencidos con baja por pérdida.
- **Contactos**: médicos, visitadores médicos y droguerías, con llamada y WhatsApp a un toque.
- **Reporte**: vendido, unidades, ganancia estimada, pérdidas por vencimiento, más vendido y movimientos del día. Se puede copiar como texto.
- **Turnos y guardias**: el día de un vistazo (mañana, tarde, noche y guardia), la semana completa con quién trabaja cada turno, el equipo con su cargo y su responsabilidad, y un botón para avisarle por WhatsApp al que queda de guardia.
- **Legal y permisos**: los permisos de la farmacia con su fecha de vencimiento y aviso automático (Contraloría Sanitaria estadal, RIF, sistema homologado, máquina fiscal, SICM, director farmacéutico).

## Lo que NO hace

**No factura ni emite documentos fiscales.** En Venezuela la facturación solo puede salir de un sistema homologado por el SENIAT (Providencia SNAT/2024/000121, Gaceta 43.032 del 19-dic-2024) y de la máquina fiscal. Las farmacias además reportan los medicamentos controlados al SICM. Botiquería es control interno: inventario, pedidos, vencimientos, equivalentes, contactos y reporte de gestión.

## Cómo se usa

1. Abrir la dirección en el navegador del teléfono.
2. Ajustes → **Cargar datos de ejemplo** para verla con una farmacia de muestra (30 medicamentos con nombre comercial y genérico, lotes, vencimientos y precios, ventas, turnos, contactos y permisos).
3. Ajustes → **Borrar todo** y cargar el inventario real, o importar una copia.
4. En el navegador, "Agregar a la pantalla de inicio" para que quede como aplicación.

## Datos

Todo se guarda en el propio teléfono (almacenamiento local del navegador). No hay servidor, no hay cuentas y nada sale del dispositivo. Ajustes → **Guardar copia de seguridad** descarga un archivo con todo; **Cargar una copia** lo restaura.

## Uso

Diseñada para mostrarse y venderse como implantación en farmacias independientes. Estética azul profundo y dorado, botones grandes y letra clara.

José Alirio Angel Corredor — AngelStudi07.
