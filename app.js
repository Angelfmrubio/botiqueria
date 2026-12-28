/* Botiquería — control de farmacia
   Inventario, vencimientos, pedidos y ventas. Todo se guarda en el teléfono. */

'use strict';

const CLAVE = 'botica-farmacia.v1';
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/* ---------------- estado ---------------- */

function estadoVacio() {
  return {
    ajustes: { farmacia: 'Yanten', moneda: 'USD', diasVencimiento: 90, diasRotacion: 60 },
    productos: [],
    movimientos: [],
    contactos: [],
    permisos: [],
    personas: [],
    turnos: []
  };
}

let estado = cargar();

function cargar() {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (crudo) {
      const e = JSON.parse(crudo);
      const base = estadoVacio();
      e.ajustes = Object.assign(base.ajustes, e.ajustes || {});
      if (!e.ajustes.farmacia || e.ajustes.farmacia === 'Mi farmacia') e.ajustes.farmacia = 'Yanten';
      e.productos = e.productos || [];
      e.movimientos = e.movimientos || [];
      e.contactos = e.contactos || [];
      e.permisos = e.permisos || [];
      e.personas = e.personas || [];
      e.turnos = e.turnos || [];
      return e;
    }
  } catch (err) { /* sin almacenamiento */ }
  return estadoVacio();
}

function guardar() {
  try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (err) { /* sin espacio */ }
}

/* ---------------- utilidades ---------------- */

function mayus(t) { return String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1); }

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function hoyISO(d) {
  const x = d || new Date();
  return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
}

function fechaDe(ts) { return hoyISO(new Date(ts)); }

function aFecha(iso) {
  const p = String(iso || '').split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function diasHasta(iso) {
  if (!iso) return null;
  const hoy = aFecha(hoyISO()).getTime();
  const otro = aFecha(iso).getTime();
  return Math.round((otro - hoy) / 86400000);
}

function sumarDias(dias) {
  const d = new Date();
  d.setDate(d.getDate() + Math.round(dias));
  return hoyISO(d);
}

function fechaCorta(iso) {
  if (!iso) return 'sin fecha';
  const d = aFecha(iso);
  return d.getDate() + ' ' + MESES[d.getMonth()].slice(0, 3) + ' ' + String(d.getFullYear()).slice(2);
}

function fechaLarga(iso) {
  if (!iso) return 'sin fecha';
  const d = aFecha(iso);
  return d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear();
}

function simbolo() {
  const m = estado.ajustes.moneda;
  return m === 'USD' ? '$' : m === 'COP' ? 'COP' : 'Bs';
}

function dinero(valor) {
  const m = estado.ajustes.moneda;
  const dec = m === 'USD' ? 2 : 0;
  const n = Number(valor) || 0;
  return simbolo() + ' ' + new Intl.NumberFormat('es-VE', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
}

function numero(valor) {
  const n = Number(valor);
  return isNaN(n) ? 0 : n;
}

function esc(t) {
  return String(t == null ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function normaliza(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function buscar(prod, texto) {
  const q = normaliza(texto).trim();
  if (!q) return true;
  return normaliza(prod.nombre + ' ' + (prod.presentacion || '') + ' ' + (prod.laboratorio || '') + ' ' + (prod.proveedor || '') + ' ' + (prod.principio || '') + ' ' + (prod.equivalente || '')).indexOf(q) >= 0;
}

function producto(id) {
  return estado.productos.find(function (p) { return p.id === id; }) || null;
}

function ultimaVenta(prod) {
  let ultimo = 0;
  estado.movimientos.forEach(function (m) {
    if (m.prodId === prod.id && m.tipo === 'salida' && m.ts > ultimo) ultimo = m.ts;
  });
  return ultimo;
}

function diasSinVenta(prod) {
  const u = ultimaVenta(prod);
  if (!u) return null;
  return Math.floor((Date.now() - u) / 86400000);
}

function esSinRotacion(prod) {
  if (numero(prod.stock) <= 0) return false;
  const u = ultimaVenta(prod);
  if (!u) return true;
  return (Date.now() - u) / 86400000 >= numero(estado.ajustes.diasRotacion);
}

function estadoStock(prod) {
  const s = numero(prod.stock);
  if (s <= 0) return 'cero';
  if (s <= numero(prod.minimo)) return 'bajo';
  return 'bien';
}

function esVencido(prod) {
  const d = diasHasta(prod.vence);
  return d !== null && d < 0;
}

function esPorVencer(prod) {
  const d = diasHasta(prod.vence);
  if (d === null) return false;
  return d >= 0 && d <= numero(estado.ajustes.diasVencimiento);
}

function sugerido(prod) {
  const min = numero(prod.minimo) || 1;
  const falta = min * 2 - numero(prod.stock);
  return Math.max(1, Math.round(falta));
}

function movimientosEntre(desdeTs, hastaTs) {
  return estado.movimientos.filter(function (m) { return m.ts >= desdeTs && m.ts < hastaTs; });
}

function desdePeriodo(periodo) {
  if (periodo === 'semana') return Date.now() - 7 * 86400000;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return hoy.getTime();
}

function totales(periodo) {
  const desde = desdePeriodo(periodo);
  const movs = movimientosEntre(desde, Date.now() + 1);
  let monto = 0, unidades = 0, ventas = 0, costo = 0, perdido = 0;
  movs.forEach(function (m) {
    if (m.tipo === 'salida') {
      monto += numero(m.precio) * numero(m.cantidad);
      unidades += numero(m.cantidad);
      ventas += 1;
      const p = producto(m.prodId);
      if (p) costo += numero(p.costo) * numero(m.cantidad);
    }
    if (m.tipo === 'baja') {
      perdido += numero(m.precio) * numero(m.cantidad);
    }
  });
  return { monto: monto, unidades: unidades, ventas: ventas, ganancia: monto - costo, perdido: perdido, movs: movs };
}

/* ---------------- aviso pasajero ---------------- */

let temporizadorAviso = null;
function aviso(texto) {
  let caja = document.getElementById('aviso-flotante');
  if (!caja) {
    caja = document.createElement('div');
    caja.id = 'aviso-flotante';
    caja.style.cssText = 'position:fixed;left:50%;top:calc(12px + env(safe-area-inset-top));transform:translateX(-50%);z-index:60;max-width:540px;width:calc(100vw - 36px);padding:15px 20px;border-radius:18px;background:linear-gradient(180deg,#e8c483,#d8ae63);color:#231603;font-weight:600;font-size:16.5px;text-align:center;box-shadow:0 12px 30px rgba(0,0,0,.45);transition:opacity .25s ease;opacity:0;pointer-events:none';
    document.body.appendChild(caja);
  }
  caja.textContent = texto;
  requestAnimationFrame(function () { caja.style.opacity = '1'; });
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(function () { caja.style.opacity = '0'; }, 2800);
}

/* ---------------- navegación ---------------- */

let filtroInv = 'todo';
let periodoReporte = 'hoy';

function irA(vista) {
  document.body.dataset.vista = vista;
  document.querySelectorAll('.vista').forEach(function (s) {
    s.classList.toggle('activa', s.id === 'vista-' + vista);
  });
  document.querySelectorAll('.pestana').forEach(function (b) {
    b.classList.toggle('activa', b.dataset.vista === vista);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function render() {
  document.getElementById('nombre-farmacia').textContent = estado.ajustes.farmacia || 'Yanten';
  const n = new Date();
  document.getElementById('fecha-hoy').textContent = mayus(DIAS[n.getDay()]) + ', ' + n.getDate() + ' de ' + MESES[n.getMonth()];
  renderVender();
  renderInventario();
  renderTurnos();
  renderContactos();
  renderLegal();
  renderReporte();
}

/* ---------------- vender ---------------- */

function ventasPorDia(cuantos) {
  const out = [];
  for (let i = cuantos - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    const desde = d.getTime();
    const hasta = desde + 86400000;
    let monto = 0;
    estado.movimientos.forEach(function (m) {
      if (m.tipo === 'salida' && m.ts >= desde && m.ts < hasta) monto += numero(m.precio) * numero(m.cantidad);
    });
    out.push({ fecha: hoyISO(d), monto: monto, etiqueta: DIAS[d.getDay()].slice(0, 3) });
  }
  return out;
}

function iniciales(nombre) {
  const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '•';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0].charAt(0) + partes[1].charAt(0)).toUpperCase();
}

function contar(el, valor, fmt) {
  if (!el) return;
  const dur = 800;
  const t0 = performance.now();
  function paso(t) {
    const p = Math.min(1, (t - t0) / dur);
    const v = valor * (1 - Math.pow(1 - p, 3));
    el.textContent = fmt(v);
    if (p < 1) requestAnimationFrame(paso);
  }
  requestAnimationFrame(paso);
}

function barrita(p) {
  const stock = numero(p.stock);
  const min = numero(p.minimo) || 1;
  const tope = Math.max(min * 3, stock, 1);
  const pct = Math.max(2, Math.min(100, Math.round((stock / tope) * 100)));
  const clase = stock <= 0 ? 'cero' : stock <= min ? 'bajo' : '';
  return '<span class="barrita ' + clase + '"><i style="width:' + pct + '%"></i></span>';
}

function renderPortada() {
  const t = totales('hoy');
  const n = new Date();
  const ayer = new Date();
  ayer.setDate(ayer.getDate() - 1);
  ayer.setHours(0, 0, 0, 0);
  let montoAyer = 0;
  estado.movimientos.forEach(function (m) {
    if (m.tipo === 'salida' && m.ts >= ayer.getTime() && m.ts < ayer.getTime() + 86400000) {
      montoAyer += numero(m.precio) * numero(m.cantidad);
    }
  });

  document.getElementById('portada-nombre').textContent = estado.ajustes.farmacia || 'Yanten';
  document.getElementById('cubierta-fecha').textContent =
    mayus(DIAS[n.getDay()]) + ', ' + n.getDate() + ' de ' + MESES[n.getMonth()];

  document.getElementById('resumen-dia').innerHTML =
    '<div class="dato"><span class="et">Vendido hoy</span>' +
      '<span class="va" id="cifra-hoy">' + esc(dinero(0)) + '</span>' +
      '<span class="su">' + t.ventas + (t.ventas === 1 ? ' venta' : ' ventas') + ' · ' + t.unidades + ' u.</span></div>' +
    '<div class="dato"><span class="et">Ganancia</span>' +
      '<span class="va">' + esc(dinero(t.ganancia)) + '</span>' +
      '<span class="su">estimada</span></div>' +
    '<div class="dato"><span class="et">Ayer</span>' +
      '<span class="va">' + esc(dinero(montoAyer)) + '</span>' +
      '<span class="su">para comparar</span></div>';

  contar(document.getElementById('cifra-hoy'), t.monto, dinero);

  const vencidos = estado.productos.filter(function (p) { return numero(p.stock) > 0 && esVencido(p); }).length;
  const porVencer = estado.productos.filter(function (p) { return numero(p.stock) > 0 && esPorVencer(p); }).length;
  const pedir = estado.productos.filter(function (p) { return numero(p.stock) <= numero(p.minimo); }).length;
  const guardia = asignados(hoyISO(), 'guardia')[0];

  const pills = [];
  if (vencidos) pills.push('<span class="pill rojo"><i></i>' + vencidos + (vencidos === 1 ? ' vencido' : ' vencidos') + '</span>');
  if (porVencer) pills.push('<span class="pill ambar"><i></i>' + porVencer + ' por vencer</span>');
  if (pedir) pills.push('<span class="pill ambar"><i></i>' + pedir + ' por pedir</span>');
  if (guardia) pills.push('<span class="pill verde"><i></i>Guardia: ' + esc(nombreCorto(guardia.nombre)) + '</span>');
  if (!pills.length) pills.push('<span class="pill verde"><i></i>Todo en orden</span>');
  document.getElementById('portada-pills').innerHTML = pills.join('');

  const iconos = {
    vender: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.6 8.2h14.8l-1.2 11.2a1.8 1.8 0 0 1-1.8 1.6H7.6a1.8 1.8 0 0 1-1.8-1.6L4.6 8.2z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M8.8 8.2V6.6a3.2 3.2 0 0 1 6.4 0v1.6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    pedido: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.4" y="4.6" width="17.2" height="5.2" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4.8 9.8h14.4v8.2a1.6 1.6 0 0 1-1.6 1.6H6.4a1.6 1.6 0 0 1-1.6-1.6V9.8z" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
    vencidos: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M12 7.6v5l3.2 2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    turnos: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.6" r="3.6" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M4.8 20.2c0-3.6 3.2-6.2 7.2-6.2s7.2 2.6 7.2 6.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>'
  };

  const accesos = [
    { id: 'acc-vender', t: 'Vender', n: 'al mostrador', icono: iconos.vender },
    { id: 'acc-pedido', t: 'Pedidos', n: pedir ? pedir + ' por pedir' : 'nada pendiente', icono: iconos.pedido },
    { id: 'acc-vencidos', t: 'Vencidos', n: (vencidos + porVencer) ? (vencidos + porVencer) + ' en alerta' : 'nada vencido', icono: iconos.vencidos },
    { id: 'acc-turnos', t: 'Turnos', n: guardia ? 'guardia: ' + nombreCorto(guardia.nombre) : 'sin guardia', icono: iconos.turnos }
  ];

  document.getElementById('portada-accesos').innerHTML = accesos.map(function (a) {
    return '<button class="acceso-g" id="' + a.id + '" type="button">' + a.icono +
      '<span><span class="t">' + esc(a.t) + '</span><span class="n">' + esc(a.n) + '</span></span></button>';
  }).join('');

  const irVender = document.getElementById('acc-vender');
  if (irVender) irVender.addEventListener('click', function () {
    const campo = document.getElementById('buscar-venta');
    if (campo) { campo.scrollIntoView({ behavior: 'smooth', block: 'center' }); campo.focus(); }
  });
  const irPedido = document.getElementById('acc-pedido');
  if (irPedido) irPedido.addEventListener('click', abrirPedido);
  const irVencidos = document.getElementById('acc-vencidos');
  if (irVencidos) irVencidos.addEventListener('click', abrirVencidos);
  const irTurnos = document.getElementById('acc-turnos');
  if (irTurnos) irTurnos.addEventListener('click', function () { irA('turnos'); });
}

function renderVender() {
  renderPortada();

  const texto = document.getElementById('buscar-venta').value;
  const lista = estado.productos
    .filter(function (p) { return buscar(p, texto); })
    .sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });

  const caja = document.getElementById('lista-venta');
  if (!estado.productos.length) {
    caja.innerHTML = '<div class="vacio-ilu">' +
      '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M18 40h28c0 6-6 10-14 10s-14-4-14-10z" fill="none" stroke="#D8AE63" stroke-width="2.5"/><path d="M14 40h36" stroke="#D8AE63" stroke-width="2.5" stroke-linecap="round"/><circle cx="32" cy="20" r="6" fill="none" stroke="#D8AE63" stroke-width="2.5"/></svg>' +
      '<p class="vacio">Todavía no hay productos.</p>' +
      '<p class="pista">Empieza en Inventario o carga los datos de ejemplo desde Ajustes.</p></div>';
    return;
  }
  if (!lista.length) {
    caja.innerHTML = '<p class="vacio">Ningún producto con ese nombre.</p>';
    return;
  }
  caja.innerHTML = lista.map(function (p, i) {
    const st = estadoStock(p);
    return '<button class="fila-prod ' + (st === 'cero' ? 'sin-stock' : '') + '" style="--i:' + i + '" data-vender="' + p.id + '">' +
      '<span class="medallon">' + esc(iniciales(p.nombre)) + '</span>' +
      '<span class="cuerpo">' +
        '<span class="nombre">' + esc(p.nombre) + '</span>' +
        '<span class="pres">' + esc(p.presentacion || '') + '</span>' +
        barrita(p) +
      '</span>' +
      '<span class="lado">' +
        '<span class="precio">' + esc(dinero(p.precio)) + '</span>' +
        '<span class="exist">' + (st === 'cero' ? 'sin existencia' : numero(p.stock) + ' en existencia') + '</span>' +
      '</span>' +
    '</button>';
  }).join('');

  caja.querySelectorAll('[data-vender]').forEach(function (b) {
    b.addEventListener('click', function () { abrirVenta(b.dataset.vender); });
  });
}

function abrirVenta(prodId) {
  const p = producto(prodId);
  if (!p) return;
  const stock = numero(p.stock);

  const html =
    '<div class="form">' +
      '<h2>' + esc(p.nombre) + '</h2>' +
      '<p class="sub">' + esc(p.presentacion || '') + ' · ' + esc(dinero(p.precio)) + ' cada uno</p>' +
      (stock <= 0
        ? '<p class="error">Sin existencia. Registra la entrada cuando llegue la mercancía.</p>' +
          equivalenciasHTML(p) +
          '<div class="form-acciones">' +
            '<button type="button" class="boton boton-dorado" id="v-entrada">Registrar entrada</button>' +
            '<button type="button" class="boton boton-linea" id="v-cancelar">Cerrar</button>' +
          '</div>'
        : '<div class="cantidad">' +
            '<button type="button" id="v-menos" aria-label="Quitar uno">−</button>' +
            '<input id="v-cant" type="number" inputmode="numeric" min="1" max="' + stock + '" value="1">' +
            '<button type="button" id="v-mas" aria-label="Agregar uno">+</button>' +
          '</div>' +
          '<p class="total-venta"><small>Total</small><span id="v-total">' + esc(dinero(p.precio)) + '</span></p>' +
          '<p class="pista" style="text-align:center;margin-bottom:16px">Quedan ' + stock + ' en existencia</p>' +
          equivalenciasHTML(p) +
          '<div class="form-acciones" style="margin-top:0">' +
            '<button type="button" class="boton boton-dorado boton-gigante" id="v-cobrar">Cobrar</button>' +
            '<button type="button" class="boton boton-linea" id="v-cancelar">Cancelar</button>' +
          '</div>') +
    '</div>';

  abrirForm(html, function () {
    const cancelar = document.getElementById('v-cancelar');
    if (cancelar) cancelar.addEventListener('click', cerrarForm);
    const entrada = document.getElementById('v-entrada');
    if (entrada) entrada.addEventListener('click', function () { cerrarForm(); abrirEntrada(p.id); });
    formDialogo.querySelectorAll('[data-equiv]').forEach(function (b) {
      b.addEventListener('click', function () { cerrarForm(); setTimeout(function () { abrirVenta(b.dataset.equiv); }, 120); });
    });

    if (stock <= 0) return;
    const campo = document.getElementById('v-cant');
    const totalEl = document.getElementById('v-total');
    function pintar() {
      let c = Math.round(numero(campo.value));
      if (c < 1) c = 1;
      if (c > stock) c = stock;
      campo.value = c;
      totalEl.textContent = dinero(numero(p.precio) * c);
    }
    campo.addEventListener('input', pintar);
    document.getElementById('v-menos').addEventListener('click', function () { campo.value = numero(campo.value) - 1; pintar(); });
    document.getElementById('v-mas').addEventListener('click', function () { campo.value = numero(campo.value) + 1; pintar(); });
    document.getElementById('v-cobrar').addEventListener('click', function () {
      const cant = Math.max(1, Math.min(stock, Math.round(numero(campo.value))));
      registrarSalida(p.id, cant);
      cerrarForm();
      aviso('Vendido: ' + cant + ' × ' + p.nombre + ' — ' + dinero(numero(p.precio) * cant));
    });
  });
}

function registrarSalida(prodId, cantidad, tipo) {
  const p = producto(prodId);
  if (!p) return;
  const cant = Math.min(cantidad, numero(p.stock));
  if (cant <= 0) return;
  estado.movimientos.push({
    id: uid(),
    tipo: tipo || 'salida',
    prodId: prodId,
    cantidad: cant,
    precio: numero(p.precio),
    ts: Date.now()
  });
  p.stock = Math.max(0, numero(p.stock) - cant);
  guardar();
  render();
  destello();
}

function destello() {
  const d = document.createElement('div');
  d.className = 'destello';
  document.body.appendChild(d);
  setTimeout(function () { d.remove(); }, 800);
}

/* ---------------- diálogo ---------------- */

const dialogo = document.getElementById('dialogo');
const formDialogo = document.getElementById('form-dialogo');

function abrirForm(html, configurar) {
  formDialogo.innerHTML = html;
  if (typeof dialogo.showModal === 'function') {
    if (!dialogo.open) dialogo.showModal();
  } else {
    dialogo.setAttribute('open', '');
  }
  if (configurar) configurar();
  const primero = formDialogo.querySelector('input, select, button');
  if (primero && primero.focus) { try { primero.focus(); } catch (e) {} }
}

function cerrarForm() {
  if (typeof dialogo.close === 'function') dialogo.close();
  else dialogo.removeAttribute('open');
}

function confirmar(titulo, texto, etiquetaSi, alConfirmar) {
  const html =
    '<div class="form">' +
      '<h2>' + esc(titulo) + '</h2>' +
      '<p class="sub">' + esc(texto) + '</p>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-peligro" id="cf-si">' + esc(etiquetaSi || 'Sí') + '</button>' +
        '<button type="button" class="boton boton-linea" id="cf-no">Mejor no</button>' +
      '</div>' +
    '</div>';
  abrirForm(html, function () {
    document.getElementById('cf-no').addEventListener('click', cerrarForm);
    document.getElementById('cf-si').addEventListener('click', function () { cerrarForm(); alConfirmar(); });
  });
}

/* ---------------- inventario ---------------- */

function etiquetas(p) {
  const out = [];
  const st = estadoStock(p);
  if (esVencido(p)) out.push('<span class="chip rojo">vencido</span>');
  else if (esPorVencer(p)) out.push('<span class="chip ambar">vence en ' + diasHasta(p.vence) + ' días</span>');
  if (st === 'cero') out.push('<span class="chip rojo">sin existencia</span>');
  else if (st === 'bajo') out.push('<span class="chip ambar">bajo el mínimo</span>');
  if (esSinRotacion(p)) out.push('<span class="chip">sin rotación</span>');
  return out.join('');
}

function equivalentes(p) {
  if (!p || !p.principio) return [];
  const q = normaliza(p.principio).trim();
  if (!q) return [];
  return estado.productos.filter(function (x) {
    return x.id !== p.id && normaliza(x.principio).trim() === q;
  }).sort(function (a, b) { return numero(b.stock) - numero(a.stock); });
}

function renderInventario() {
  const texto = document.getElementById('buscar-inv').value;
  const todos = estado.productos;
  const bajos = todos.filter(function (p) { return numero(p.stock) <= numero(p.minimo); });
  const vencen = todos.filter(function (p) { return numero(p.stock) > 0 && (esVencido(p) || esPorVencer(p)); });
  const quietos = todos.filter(function (p) { return esSinRotacion(p); });
  const vencidos = todos.filter(function (p) { return numero(p.stock) > 0 && esVencido(p); });

  document.getElementById('accesos-inv').innerHTML =
    '<button class="acceso" id="acc-pedido">' +
      '<span class="n">' + bajos.length + '</span>' +
      '<span class="t">Hay que pedir</span>' +
      '<span class="s">lista para la droguería</span>' +
    '</button>' +
    '<button class="acceso' + (vencidos.length ? ' alerta' : '') + '" id="acc-vencidos">' +
      '<span class="n">' + vencen.length + '</span>' +
      '<span class="t">Vencidos y por vencer</span>' +
      '<span class="s">' + (vencidos.length ? vencidos.length + ' ya vencidos' : 'ninguno vencido') + '</span>' +
    '</button>';

  const accPedido = document.getElementById('acc-pedido');
  if (accPedido) accPedido.addEventListener('click', abrirPedido);
  const accVencidos = document.getElementById('acc-vencidos');
  if (accVencidos) accVencidos.addEventListener('click', abrirVencidos);

  const opciones = [
    { k: 'todo', t: 'Todo', n: todos.length },
    { k: 'bajos', t: 'Bajos', n: bajos.length },
    { k: 'vencen', t: 'Vencen', n: vencen.length },
    { k: 'rotacion', t: 'Sin rotación', n: quietos.length }
  ];
  const cajaFiltros = document.getElementById('filtros-inv');
  cajaFiltros.innerHTML = opciones.map(function (o) {
    return '<button class="filtro ' + (filtroInv === o.k ? 'activo' : '') + '" data-filtro="' + o.k + '">' + o.t + ' ' + o.n + '</button>';
  }).join('');
  cajaFiltros.querySelectorAll('[data-filtro]').forEach(function (b) {
    b.addEventListener('click', function () { filtroInv = b.dataset.filtro; renderInventario(); });
  });

  let lista = todos.filter(function (p) { return buscar(p, texto); });
  if (filtroInv === 'bajos') lista = lista.filter(function (p) { return numero(p.stock) <= numero(p.minimo); });
  if (filtroInv === 'vencen') lista = lista.filter(function (p) { return numero(p.stock) > 0 && (esVencido(p) || esPorVencer(p)); });
  if (filtroInv === 'rotacion') lista = lista.filter(function (p) { return esSinRotacion(p); });
  lista.sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });

  const caja = document.getElementById('lista-inv');
  if (!todos.length) {
    caja.innerHTML = '<p class="vacio">Sin productos todavía. Agrega el primero con el botón de abajo, o carga los datos de ejemplo desde Ajustes.</p>';
    return;
  }
  if (!lista.length) {
    caja.innerHTML = '<p class="vacio">Nada que mostrar con este filtro.</p>';
    return;
  }

  caja.innerHTML = lista.map(function (p, i) {
    const st = estadoStock(p);
    const d = diasHasta(p.vence);
    const eq = equivalentes(p);
    return '<article class="prod ' + (esVencido(p) ? 'vencido' : st !== 'bien' ? 'critico' : '') + '" style="--i:' + i + '">' +
      '<div class="prod-cabeza">' +
        '<div class="prod-izq">' +
          '<span class="medallon">' + esc(iniciales(p.nombre)) + '</span>' +
          '<div>' +
            '<button type="button" class="prod-nombre" data-ficha="' + p.id + '">' + esc(p.nombre) + '</button>' +
            '<p class="prod-pres">' + esc(p.presentacion || '') + (p.laboratorio ? ' · ' + esc(p.laboratorio) : '') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="prod-stock ' + (st === 'cero' ? 'cero' : st === 'bajo' ? 'bajo' : '') + '">' +
          '<strong>' + numero(p.stock) + '</strong><span>existencia</span>' +
        '</div>' +
      '</div>' +
      '<div class="prod-datos">' +
        '<span>Precio <b>' + esc(dinero(p.precio)) + '</b></span>' +
        '<span>Mínimo <b>' + numero(p.minimo) + '</b></span>' +
        '<span>Vence <b>' + esc(fechaCorta(p.vence)) + '</b>' + (d !== null ? ' (' + (d < 0 ? 'hace ' + Math.abs(d) + ' días' : 'en ' + d + ' días') + ')' : '') + '</span>' +
        (p.proveedor ? '<span>Proveedor <b>' + esc(p.proveedor) + '</b></span>' : '') +
        (p.principio ? '<span>Principio activo <b>' + esc(p.principio) + '</b></span>' : '') +
      '</div>' +
      barrita(p) +
      '<div class="chips">' + etiquetas(p) + (eq.length ? '<span class="chip verde">' + eq.length + (eq.length === 1 ? ' equivalente' : ' equivalentes') + '</span>' : '') + '</div>' +
      '<div class="prod-acciones">' +
        '<button class="boton boton-suave" data-entrada="' + p.id + '">Entrada</button>' +
        '<button class="boton boton-suave" data-contar="' + p.id + '">Contar</button>' +
        '<button class="boton boton-linea" data-editar="' + p.id + '">Editar</button>' +
      '</div>' +
    '</article>';
  }).join('');

  caja.querySelectorAll('[data-entrada]').forEach(function (b) {
    b.addEventListener('click', function () { abrirEntrada(b.dataset.entrada); });
  });
  caja.querySelectorAll('[data-contar]').forEach(function (b) {
    b.addEventListener('click', function () { abrirContar(b.dataset.contar); });
  });
  caja.querySelectorAll('[data-editar]').forEach(function (b) {
    b.addEventListener('click', function () { abrirFormProducto(b.dataset.editar); });
  });
  caja.querySelectorAll('[data-ficha]').forEach(function (b) {
    b.addEventListener('click', function () { abrirFicha(b.dataset.ficha); });
  });
}

function abrirFormProducto(id) {
  const p = id ? producto(id) : null;
  const html =
    '<div class="form">' +
      '<h2>' + (p ? 'Editar producto' : 'Nuevo producto') + '</h2>' +
      '<p class="sub">Los datos que usa la farmacia todos los días.</p>' +
      '<div id="error-prod"></div>' +
      '<div class="campo"><label for="p-nombre">Nombre</label>' +
        '<input id="p-nombre" type="text" autocomplete="off" value="' + esc(p ? p.nombre : '') + '" placeholder="Losartán 50 mg"></div>' +
      '<div class="campo"><label for="p-pres">Presentación</label>' +
        '<input id="p-pres" type="text" autocomplete="off" value="' + esc(p ? (p.presentacion || '') : '') + '" placeholder="30 tabletas"></div>' +
      '<div class="campo"><label for="p-principio">Principio activo</label>' +
        '<input id="p-principio" type="text" autocomplete="off" value="' + esc(p ? (p.principio || '') : '') + '" placeholder="Losartán potásico">' +
        '<p class="pista">Con esto la aplicación junta los equivalentes y genéricos.</p></div>' +
      '<div class="campo"><label for="p-equiv">Equivalente o similar</label>' +
        '<input id="p-equiv" type="text" autocomplete="off" value="' + esc(p ? (p.equivalente || '') : '') + '" placeholder="Genérico de Cozaar"></div>' +
      '<div class="campo-doble">' +
        '<div class="campo"><label for="p-lab">Laboratorio</label>' +
          '<input id="p-lab" type="text" autocomplete="off" value="' + esc(p ? (p.laboratorio || '') : '') + '"></div>' +
        '<div class="campo"><label for="p-prov">Proveedor</label>' +
          '<input id="p-prov" type="text" autocomplete="off" value="' + esc(p ? (p.proveedor || '') : '') + '" placeholder="Droguería"></div>' +
      '</div>' +
      '<div class="campo-doble">' +
        '<div class="campo"><label for="p-precio">Precio de venta</label>' +
          '<input id="p-precio" type="number" inputmode="decimal" step="0.01" min="0" value="' + esc(p ? numero(p.precio) : '') + '"></div>' +
        '<div class="campo"><label for="p-costo">Costo</label>' +
          '<input id="p-costo" type="number" inputmode="decimal" step="0.01" min="0" value="' + esc(p ? numero(p.costo) : '') + '"></div>' +
      '</div>' +
      '<div class="campo-doble">' +
        '<div class="campo"><label for="p-stock">Existencia</label>' +
          '<input id="p-stock" type="number" inputmode="numeric" step="1" min="0" value="' + esc(p ? numero(p.stock) : 0) + '"></div>' +
        '<div class="campo"><label for="p-min">Mínimo</label>' +
          '<input id="p-min" type="number" inputmode="numeric" step="1" min="0" value="' + esc(p ? numero(p.minimo) : 5) + '"></div>' +
      '</div>' +
      '<div class="campo-doble">' +
        '<div class="campo"><label for="p-vence">Vence</label>' +
          '<input id="p-vence" type="date" value="' + esc(p ? (p.vence || '') : '') + '"></div>' +
        '<div class="campo"><label for="p-lote">Lote</label>' +
          '<input id="p-lote" type="text" autocomplete="off" value="' + esc(p ? (p.lote || '') : '') + '"></div>' +
      '</div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="p-guardar">Guardar</button>' +
        '<button type="button" class="boton boton-linea" id="p-cancelar">Cancelar</button>' +
        (p ? '<button type="button" class="boton boton-peligro" id="p-borrar">Borrar producto</button>' : '') +
      '</div>' +
    '</div>';

  abrirForm(html, function () {
    document.getElementById('p-cancelar').addEventListener('click', cerrarForm);

    if (p) {
      document.getElementById('p-borrar').addEventListener('click', function () {
        confirmar('¿Borrar ' + p.nombre + '?', 'Se borra del inventario y su historial. No se puede deshacer.', 'Sí, borrar', function () {
          estado.productos = estado.productos.filter(function (x) { return x.id !== p.id; });
          estado.movimientos = estado.movimientos.filter(function (m) { return m.prodId !== p.id; });
          guardar(); render(); aviso('Producto borrado');
        });
      });
    }

    document.getElementById('p-guardar').addEventListener('click', function () {
      const nombre = document.getElementById('p-nombre').value.trim();
      if (!nombre) {
        document.getElementById('error-prod').innerHTML = '<p class="error">Escribe el nombre del producto.</p>';
        document.getElementById('p-nombre').focus();
        return;
      }
      const datos = {
        nombre: nombre,
        presentacion: document.getElementById('p-pres').value.trim(),
        principio: document.getElementById('p-principio').value.trim(),
        equivalente: document.getElementById('p-equiv').value.trim(),
        laboratorio: document.getElementById('p-lab').value.trim(),
        proveedor: document.getElementById('p-prov').value.trim(),
        precio: numero(document.getElementById('p-precio').value),
        costo: numero(document.getElementById('p-costo').value),
        stock: Math.max(0, Math.round(numero(document.getElementById('p-stock').value))),
        minimo: Math.max(0, Math.round(numero(document.getElementById('p-min').value))),
        vence: document.getElementById('p-vence').value,
        lote: document.getElementById('p-lote').value.trim()
      };
      if (p) {
        Object.assign(p, datos);
      } else {
        datos.id = uid();
        datos.creado = Date.now();
        estado.productos.push(datos);
      }
      guardar(); render(); cerrarForm();
      aviso(p ? 'Producto actualizado' : 'Agregado: ' + datos.nombre);
    });
  });
}

function abrirEntrada(prodId) {
  const p = producto(prodId);
  if (!p) return;
  const html =
    '<div class="form">' +
      '<h2>Entrada de mercancía</h2>' +
      '<p class="sub">' + esc(p.nombre) + ' · ' + esc(p.presentacion || '') + '</p>' +
      '<div id="error-ent"></div>' +
      '<div class="campo"><label for="e-cant">¿Cuántas unidades llegaron?</label>' +
        '<input id="e-cant" type="number" inputmode="numeric" min="1" step="1" value=""></div>' +
      '<div class="campo"><label for="e-costo">Costo por unidad</label>' +
        '<input id="e-costo" type="number" inputmode="decimal" step="0.01" min="0" value="' + esc(numero(p.costo) || '') + '">' +
        '<p class="pista">Si el costo cambió, se actualiza el producto.</p></div>' +
      '<div class="campo"><label for="e-prov">Proveedor</label>' +
        '<input id="e-prov" type="text" autocomplete="off" value="' + esc(p.proveedor || '') + '" placeholder="Droguería"></div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="e-guardar">Guardar entrada</button>' +
        '<button type="button" class="boton boton-linea" id="e-cancelar">Cancelar</button>' +
      '</div>' +
    '</div>';
  abrirForm(html, function () {
    document.getElementById('e-cancelar').addEventListener('click', cerrarForm);
    document.getElementById('e-guardar').addEventListener('click', function () {
      const cant = Math.round(numero(document.getElementById('e-cant').value));
      if (cant <= 0) {
        document.getElementById('error-ent').innerHTML = '<p class="error">Escribe cuántas unidades llegaron.</p>';
        document.getElementById('e-cant').focus();
        return;
      }
      const costo = numero(document.getElementById('e-costo').value);
      const prov = document.getElementById('e-prov').value.trim();
      estado.movimientos.push({ id: uid(), tipo: 'entrada', prodId: p.id, cantidad: cant, precio: costo, ts: Date.now() });
      p.stock = numero(p.stock) + cant;
      if (costo > 0) p.costo = costo;
      if (prov) p.proveedor = prov;
      guardar(); render(); cerrarForm();
      aviso('Entrada registrada: ' + cant + ' × ' + p.nombre);
    });
  });
}

function abrirContar(prodId) {
  const p = producto(prodId);
  if (!p) return;
  const html =
    '<div class="form">' +
      '<h2>Toma física</h2>' +
      '<p class="sub">' + esc(p.nombre) + '. El sistema dice ' + numero(p.stock) + '. Escribe lo que contaste.</p>' +
      '<div class="campo"><label for="t-real">Existencia real</label>' +
        '<input id="t-real" type="number" inputmode="numeric" min="0" step="1" value="' + numero(p.stock) + '"></div>' +
      '<div class="campo"><label for="t-nota">Nota (opcional)</label>' +
        '<input id="t-nota" type="text" autocomplete="off" placeholder="Se rompieron, se vencieron, no estaban"></div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="t-guardar">Guardar ajuste</button>' +
        '<button type="button" class="boton boton-linea" id="t-cancelar">Cancelar</button>' +
      '</div>' +
    '</div>';
  abrirForm(html, function () {
    document.getElementById('t-cancelar').addEventListener('click', cerrarForm);
    document.getElementById('t-guardar').addEventListener('click', function () {
      const real = Math.max(0, Math.round(numero(document.getElementById('t-real').value)));
      const dif = real - numero(p.stock);
      if (dif !== 0) {
        estado.movimientos.push({
          id: uid(), tipo: 'ajuste', prodId: p.id, cantidad: dif, precio: numero(p.precio),
          nota: document.getElementById('t-nota').value.trim(), ts: Date.now()
        });
        p.stock = real;
        guardar(); render(); cerrarForm();
        aviso('Ajustado: ' + (dif > 0 ? '+' : '') + dif + ' en ' + p.nombre);
      } else {
        cerrarForm();
        aviso('La cuenta coincide');
      }
    });
  });
}

function abrirTomaFisica() {
  if (!estado.productos.length) { aviso('Primero agrega productos'); return; }
  const lista = estado.productos.slice().sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });
  const html =
    '<div class="form">' +
      '<h2>Toma física del inventario</h2>' +
      '<p class="sub">Escribe lo que contaste en el estante. Solo se ajustan los que cambian.</p>' +
      '<div id="toma-lista">' +
        lista.map(function (p) {
          return '<div class="toma-fila">' +
            '<div class="cuerpo"><span class="t1">' + esc(p.nombre) + '</span>' +
            '<span class="t2">Sistema: ' + numero(p.stock) + ' · ' + esc(p.presentacion || '') + '</span></div>' +
            '<input type="number" inputmode="numeric" min="0" step="1" data-real="' + p.id + '" placeholder="' + numero(p.stock) + '">' +
          '</div>';
        }).join('') +
      '</div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="tf-guardar">Guardar diferencias</button>' +
        '<button type="button" class="boton boton-linea" id="tf-cancelar">Cancelar</button>' +
      '</div>' +
    '</div>';
  abrirForm(html, function () {
    document.getElementById('tf-cancelar').addEventListener('click', cerrarForm);
    document.getElementById('tf-guardar').addEventListener('click', function () {
      let ajustados = 0;
      document.querySelectorAll('[data-real]').forEach(function (inp) {
        if (inp.value === '') return;
        const p = producto(inp.dataset.real);
        if (!p) return;
        const real = Math.max(0, Math.round(numero(inp.value)));
        const dif = real - numero(p.stock);
        if (dif !== 0) {
          estado.movimientos.push({
            id: uid(), tipo: 'ajuste', prodId: p.id, cantidad: dif, precio: numero(p.precio),
            nota: 'toma física', ts: Date.now()
          });
          p.stock = real;
          ajustados += 1;
        }
      });
      guardar(); render(); cerrarForm();
      aviso(ajustados ? ajustados + ' productos ajustados' : 'Todo coincidió');
    });
  });
}

/* ---------------- equivalentes y ficha ---------------- */

function equivalenciasHTML(p) {
  const eq = equivalentes(p);
  if (!eq.length) return '';
  return '<div class="equiv"><p class="equiv-tit">Equivalentes y genéricos en tu inventario</p>' +
    eq.map(function (x) {
      const hay = numero(x.stock) > 0;
      return '<button type="button" class="equiv-item" data-equiv="' + x.id + '"' + (hay ? '' : ' disabled') + '>' +
        '<span class="cuerpo"><span class="t1">' + esc(x.nombre) + '</span>' +
        '<span class="t2">' + esc(x.presentacion || '') + (x.laboratorio ? ' · ' + esc(x.laboratorio) : '') + '</span></span>' +
        '<span class="lado"><span class="precio">' + esc(dinero(x.precio)) + '</span>' +
        '<span class="t2">' + (hay ? numero(x.stock) + ' en existencia' : 'sin existencia') + '</span></span>' +
      '</button>';
    }).join('') + '</div>';
}

function abrirFicha(prodId) {
  const p = producto(prodId);
  if (!p) return;
  const st = estadoStock(p);
  const d = diasHasta(p.vence);
  const ultima = ultimaVenta(p);
  const html =
    '<div class="form">' +
      '<h2>' + esc(p.nombre) + '</h2>' +
      '<p class="sub">' + esc(p.presentacion || '') + (p.laboratorio ? ' · ' + esc(p.laboratorio) : '') + '</p>' +
      '<div class="ficha-datos">' +
        '<div class="fd"><span>Existencia</span><b class="' + (st === 'cero' ? 'rojo' : st === 'bajo' ? 'ambar' : '') + '">' + numero(p.stock) + '</b></div>' +
        '<div class="fd"><span>Mínimo</span><b>' + numero(p.minimo) + '</b></div>' +
        '<div class="fd"><span>Precio</span><b>' + esc(dinero(p.precio)) + '</b></div>' +
        '<div class="fd"><span>Costo</span><b>' + esc(dinero(p.costo)) + '</b></div>' +
        '<div class="fd"><span>Vence</span><b>' + esc(fechaCorta(p.vence)) + (d !== null ? ' <small>(' + (d < 0 ? 'hace ' + Math.abs(d) + ' d' : 'en ' + d + ' d') + ')</small>' : '') + '</b></div>' +
        '<div class="fd"><span>Lote</span><b>' + esc(p.lote || '—') + '</b></div>' +
      '</div>' +
      (p.principio ? '<p class="pista" style="margin:0 0 12px">Principio activo: <b style="color:var(--tinta)">' + esc(p.principio) + '</b></p>' : '') +
      (p.equivalente ? '<p class="pista" style="margin:0 0 12px">' + esc(p.equivalente) + '</p>' : '') +
      (p.proveedor ? '<p class="pista" style="margin:0 0 12px">Proveedor: <b style="color:var(--tinta)">' + esc(p.proveedor) + '</b></p>' : '') +
      '<p class="pista" style="margin:0 0 14px">' + (ultima ? 'Última venta: ' + fechaLarga(fechaDe(ultima)) : 'Nunca se ha vendido') + '</p>' +
      equivalenciasHTML(p) +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="f-vender">Vender</button>' +
        '<button type="button" class="boton boton-suave" id="f-entrada">Registrar entrada</button>' +
        '<button type="button" class="boton boton-linea" id="f-editar">Editar</button>' +
        '<button type="button" class="boton boton-linea" id="f-cerrar">Cerrar</button>' +
      '</div>' +
    '</div>';
  abrirForm(html, function () {
    document.getElementById('f-cerrar').addEventListener('click', cerrarForm);
    document.getElementById('f-vender').addEventListener('click', function () { cerrarForm(); setTimeout(function () { abrirVenta(p.id); }, 120); });
    document.getElementById('f-entrada').addEventListener('click', function () { cerrarForm(); setTimeout(function () { abrirEntrada(p.id); }, 120); });
    document.getElementById('f-editar').addEventListener('click', function () { cerrarForm(); setTimeout(function () { abrirFormProducto(p.id); }, 120); });
    formDialogo.querySelectorAll('[data-equiv]').forEach(function (b) {
      b.addEventListener('click', function () { cerrarForm(); setTimeout(function () { abrirFicha(b.dataset.equiv); }, 120); });
    });
  });
}

/* ---------------- pedido y vencidos ---------------- */

function textoPedido(pedir) {
  const porProv = {};
  pedir.forEach(function (p) {
    const prov = p.proveedor || 'Sin proveedor';
    porProv[prov] = porProv[prov] || [];
    porProv[prov].push('- ' + p.nombre + (p.presentacion ? ' (' + p.presentacion + ')' : '') + ': ' + sugerido(p) + ' unidades');
  });
  let texto = 'Pedido — ' + (estado.ajustes.farmacia || 'mi farmacia') + ' — ' + fechaLarga(hoyISO()) + '\n';
  Object.keys(porProv).forEach(function (prov) {
    texto += '\n' + prov + '\n' + porProv[prov].join('\n') + '\n';
  });
  return texto;
}

function abrirPedido() {
  const pedir = estado.productos
    .filter(function (p) { return numero(p.stock) <= numero(p.minimo); })
    .sort(function (a, b) { return (numero(a.stock) - numero(a.minimo)) - (numero(b.stock) - numero(b.minimo)); });

  if (!pedir.length) {
    aviso('Nada por debajo del mínimo');
    return;
  }

  const costo = pedir.reduce(function (s, p) { return s + sugerido(p) * numero(p.costo); }, 0);
  const droguerias = estado.contactos.filter(function (c) { return c.tipo === 'drogueria'; });

  const porProv = {};
  pedir.forEach(function (p) {
    const prov = p.proveedor || 'Sin proveedor';
    porProv[prov] = porProv[prov] || [];
    porProv[prov].push(p);
  });

  let html = '<div class="form">' +
    '<h2>Lista de pedido</h2>' +
    '<p class="sub">' + pedir.length + (pedir.length === 1 ? ' producto' : ' productos') + ' por debajo del mínimo · costo estimado ' + esc(dinero(costo)) + '</p>';

  Object.keys(porProv).forEach(function (prov) {
    html += '<div class="bloque"><div class="bloque-cabeza"><h3>' + esc(prov) + '</h3><span class="cuenta">' + porProv[prov].length + '</span></div>';
    html += porProv[prov].map(function (p) {
      return '<div class="item"><div class="cuerpo"><span class="t1">' + esc(p.nombre) + '</span>' +
        '<span class="t2">quedan ' + numero(p.stock) + ' · mínimo ' + numero(p.minimo) + ' · ' + esc(p.presentacion || '') + '</span></div>' +
        '<div class="dato"><b>Pedir ' + sugerido(p) + '</b>' + esc(dinero(sugerido(p) * numero(p.costo))) + '</div></div>';
    }).join('');
    html += '</div>';
  });

  if (droguerias.length) {
    html += '<div class="campo"><label for="ped-prov">Enviar el pedido a</label><select id="ped-prov">' +
      droguerias.map(function (c) { return '<option value="' + c.id + '">' + esc(c.nombre) + (c.telefono ? ' · ' + esc(c.telefono) : '') + '</option>'; }).join('') +
      '</select></div>';
  }

  html += '<div class="form-acciones">' +
    '<button type="button" class="boton boton-dorado" id="ped-copiar">Copiar lista</button>' +
    (droguerias.length ? '<button type="button" class="boton boton-suave" id="ped-wa">Enviar por WhatsApp</button>' : '') +
    '<button type="button" class="boton boton-linea" id="ped-cerrar">Cerrar</button>' +
  '</div></div>';

  abrirForm(html, function () {
    document.getElementById('ped-cerrar').addEventListener('click', cerrarForm);
    document.getElementById('ped-copiar').addEventListener('click', function () {
      copiarTexto(textoPedido(pedir), 'Lista del pedido copiada');
    });
    const wa = document.getElementById('ped-wa');
    if (wa) {
      wa.addEventListener('click', function () {
        const id = document.getElementById('ped-prov').value;
        const c = estado.contactos.find(function (x) { return x.id === id; });
        if (!c) return;
        window.open(enlaceWhatsApp(c.telefono, textoPedido(pedir)), '_blank');
      });
    }
  });
}

function abrirVencidos() {
  const lista = estado.productos
    .filter(function (p) { return numero(p.stock) > 0 && (esVencido(p) || esPorVencer(p)); })
    .sort(function (a, b) { return String(a.vence).localeCompare(String(b.vence)); });

  if (!lista.length) { aviso('Nada vencido ni por vencer'); return; }

  const perdido = lista.filter(esVencido).reduce(function (s, p) { return s + numero(p.stock) * numero(p.costo); }, 0);

  let html = '<div class="form"><h2>Vencidos y por vencer</h2>' +
    '<p class="sub">' + lista.length + (lista.length === 1 ? ' producto' : ' productos') + ' · pérdida en costo ' + esc(dinero(perdido)) + '</p>';

  html += lista.map(function (p) {
    const d = diasHasta(p.vence);
    const texto = d < 0 ? 'vencido hace ' + Math.abs(d) + ' días' : 'vence en ' + d + ' días';
    return '<div class="item"><div class="cuerpo"><span class="t1">' + esc(p.nombre) + '</span>' +
      '<span class="t2">' + esc(texto) + ' · ' + esc(fechaCorta(p.vence)) + ' · ' + numero(p.stock) + ' u. · ' + esc(p.presentacion || '') + '</span></div>' +
      (d < 0 ? '<div class="accion"><button class="boton boton-peligro" data-baja="' + p.id + '">Dar de baja</button></div>' : '') +
    '</div>';
  }).join('');

  html += '<div class="form-acciones"><button type="button" class="boton boton-linea" id="ven-cerrar">Cerrar</button></div></div>';

  abrirForm(html, function () {
    document.getElementById('ven-cerrar').addEventListener('click', cerrarForm);
    formDialogo.querySelectorAll('[data-baja]').forEach(function (b) {
      b.addEventListener('click', function () {
        const p = producto(b.dataset.baja);
        if (!p) return;
        confirmar('Dar de baja ' + numero(p.stock) + ' de ' + p.nombre,
          'Se descuentan del inventario y quedan como pérdida en el reporte.',
          'Sí, dar de baja', function () {
            estado.movimientos.push({ id: uid(), tipo: 'baja', prodId: p.id, cantidad: numero(p.stock), precio: numero(p.precio), nota: 'vencido', ts: Date.now() });
            p.stock = 0;
            guardar(); render();
            aviso('Dado de baja: ' + p.nombre);
          });
      });
    });
  });
}

/* ---------------- contactos ---------------- */

const TIPOS = {
  medico: { t: 'Médico', corto: 'Médicos' },
  visitador: { t: 'Visitador médico', corto: 'Visitadores' },
  drogueria: { t: 'Droguería', corto: 'Droguerías' }
};

let filtroContacto = 'todo';

function soloDigitos(t) { return String(t || '').replace(/[^0-9]/g, ''); }

function telefonoWa(t) {
  let d = soloDigitos(t);
  if (!d) return '';
  if (d.indexOf('58') === 0) return d;
  if (d.charAt(0) === '0' && d.length >= 10) return '58' + d.slice(1);
  return d;
}

function enlaceWhatsApp(tel, texto) {
  const base = 'https://wa.me/' + telefonoWa(tel);
  return texto ? base + '?text=' + encodeURIComponent(texto) : base;
}

function renderContactos() {
  const caja = document.getElementById('filtros-contactos');
  if (!caja) return;
  const cuenta = {
    todo: estado.contactos.length,
    medico: estado.contactos.filter(function (c) { return c.tipo === 'medico'; }).length,
    visitador: estado.contactos.filter(function (c) { return c.tipo === 'visitador'; }).length,
    drogueria: estado.contactos.filter(function (c) { return c.tipo === 'drogueria'; }).length
  };
  const ops = [
    { k: 'todo', t: 'Todos', n: cuenta.todo },
    { k: 'medico', t: 'Médicos', n: cuenta.medico },
    { k: 'visitador', t: 'Visitadores', n: cuenta.visitador },
    { k: 'drogueria', t: 'Droguerías', n: cuenta.drogueria }
  ];
  caja.innerHTML = ops.map(function (o) {
    return '<button class="filtro ' + (filtroContacto === o.k ? 'activo' : '') + '" data-cfiltro="' + o.k + '">' + o.t + ' ' + o.n + '</button>';
  }).join('');
  caja.querySelectorAll('[data-cfiltro]').forEach(function (b) {
    b.addEventListener('click', function () { filtroContacto = b.dataset.cfiltro; renderContactos(); });
  });

  const lista = estado.contactos
    .filter(function (c) { return filtroContacto === 'todo' || c.tipo === filtroContacto; })
    .sort(function (a, b) { return a.nombre.localeCompare(b.nombre); });

  const destino = document.getElementById('lista-contactos');
  if (!estado.contactos.length) {
    destino.innerHTML = '<p class="vacio">Sin contactos todavía. Agrega médicos, visitadores y droguerías para tenerlos a mano.</p>';
    return;
  }
  if (!lista.length) {
    destino.innerHTML = '<p class="vacio">Ningún contacto en este grupo.</p>';
    return;
  }

  destino.innerHTML = lista.map(function (c) {
    const tipo = TIPOS[c.tipo] || TIPOS.medico;
    return '<article class="contacto">' +
      '<div class="contacto-cabeza">' +
        '<div>' +
          '<button type="button" class="prod-nombre" data-cedit="' + c.id + '">' + esc(c.nombre) + '</button>' +
          '<p class="prod-pres">' + esc(tipo.t) + (c.detalle ? ' · ' + esc(c.detalle) : '') + '</p>' +
        '</div>' +
        '<span class="chip">' + esc(tipo.t) + '</span>' +
      '</div>' +
      (c.telefono ? '<p class="contacto-tel">' + esc(c.telefono) + '</p>' : '') +
      (c.nota ? '<p class="prod-pres" style="margin-top:6px">' + esc(c.nota) + '</p>' : '') +
      '<div class="contacto-acciones">' +
        (c.telefono ? '<a class="boton boton-suave" href="tel:' + esc(soloDigitos(c.telefono)) + '">Llamar</a>' : '') +
        (c.telefono ? '<a class="boton boton-suave" href="' + esc(enlaceWhatsApp(c.telefono, '')) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
      '</div>' +
    '</article>';
  }).join('');

  destino.querySelectorAll('[data-cedit]').forEach(function (b) {
    b.addEventListener('click', function () { abrirFormContacto(b.dataset.cedit); });
  });
}

function abrirFormContacto(id) {
  const c = id ? estado.contactos.find(function (x) { return x.id === id; }) : null;
  const html =
    '<div class="form">' +
      '<h2>' + (c ? 'Editar contacto' : 'Nuevo contacto') + '</h2>' +
      '<p class="sub">Para pedir, consultar o avisar.</p>' +
      '<div id="error-cont"></div>' +
      '<div class="campo"><label for="c-nombre">Nombre</label>' +
        '<input id="c-nombre" type="text" autocomplete="off" value="' + esc(c ? c.nombre : '') + '" placeholder="Dra. Yajaira Pérez"></div>' +
      '<div class="campo"><label for="c-tipo">Tipo</label>' +
        '<select id="c-tipo">' +
          '<option value="medico"' + (c && c.tipo === 'medico' ? ' selected' : '') + '>Médico</option>' +
          '<option value="visitador"' + (c && c.tipo === 'visitador' ? ' selected' : '') + '>Visitador médico</option>' +
          '<option value="drogueria"' + (c && c.tipo === 'drogueria' ? ' selected' : '') + '>Droguería</option>' +
        '</select></div>' +
      '<div class="campo"><label for="c-detalle">Especialidad, laboratorio o empresa</label>' +
        '<input id="c-detalle" type="text" autocomplete="off" value="' + esc(c ? (c.detalle || '') : '') + '" placeholder="Medicina general / Saval / Droguería La Fe"></div>' +
      '<div class="campo"><label for="c-tel">Teléfono</label>' +
        '<input id="c-tel" type="tel" inputmode="tel" autocomplete="off" value="' + esc(c ? (c.telefono || '') : '') + '" placeholder="0414-1234567"></div>' +
      '<div class="campo"><label for="c-nota">Nota</label>' +
        '<input id="c-nota" type="text" autocomplete="off" value="' + esc(c ? (c.nota || '') : '') + '" placeholder="Visita los martes, pide pedido por WhatsApp"></div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="c-guardar">Guardar</button>' +
        '<button type="button" class="boton boton-linea" id="c-cerrar">Cancelar</button>' +
        (c ? '<button type="button" class="boton boton-peligro" id="c-borrar">Borrar contacto</button>' : '') +
      '</div>' +
    '</div>';

  abrirForm(html, function () {
    document.getElementById('c-cerrar').addEventListener('click', cerrarForm);
    if (c) {
      document.getElementById('c-borrar').addEventListener('click', function () {
        confirmar('¿Borrar ' + c.nombre + '?', 'Se borra de tus contactos.', 'Sí, borrar', function () {
          estado.contactos = estado.contactos.filter(function (x) { return x.id !== c.id; });
          guardar(); render(); aviso('Contacto borrado');
        });
      });
    }
    document.getElementById('c-guardar').addEventListener('click', function () {
      const nombre = document.getElementById('c-nombre').value.trim();
      if (!nombre) {
        document.getElementById('error-cont').innerHTML = '<p class="error">Escribe el nombre.</p>';
        document.getElementById('c-nombre').focus();
        return;
      }
      const datos = {
        nombre: nombre,
        tipo: document.getElementById('c-tipo').value,
        detalle: document.getElementById('c-detalle').value.trim(),
        telefono: document.getElementById('c-tel').value.trim(),
        nota: document.getElementById('c-nota').value.trim()
      };
      if (c) {
        Object.assign(c, datos);
      } else {
        datos.id = uid();
        estado.contactos.push(datos);
      }
      guardar(); render(); cerrarForm();
      aviso(c ? 'Contacto actualizado' : 'Agregado: ' + datos.nombre);
    });
  });
}

function copiarTexto(texto, mensaje) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(texto).then(function () { aviso(mensaje); }).catch(function () { descargar('pedido.txt', texto); aviso('Lista descargada'); });
  } else {
    descargar('pedido.txt', texto);
    aviso('Lista descargada');
  }
}

/* ---------------- reporte ---------------- */

function renderReporte() {
  const t = totales(periodoReporte);
  const caja = document.getElementById('reporte');

  const conteo = {};
  t.movs.forEach(function (m) {
    if (m.tipo !== 'salida') return;
    conteo[m.prodId] = conteo[m.prodId] || { u: 0, m: 0 };
    conteo[m.prodId].u += numero(m.cantidad);
    conteo[m.prodId].m += numero(m.cantidad) * numero(m.precio);
  });
  const top = Object.keys(conteo)
    .map(function (id) { return { id: id, u: conteo[id].u, m: conteo[id].m }; })
    .sort(function (a, b) { return b.u - a.u; })
    .slice(0, 5);

  const movs = t.movs.slice().sort(function (a, b) { return b.ts - a.ts; }).slice(0, 40);

  let html = '';
  html += '<div class="stats">' +
    '<div class="stat"><div class="et">Vendido</div><div class="va">' + esc(dinero(t.monto)) + '</div><div class="su">' + t.ventas + (t.ventas === 1 ? ' venta' : ' ventas') + '</div></div>' +
    '<div class="stat"><div class="et">Unidades</div><div class="va">' + t.unidades + '</div><div class="su">' + (t.ventas ? 'promedio ' + (Math.round(t.unidades / t.ventas * 10) / 10) + ' por venta' : 'sin ventas') + '</div></div>' +
    '<div class="stat"><div class="et">Ganancia</div><div class="va">' + esc(dinero(t.ganancia)) + '</div><div class="su">estimada</div></div>' +
    '<div class="stat"><div class="et">Pérdidas</div><div class="va">' + esc(dinero(t.perdido)) + '</div><div class="su">por vencimiento</div></div>' +
  '</div>';

  html += '<div class="tarjeta"><h3 class="rotulo" style="font-size:18px;margin-bottom:8px">Más vendido</h3>';
  if (!top.length) {
    html += '<p class="vacio">Todavía no hay ventas en este período.</p>';
  } else {
    html += '<ul class="tabla-top">' + top.map(function (x) {
      const p = producto(x.id);
      return '<li><span>' + esc(p ? p.nombre : 'producto borrado') + ' <span class="u">' + x.u + ' u.</span></span><span>' + esc(dinero(x.m)) + '</span></li>';
    }).join('') + '</ul>';
  }
  html += '</div>';

  html += '<div class="tarjeta"><div class="bloque-cabeza" style="margin-bottom:4px"><h3 class="rotulo" style="font-size:18px;margin:0">Movimientos</h3>' +
    '<button class="boton boton-suave boton-pequeno" id="btn-copiar-reporte">Copiar reporte</button></div>';
  if (!movs.length) {
    html += '<p class="vacio">Sin movimientos en este período.</p>';
  } else {
    html += movs.map(function (m) {
      const p = producto(m.prodId);
      const d = new Date(m.ts);
      const hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      const nombre = p ? p.nombre : 'producto borrado';
      if (m.tipo === 'salida') {
        return '<div class="mov"><span class="hora">' + hora + '</span>' +
          '<span class="cuerpo"><span class="t1">' + esc(nombre) + '</span><span class="t2">venta · ' + numero(m.cantidad) + ' u.</span></span>' +
          '<span class="monto">' + esc(dinero(numero(m.cantidad) * numero(m.precio))) + '</span></div>';
      }
      if (m.tipo === 'entrada') {
        return '<div class="mov entrada"><span class="hora">' + hora + '</span>' +
          '<span class="cuerpo"><span class="t1">' + esc(nombre) + '</span><span class="t2">entrada · ' + numero(m.cantidad) + ' u.</span></span>' +
          '<span class="monto">+' + numero(m.cantidad) + '</span></div>';
      }
      if (m.tipo === 'baja') {
        return '<div class="mov baja"><span class="hora">' + hora + '</span>' +
          '<span class="cuerpo"><span class="t1">' + esc(nombre) + '</span><span class="t2">baja por vencimiento · ' + numero(m.cantidad) + ' u.</span></span>' +
          '<span class="monto">−' + esc(dinero(numero(m.cantidad) * numero(m.precio))) + '</span></div>';
      }
      return '<div class="mov"><span class="hora">' + hora + '</span>' +
        '<span class="cuerpo"><span class="t1">' + esc(nombre) + '</span><span class="t2">ajuste de inventario · ' + (m.cantidad > 0 ? '+' : '') + numero(m.cantidad) + (m.nota ? ' · ' + esc(m.nota) : '') + '</span></span>' +
        '<span class="monto"></span></div>';
    }).join('');
  }
  html += '</div>';

  html += '<p class="nota-legal">Este reporte es de control interno. No es una factura ni un documento fiscal: en Venezuela la facturación solo puede salir de un sistema homologado por el SENIAT y de la máquina fiscal.</p>';

  caja.innerHTML = html;

  const copiar = document.getElementById('btn-copiar-reporte');
  if (copiar) {
    copiar.addEventListener('click', function () {
      let texto = 'Reporte ' + (periodoReporte === 'hoy' ? 'del día' : 'de los últimos 7 días') + '\n';
      texto += (estado.ajustes.farmacia || 'Mi farmacia') + ' — ' + fechaLarga(hoyISO()) + '\n\n';
      texto += 'Vendido: ' + dinero(t.monto) + ' en ' + t.ventas + ' ventas\n';
      texto += 'Unidades: ' + t.unidades + '\n';
      texto += 'Ganancia estimada: ' + dinero(t.ganancia) + '\n';
      texto += 'Pérdidas por vencimiento: ' + dinero(t.perdido) + '\n';
      if (top.length) {
        texto += '\nMás vendido:\n';
        top.forEach(function (x) {
          const p = producto(x.id);
          texto += '- ' + (p ? p.nombre : 'producto borrado') + ': ' + x.u + ' u. — ' + dinero(x.m) + '\n';
        });
      }
      const bajos = estado.productos.filter(function (p) { return numero(p.stock) <= numero(p.minimo); });
      if (bajos.length) {
        texto += '\nPara pedir: ' + bajos.length + ' productos bajo el mínimo.\n';
        bajos.forEach(function (p) { texto += '- ' + p.nombre + ': pedir ' + sugerido(p) + '\n'; });
      }
      texto += '\nControl interno. No es un documento fiscal.\n';
      copiarTexto(texto, 'Reporte copiado');
    });
  }
}

/* ---------------- legal y permisos ---------------- */

const PERMISOS_BASE = [
  { nombre: 'Permiso de funcionamiento de la farmacia', ente: 'Contraloría Sanitaria estadal', detalle: 'Renovación anual. Debe estar visible en el establecimiento.' },
  { nombre: 'RIF del establecimiento', ente: 'SENIAT', detalle: 'Debe coincidir con la razón social y estar visible.' },
  { nombre: 'Sistema de facturación homologado', ente: 'SENIAT', detalle: 'Providencia SNAT/2024/000121. La factura solo puede salir de un sistema homologado.' },
  { nombre: 'Máquina fiscal', ente: 'SENIAT', detalle: 'Registro, revisión y reporte de la máquina registradora.' },
  { nombre: 'Reporte de medicamentos controlados', ente: 'SICM / MPPS', detalle: 'Las farmacias reportan los medicamentos controlados por el SICM.' },
  { nombre: 'Director farmacéutico registrado', ente: 'MPPS', detalle: 'Farmacéutico responsable con su registro vigente.' }
];

function estadoPermiso(p) {
  const d = diasHasta(p.vence);
  if (d === null) return 'sinfecha';
  if (d < 0) return 'vencido';
  if (d <= numero(p.aviso || 45)) return 'porvencer';
  return 'vigente';
}

function renderLegal() {
  const caja = document.getElementById('legal');
  if (!caja) return;
  const permisos = estado.permisos || [];
  const vencidos = permisos.filter(function (p) { return estadoPermiso(p) === 'vencido'; });
  const porVencer = permisos.filter(function (p) { return estadoPermiso(p) === 'porvencer'; });

  let html = '';
  html += '<div class="tarjeta aviso-fiscal">' +
    '<h3>Esta aplicación no factura</h3>' +
    '<p>Botiquería es control interno de la farmacia: inventario, pedidos, vencimientos, equivalentes y contactos. <b>No emite facturas ni documentos fiscales.</b></p>' +
    '<p>En Venezuela la facturación solo puede salir de un sistema homologado por el SENIAT (Providencia SNAT/2024/000121, Gaceta 43.032 del 19-dic-2024) y de la máquina fiscal. Las farmacias además reportan los medicamentos controlados al SICM.</p>' +
    '<p class="pista">Si alguien la ofrece como facturador, no lo es.</p>' +
  '</div>';

  html += '<div class="fila-titulo"><h2 class="rotulo">Permisos</h2>' +
    '<button class="boton boton-suave boton-pequeno" id="btn-nuevo-permiso">Agregar</button></div>';

  if (!permisos.length) {
    html += '<p class="vacio">Aquí llevas los permisos de la farmacia con su fecha de vencimiento, y la aplicación te avisa antes.</p>' +
      '<button class="boton boton-dorado ancho" id="btn-permisos-base" style="margin-top:12px">Cargar los permisos de una farmacia</button>';
  } else {
    html += '<div class="stats" style="grid-template-columns:1fr 1fr 1fr">' +
      '<div class="stat"><div class="et">Vencidos</div><div class="va">' + vencidos.length + '</div></div>' +
      '<div class="stat"><div class="et">Por vencer</div><div class="va">' + porVencer.length + '</div></div>' +
      '<div class="stat"><div class="et">Vigentes</div><div class="va">' + (permisos.length - vencidos.length - porVencer.length) + '</div></div>' +
    '</div>';

    html += permisos
      .slice()
      .sort(function (a, b) { return String(a.vence || '9999').localeCompare(String(b.vence || '9999')); })
      .map(function (p) {
        const est = estadoPermiso(p);
        const d = diasHasta(p.vence);
        let chip = '<span class="chip verde">vigente</span>';
        if (est === 'vencido') chip = '<span class="chip rojo">vencido hace ' + Math.abs(d) + ' días</span>';
        else if (est === 'porvencer') chip = '<span class="chip ambar">vence en ' + d + ' días</span>';
        else if (est === 'sinfecha') chip = '<span class="chip">sin fecha</span>';
        return '<article class="prod ' + (est === 'vencido' ? 'vencido' : est === 'porvencer' ? 'critico' : '') + '">' +
          '<div class="prod-cabeza"><div>' +
            '<button type="button" class="prod-nombre" data-permiso="' + p.id + '">' + esc(p.nombre) + '</button>' +
            '<p class="prod-pres">' + esc(p.ente || '') + '</p>' +
          '</div></div>' +
          (p.detalle ? '<p class="prod-pres" style="margin-top:8px">' + esc(p.detalle) + '</p>' : '') +
          '<div class="chips">' + chip + (p.vence ? '<span class="chip">' + esc(fechaCorta(p.vence)) + '</span>' : '') + '</div>' +
        '</article>';
      }).join('');
  }

  caja.innerHTML = html;

  const nuevo = document.getElementById('btn-nuevo-permiso');
  if (nuevo) nuevo.addEventListener('click', function () { abrirFormPermiso(null); });
  const base = document.getElementById('btn-permisos-base');
  if (base) base.addEventListener('click', function () {
    estado.permisos = PERMISOS_BASE.map(function (p) {
      return { id: uid() + Math.random().toString(36).slice(2, 5), nombre: p.nombre, ente: p.ente, detalle: p.detalle, vence: '', aviso: 45 };
    });
    guardar(); render();
    aviso('Permisos cargados. Ponle la fecha a cada uno.');
  });
  caja.querySelectorAll('[data-permiso]').forEach(function (b) {
    b.addEventListener('click', function () { abrirFormPermiso(b.dataset.permiso); });
  });
}

function abrirFormPermiso(id) {
  const p = id ? (estado.permisos || []).find(function (x) { return x.id === id; }) : null;
  const html =
    '<div class="form">' +
      '<h2>' + (p ? 'Editar permiso' : 'Nuevo permiso') + '</h2>' +
      '<p class="sub">Con su fecha, la aplicación te avisa antes de que venza.</p>' +
      '<div id="error-perm"></div>' +
      '<div class="campo"><label for="pe-nombre">Permiso</label>' +
        '<input id="pe-nombre" type="text" autocomplete="off" value="' + esc(p ? p.nombre : '') + '" placeholder="Permiso de funcionamiento"></div>' +
      '<div class="campo"><label for="pe-ente">Quién lo emite</label>' +
        '<input id="pe-ente" type="text" autocomplete="off" value="' + esc(p ? (p.ente || '') : '') + '" placeholder="Contraloría Sanitaria estadal"></div>' +
      '<div class="campo-doble">' +
        '<div class="campo"><label for="pe-vence">Vence</label>' +
          '<input id="pe-vence" type="date" value="' + esc(p ? (p.vence || '') : '') + '"></div>' +
        '<div class="campo"><label for="pe-aviso">Avisar con</label>' +
          '<select id="pe-aviso">' + [15, 30, 45, 60, 90].map(function (d) {
            return '<option value="' + d + '"' + (numero(p && p.aviso) === d ? ' selected' : '') + '>' + d + ' días</option>';
          }).join('') + '</select></div>' +
      '</div>' +
      '<div class="campo"><label for="pe-detalle">Nota</label>' +
        '<input id="pe-detalle" type="text" autocomplete="off" value="' + esc(p ? (p.detalle || '') : '') + '"></div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="pe-guardar">Guardar</button>' +
        '<button type="button" class="boton boton-linea" id="pe-cerrar">Cancelar</button>' +
        (p ? '<button type="button" class="boton boton-peligro" id="pe-borrar">Borrar permiso</button>' : '') +
      '</div>' +
    '</div>';

  abrirForm(html, function () {
    document.getElementById('pe-cerrar').addEventListener('click', cerrarForm);
    if (p) {
      document.getElementById('pe-borrar').addEventListener('click', function () {
        confirmar('¿Borrar ' + p.nombre + '?', 'Se borra de tus permisos.', 'Sí, borrar', function () {
          estado.permisos = estado.permisos.filter(function (x) { return x.id !== p.id; });
          guardar(); render(); aviso('Permiso borrado');
        });
      });
    }
    document.getElementById('pe-guardar').addEventListener('click', function () {
      const nombre = document.getElementById('pe-nombre').value.trim();
      if (!nombre) {
        document.getElementById('error-perm').innerHTML = '<p class="error">Escribe el nombre del permiso.</p>';
        document.getElementById('pe-nombre').focus();
        return;
      }
      const datos = {
        nombre: nombre,
        ente: document.getElementById('pe-ente').value.trim(),
        vence: document.getElementById('pe-vence').value,
        aviso: numero(document.getElementById('pe-aviso').value) || 45,
        detalle: document.getElementById('pe-detalle').value.trim()
      };
      estado.permisos = estado.permisos || [];
      if (p) Object.assign(p, datos);
      else { datos.id = uid(); estado.permisos.push(datos); }
      guardar(); render(); cerrarForm();
      aviso('Permiso guardado');
    });
  });
}

/* ---------------- ajustes ---------------- */

function abrirAjustes() {
  const a = estado.ajustes;
  const html =
    '<div class="form">' +
      '<h2>Ajustes</h2>' +
      '<p class="sub">Los datos viven en este teléfono. Nada sale de aquí.</p>' +
      '<div class="campo"><label for="a-farmacia">Nombre de la farmacia</label>' +
        '<input id="a-farmacia" type="text" autocomplete="off" value="' + esc(a.farmacia || '') + '"></div>' +
      '<div class="campo"><label for="a-moneda">Moneda de los precios</label>' +
        '<select id="a-moneda">' +
          '<option value="USD"' + (a.moneda === 'USD' ? ' selected' : '') + '>Dólares (USD)</option>' +
          '<option value="Bs"' + (a.moneda === 'Bs' ? ' selected' : '') + '>Bolívares (Bs)</option>' +
          '<option value="COP"' + (a.moneda === 'COP' ? ' selected' : '') + '>Pesos colombianos (COP)</option>' +
        '</select></div>' +
      '<div class="campo"><label for="a-venc">Avisar de vencimiento con</label>' +
        '<select id="a-venc">' +
          [30, 60, 90, 120].map(function (d) { return '<option value="' + d + '"' + (numero(a.diasVencimiento) === d ? ' selected' : '') + '>' + d + ' días</option>'; }).join('') +
        '</select></div>' +
      '<div class="campo"><label for="a-rot">Considerar sin rotación después de</label>' +
        '<select id="a-rot">' +
          [30, 45, 60, 90].map(function (d) { return '<option value="' + d + '"' + (numero(a.diasRotacion) === d ? ' selected' : '') + '>' + d + ' días</option>'; }).join('') +
        '</select></div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="a-guardar">Guardar ajustes</button>' +
        '<button type="button" class="boton boton-suave" id="a-demo">Cargar datos de ejemplo</button>' +
        '<button type="button" class="boton boton-suave" id="a-csv">Descargar inventario (CSV)</button>' +
        '<button type="button" class="boton boton-suave" id="a-copia">Guardar copia de seguridad</button>' +
        '<button type="button" class="boton boton-suave" id="a-cargar">Cargar una copia</button>' +
        '<button type="button" class="boton boton-peligro" id="a-borrar">Borrar todo</button>' +
        '<button type="button" class="boton boton-linea" id="a-cerrar">Cerrar</button>' +
      '</div>' +
      '<input type="file" id="a-archivo" accept="application/json,.json" style="display:none">' +
      '<p class="pista" style="margin-top:20px">Botiquería · control de farmacia. No factura ni emite documentos fiscales.<br>' +
      '«La farmacia no vende medicamentos. La farmacia cuida personas que necesitan medicamentos.»</p>' +
    '</div>';

  abrirForm(html, function () {
    document.getElementById('a-cerrar').addEventListener('click', cerrarForm);

    document.getElementById('a-guardar').addEventListener('click', function () {
      estado.ajustes.farmacia = document.getElementById('a-farmacia').value.trim() || 'Yanten';
      estado.ajustes.moneda = document.getElementById('a-moneda').value;
      estado.ajustes.diasVencimiento = numero(document.getElementById('a-venc').value) || 90;
      estado.ajustes.diasRotacion = numero(document.getElementById('a-rot').value) || 60;
      guardar(); render(); cerrarForm();
      aviso('Ajustes guardados');
    });

    document.getElementById('a-demo').addEventListener('click', function () {
      confirmar('Cargar datos de ejemplo', 'Se reemplaza lo que haya por una farmacia de muestra: 22 productos, ventas, vencimientos, equivalentes, contactos y permisos. Sirve para mostrarla en una farmacia.', 'Sí, cargar', function () {
        cargarDemo(); render(); cerrarForm(); aviso('Datos de ejemplo cargados');
      });
    });

    document.getElementById('a-csv').addEventListener('click', function () {
      if (!estado.productos.length) { aviso('No hay productos'); return; }
      const filas = ['Producto;Presentacion;Principio activo;Laboratorio;Proveedor;Precio;Costo;Existencia;Minimo;Vence;Lote'];
      estado.productos.forEach(function (p) {
        filas.push([p.nombre, p.presentacion || '', p.principio || '', p.laboratorio || '', p.proveedor || '', numero(p.precio), numero(p.costo), numero(p.stock), numero(p.minimo), p.vence || '', p.lote || ''].join(';'));
      });
      descargar('inventario-' + hoyISO() + '.csv', filas.join('\n'), 'text/csv;charset=utf-8');
      aviso('Inventario descargado');
    });

    document.getElementById('a-copia').addEventListener('click', function () {
      descargar('botiqueria-copia-' + hoyISO() + '.json', JSON.stringify(estado, null, 2), 'application/json');
      aviso('Copia guardada');
    });

    document.getElementById('a-cargar').addEventListener('click', function () {
      document.getElementById('a-archivo').click();
    });

    document.getElementById('a-archivo').addEventListener('change', function (ev) {
      const archivo = ev.target.files && ev.target.files[0];
      if (!archivo) return;
      const lector = new FileReader();
      lector.onload = function () {
        try {
          const datos = JSON.parse(String(lector.result));
          if (!datos || !Array.isArray(datos.productos)) throw new Error('formato');
          estado = datos;
          estado.ajustes = Object.assign(estadoVacio().ajustes, estado.ajustes || {});
          estado.movimientos = estado.movimientos || [];
          estado.contactos = estado.contactos || [];
          estado.permisos = estado.permisos || [];
          guardar(); render(); cerrarForm();
          aviso('Copia cargada');
        } catch (err) { aviso('Ese archivo no sirve como copia'); }
      };
      lector.readAsText(archivo);
    });

    document.getElementById('a-borrar').addEventListener('click', function () {
      confirmar('¿Borrar todo?', 'Se borran productos, ventas, contactos y permisos de este teléfono.', 'Sí, borrar todo', function () {
        estado = estadoVacio();
        guardar(); render(); cerrarForm();
        aviso('Todo borrado');
      });
    });
  });
}

/* ---------------- descargas ---------------- */

function descargar(nombre, contenido, tipo) {
  const blob = new Blob([contenido], { type: tipo || 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

/* ---------------- datos de ejemplo ---------------- */

function cargarDemo() {
  const guardadas = estado.ajustes;
  estado = estadoVacio();
  estado.ajustes = guardadas;

  // nombre, presentación, principio activo, laboratorio, proveedor,
  // precio, costo, existencia, mínimo, días para vencer, lote, nota
  const datos = [
    ['Atamel 500 mg', '20 tabletas', 'Acetaminofén', 'Tecnoquímicas', 'Droguería La Fe', 1.80, 1.05, 24, 10, 260, 'AT-4471', ''],
    ['Atamel Forte 1 g', '20 tabletas', 'Acetaminofén', 'Tecnoquímicas', 'Droguería La Fe', 2.60, 1.60, 12, 8, 190, 'AT-5120', ''],
    ['Advil 400 mg', '10 cápsulas', 'Ibuprofeno', 'Pfizer', 'Distribuidora Mérida', 3.20, 2.00, 9, 6, 210, 'AD-3390', ''],
    ['Ibuprofeno 400 mg (genérico)', '20 tabletas', 'Ibuprofeno', 'La Sante', 'Droguería La Fe', 1.70, 0.95, 18, 8, 150, 'IB-7781', 'Genérico de Advil'],
    ['Amoxidal 500 mg', '12 cápsulas', 'Amoxicilina', 'Roemmers', 'Distribuidora Mérida', 5.40, 3.60, 7, 6, 120, 'AM-2204', ''],
    ['Amoxicilina 500 mg (genérico)', '12 cápsulas', 'Amoxicilina', 'Genven', 'Droguería La Fe', 3.90, 2.40, 14, 6, 140, 'AM-8830', 'Genérico de Amoxidal'],
    ['Clarityne 10 mg', '10 tabletas', 'Loratadina', 'Bayer', 'Distribuidora Mérida', 4.10, 2.70, 6, 5, 60, 'CL-1102', ''],
    ['Loratadina 10 mg (genérico)', '10 tabletas', 'Loratadina', 'La Sante', 'Droguería La Fe', 1.60, 0.85, 15, 6, 240, 'LO-6612', 'Genérico de Clarityne'],
    ['Losec 20 mg', '14 cápsulas', 'Omeprazol', 'AstraZeneca', 'Distribuidora Mérida', 6.80, 4.60, 4, 6, 40, 'LO-9043', ''],
    ['Omeprazol 20 mg (genérico)', '14 cápsulas', 'Omeprazol', 'La Sante', 'Droguería La Fe', 2.20, 1.25, 11, 8, 55, 'OM-3320', 'Genérico de Losec'],
    ['Cozaar 50 mg', '30 tabletas', 'Losartán potásico', 'MSD', 'Droguería Rubio', 9.20, 6.10, 3, 6, 210, 'CZ-5567', ''],
    ['Losartán 50 mg (genérico)', '30 tabletas', 'Losartán potásico', 'Genven', 'Droguería Rubio', 3.40, 2.00, 9, 10, 180, 'LS-7719', 'Genérico de Cozaar'],
    ['Renitec 10 mg', '30 tabletas', 'Enalapril', 'MSD', 'Droguería Rubio', 7.40, 4.90, 5, 4, 150, 'RN-2288', ''],
    ['Enalapril 10 mg (genérico)', '30 tabletas', 'Enalapril', 'La Sante', 'Droguería Rubio', 2.60, 1.55, 12, 5, 200, 'EN-4405', 'Genérico de Renitec'],
    ['Glucophage 850 mg', '30 tabletas', 'Metformina', 'Merck', 'Droguería Rubio', 6.20, 4.10, 8, 5, 300, 'GL-6610', ''],
    ['Metformina 850 mg (genérico)', '30 tabletas', 'Metformina', 'Genven', 'Droguería Rubio', 3.10, 1.90, 10, 6, 260, 'ME-9911', 'Genérico de Glucophage'],
    ['Ventolin inhalador 100 mcg', '1 inhalador', 'Salbutamol', 'GSK', 'Distribuidora Mérida', 7.90, 5.40, 2, 4, 90, 'VE-3321', ''],
    ['Voltaren Emulgel 1%', '60 g', 'Diclofenaco', 'Novartis', 'Distribuidora Mérida', 8.90, 6.00, 5, 3, 420, 'VO-1187', ''],
    ['Pedialyte 45 mEq', '500 ml', 'Sales de rehidratación', 'Abbott', 'Droguería La Fe', 3.80, 2.40, 1, 6, 25, 'PE-4432', ''],
    ['Cebion 500 mg', '30 tabletas', 'Ácido ascórbico', 'Merck', 'Droguería La Fe', 4.30, 2.80, 7, 4, 330, 'CE-8874', ''],
    ['Buscapina 10 mg', '20 grageas', 'Hioscina butilbromuro', 'Boehringer', 'Distribuidora Mérida', 5.60, 3.70, 6, 4, 240, 'BU-2210', ''],
    ['Tramadol 50 mg', '10 cápsulas', 'Tramadol', 'Genven', 'Droguería Rubio', 3.90, 2.30, 4, 4, 18, 'TR-6650', 'Controlado: anotar en el libro de recetas'],
    ['Insulina glargina 100 UI/ml', '1 lapicero', 'Insulina glargina', 'Sanofi', 'Distribuidora Mérida', 24.50, 18.00, 2, 2, 180, 'IN-7702', 'Mantener en nevera (2-8 °C)'],
    ['Alcohol etílico 70%', '500 ml', 'Alcohol', 'Casa del Médico', 'Droguería La Fe', 2.40, 1.30, 10, 4, 480, 'AL-5503', ''],
    ['Alcohol en gel 70%', '250 ml', 'Alcohol', 'Casa del Médico', 'Droguería La Fe', 2.10, 1.10, 12, 6, 380, 'AG-5511', ''],
    ['Gasas estériles 10x10', 'paquete x 10', 'Gasa estéril', 'Casa del Médico', 'Droguería La Fe', 1.60, 0.90, 18, 6, 520, 'GA-1120', ''],
    ['Curitas Band-Aid', 'caja x 20', 'Apósito adhesivo', 'Johnson & Johnson', 'Droguería La Fe', 1.35, 0.75, 20, 8, 600, 'CU-3345', ''],
    ['Jeringa 5 ml', 'unidad', 'Jeringa desechable', 'Becton Dickinson', 'Distribuidora Mérida', 0.45, 0.22, 40, 20, 700, 'JE-9912', ''],
    ['Guantes de examen', 'caja x 100', 'Guante de nitrilo', 'Casa del Médico', 'Distribuidora Mérida', 7.20, 5.00, 1, 3, 460, 'GU-6612', ''],
    ['Termómetro digital', 'unidad', 'Termómetro', 'Omron', 'Casa del Médico', 9.90, 7.20, 4, 2, 900, 'TE-2234', '']
  ];

  datos.forEach(function (d, i) {
    estado.productos.push({
      id: 'demo' + i,
      nombre: d[0], presentacion: d[1], principio: d[2], laboratorio: d[3], proveedor: d[4],
      precio: d[5], costo: d[6], stock: d[7], minimo: d[8],
      vence: sumarDias(d[9]), lote: d[10], nota: d[11],
      creado: Date.now() - 200 * 86400000
    });
  });

  // dos vencidos y uno por vencer muy pronto
  estado.productos[20].vence = sumarDias(-12);
  estado.productos[19].vence = sumarDias(-4);
  estado.productos[21].vence = sumarDias(9);

  function venta(indice, cantidad, haceDias, haceMinutos) {
    const p = estado.productos[indice];
    const ts = Date.now() - haceDias * 86400000 - (haceMinutos || 0) * 60000;
    estado.movimientos.push({ id: 'mv' + indice + '-' + haceDias + '-' + (haceMinutos || 0), tipo: 'salida', prodId: p.id, cantidad: cantidad, precio: p.precio, ts: ts });
  }

  venta(0, 2, 0, 35);
  venta(2, 1, 0, 95);
  venta(7, 1, 0, 150);
  venta(26, 3, 0, 210);
  venta(24, 2, 0, 265);
  venta(0, 1, 0, 320);
  venta(4, 1, 0, 380);
  venta(3, 2, 1, 60);
  venta(6, 1, 2, 120);
  venta(10, 1, 3, 45);
  venta(12, 1, 4, 80);
  venta(17, 1, 6, 30);
  venta(15, 2, 9, 25);
  venta(25, 3, 12, 15);
  venta(1, 1, 18, 40);
  venta(13, 1, 30, 20);
  venta(22, 1, 45, 10);

  estado.movimientos.push({ id: 'ent1', tipo: 'entrada', prodId: 'demo0', cantidad: 30, precio: 1.05, ts: Date.now() - 6 * 86400000 });
  estado.movimientos.push({ id: 'ent2', tipo: 'entrada', prodId: 'demo5', cantidad: 12, precio: 2.40, ts: Date.now() - 4 * 86400000 });
  estado.movimientos.push({ id: 'aj1', tipo: 'ajuste', prodId: 'demo26', cantidad: -2, precio: 1.60, nota: 'toma física', ts: Date.now() - 2 * 86400000 });
  estado.movimientos.push({ id: 'baja1', tipo: 'baja', prodId: 'demo20', cantidad: 3, precio: 5.60, nota: 'vencido', ts: Date.now() - 5 * 86400000 });

  estado.personas = [
    { id: 'pe0', nombre: 'Lcda. Carmen Rangel', cargo: 'Farmacéutico regente', responsabilidad: 'Dirección técnica, recetas y control de vencimientos', telefono: '0414-0000000' },
    { id: 'pe1', nombre: 'José Gregorio Méndez', cargo: 'Auxiliar de farmacia', responsabilidad: 'Mostrador y reposición de estantería', telefono: '0416-0000000' },
    { id: 'pe2', nombre: 'Yeraldine Contreras', cargo: 'Auxiliar de farmacia', responsabilidad: 'Pedidos a droguerías y cadena de frío', telefono: '0424-0000000' },
    { id: 'pe3', nombre: 'Luis Peñaloza', cargo: 'Cajero', responsabilidad: 'Caja y reporte del día', telefono: '0412-0000000' }
  ];

  estado.turnos = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const iso = hoyISO(d);
    estado.turnos.push({ id: 'tu-m' + i, fecha: iso, turno: 'manana', personaId: 'pe' + (i % 3) });
    estado.turnos.push({ id: 'tu-t' + i, fecha: iso, turno: 'tarde', personaId: 'pe' + ((i + 1) % 3) });
    if (i % 2 === 0) estado.turnos.push({ id: 'tu-n' + i, fecha: iso, turno: 'noche', personaId: 'pe3' });
    estado.turnos.push({ id: 'tu-g' + i, fecha: iso, turno: 'guardia', personaId: 'pe' + ((i + 2) % 3) });
  }

  estado.contactos = [
    { id: 'ct1', nombre: 'Dra. Yajaira Pérez', tipo: 'medico', detalle: 'Medicina general', telefono: '0414-0000000', nota: 'Consultorio al lado de la farmacia' },
    { id: 'ct2', nombre: 'Dr. Ramón Uzcátegui', tipo: 'medico', detalle: 'Cardiología', telefono: '0416-0000000', nota: 'Formula Cozaar y Renitec' },
    { id: 'ct3', nombre: 'Lcda. Marisol Chacón', tipo: 'medico', detalle: 'Nutrición', telefono: '0424-0000000', nota: 'Pide fórmulas y suplementos' },
    { id: 'ct4', nombre: 'Jesús Rangel', tipo: 'visitador', detalle: 'Roemmers', telefono: '0412-0000000', nota: 'Visita los martes' },
    { id: 'ct5', nombre: 'Andreína Gómez', tipo: 'visitador', detalle: 'Genven', telefono: '0414-0000000', nota: 'Deja pedidos los jueves' },
    { id: 'ct6', nombre: 'Droguería La Fe', tipo: 'drogueria', detalle: 'Rubio, Táchira', telefono: '0276-0000000', nota: 'Pedidos hasta las 4 de la tarde' },
    { id: 'ct7', nombre: 'Distribuidora Mérida', tipo: 'drogueria', detalle: 'Mérida', telefono: '0274-0000000', nota: 'Despacha en 48 horas' },
    { id: 'ct8', nombre: 'Droguería Rubio', tipo: 'drogueria', detalle: 'Rubio', telefono: '0276-0000000', nota: '' }
  ];

  estado.permisos = PERMISOS_BASE.map(function (p, i) {
    const fechas = [40, '', 300, 120, 25, 90];
    return { id: 'pm' + i, nombre: p.nombre, ente: p.ente, detalle: p.detalle, vence: fechas[i] === '' ? '' : sumarDias(fechas[i]), aviso: 45 };
  });

  guardar();
}

/* ---------------- arranque ---------------- */

function iniciar() {
  document.body.dataset.vista = 'vender';
  render();

  document.querySelectorAll('.pestana').forEach(function (b) {
    b.addEventListener('click', function () { irA(b.dataset.vista); });
  });

  const buscarVenta = document.getElementById('buscar-venta');
  if (buscarVenta) buscarVenta.addEventListener('input', renderVender);

  const buscarInv = document.getElementById('buscar-inv');
  if (buscarInv) buscarInv.addEventListener('input', renderInventario);

  const nuevoProd = document.getElementById('btn-nuevo-prod');
  if (nuevoProd) nuevoProd.addEventListener('click', function () { abrirFormProducto(null); });

  const toma = document.getElementById('btn-toma');
  if (toma) toma.addEventListener('click', abrirTomaFisica);

  const nuevoContacto = document.getElementById('btn-nuevo-contacto');
  if (nuevoContacto) nuevoContacto.addEventListener('click', function () { abrirFormContacto(null); });

  const ajustes = document.getElementById('btn-ajustes');
  if (ajustes) ajustes.addEventListener('click', abrirAjustes);

  const segmento = document.getElementById('segmento-reporte');
  if (segmento) {
    segmento.querySelectorAll('[data-periodo]').forEach(function (b) {
      b.addEventListener('click', function () {
        periodoReporte = b.dataset.periodo;
        segmento.querySelectorAll('[data-periodo]').forEach(function (x) { x.classList.toggle('activo', x === b); });
        renderReporte();
      });
    });
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && dialogo.open) cerrarForm();
  });

  setInterval(function () {
    if (!dialogo.open) {
      const n = new Date();
      document.getElementById('fecha-hoy').textContent = mayus(DIAS[n.getDay()]) + ', ' + n.getDate() + ' de ' + MESES[n.getMonth()];
    }
  }, 60000);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }
}

document.addEventListener('DOMContentLoaded', iniciar);

/* ---------------- turnos y guardias ---------------- */

const TURNOS = [
  { k: 'manana', t: 'Mañana', h: '7:00 a. m. – 1:00 p. m.' },
  { k: 'tarde', t: 'Tarde', h: '1:00 p. m. – 7:00 p. m.' },
  { k: 'noche', t: 'Noche', h: '7:00 p. m. – 7:00 a. m.' },
  { k: 'guardia', t: 'Guardia', h: 'Fuera de horario y emergencias' }
];

function persona(id) {
  return (estado.personas || []).find(function (p) { return p.id === id; }) || null;
}

function asignados(fecha, turno) {
  return (estado.turnos || [])
    .filter(function (t) { return t.fecha === fecha && t.turno === turno; })
    .map(function (t) { return persona(t.personaId); })
    .filter(Boolean);
}

function nombreCorto(nombre) {
  const partes = String(nombre || '').trim().split(/\s+/);
  if (partes.length <= 2) return partes.join(' ');
  return partes.slice(-2).join(' ');
}

function renderTurnos() {
  const caja = document.getElementById('turnos');
  if (!caja) return;
  const hoy = hoyISO();
  const n = new Date();

  let html = '';
  html += '<div class="tarjeta turno-hoy">' +
    '<div class="hero-sup"><span class="hero-et">Hoy</span><span class="hero-et" style="opacity:.65">' + esc(mayus(DIAS[n.getDay()]) + ' ' + n.getDate() + ' de ' + MESES[n.getMonth()]) + '</span></div>';

  TURNOS.forEach(function (t) {
    const gente = asignados(hoy, t.k);
    const esGuardia = t.k === 'guardia';
    html += '<div class="turno-fila' + (esGuardia ? ' guardia' : '') + '">' +
      '<span class="turno-tag">' + t.t + '</span>' +
      '<span class="turno-nombres">' +
        (gente.length
          ? gente.map(function (p) {
              return '<span class="quien">' + esc(p.nombre) + '</span>' +
                (p.responsabilidad ? '<span class="resp">' + esc(p.responsabilidad) + '</span>' : '');
            }).join('')
          : '<span class="turno-vacio">sin asignar</span>') +
        '<span class="turno-hora">' + esc(t.h) + '</span>' +
      '</span>' +
      (esGuardia && gente.length && gente[0].telefono
        ? '<button class="boton boton-dorado boton-pequeno" data-avisar="' + gente[0].id + '">Avisar</button>'
        : '') +
    '</div>';
  });
  html += '</div>';

  html += '<div class="fila-titulo"><h2 class="rotulo" style="font-size:19px">La semana</h2>' +
    '<span class="cuenta" style="color:var(--tenue);font-size:14px">7 días</span></div>';

  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const iso = hoyISO(d);
    const chips = TURNOS.map(function (t) {
      const gente = asignados(iso, t.k);
      if (!gente.length) return '';
      return '<span class="dia-chip' + (t.k === 'guardia' ? ' guardia' : '') + '">' + t.t + ': <b>' +
        gente.map(function (p) { return esc(nombreCorto(p.nombre)); }).join(', ') + '</b></span>';
    }).join('');
    html += '<div class="tarjeta dia" style="--i:' + i + '">' +
      '<div class="dia-cabeza">' +
        '<div><span class="dia-nombre">' + (i === 0 ? 'Hoy' : mayus(DIAS[d.getDay()])) + '</span>' +
        '<span class="dia-fecha">' + d.getDate() + ' de ' + MESES[d.getMonth()] + '</span></div>' +
        '<button class="boton boton-suave boton-pequeno" data-dia="' + iso + '">Editar</button>' +
      '</div>' +
      '<div class="dia-chips">' + (chips || '<span class="dia-chip">sin turnos asignados</span>') + '</div>' +
    '</div>';
  }

  html += '<div class="fila-titulo"><h2 class="rotulo" style="font-size:19px">El equipo</h2>' +
    '<button class="boton boton-suave boton-pequeno" id="btn-nueva-persona">Agregar</button></div>';

  if (!(estado.personas || []).length) {
    html += '<p class="vacio">Agrega a la gente de la farmacia para armar los turnos.</p>';
  } else {
    html += estado.personas.map(function (p) {
      return '<article class="contacto">' +
        '<div class="contacto-cabeza">' +
          '<div>' +
            '<button type="button" class="prod-nombre" data-persona="' + p.id + '">' + esc(p.nombre) + '</button>' +
            '<p class="prod-pres">' + esc(p.cargo || '') + '</p>' +
          '</div>' +
          '<span class="medallon">' + esc(iniciales(p.nombre)) + '</span>' +
        '</div>' +
        (p.responsabilidad ? '<p class="persona-resp">' + esc(p.responsabilidad) + '</p>' : '') +
        (p.telefono ? '<p class="contacto-tel">' + esc(p.telefono) + '</p>' : '') +
        '<div class="contacto-acciones">' +
          (p.telefono ? '<a class="boton boton-suave" href="tel:' + esc(soloDigitos(p.telefono)) + '">Llamar</a>' : '') +
          (p.telefono ? '<a class="boton boton-suave" href="' + esc(enlaceWhatsApp(p.telefono, '')) + '" target="_blank" rel="noopener">WhatsApp</a>' : '') +
        '</div>' +
      '</article>';
    }).join('');
  }

  caja.innerHTML = html;

  caja.querySelectorAll('[data-avisar]').forEach(function (b) {
    b.addEventListener('click', function () { avisarGuardia(b.dataset.avisar); });
  });
  caja.querySelectorAll('[data-dia]').forEach(function (b) {
    b.addEventListener('click', function () { abrirDia(b.dataset.dia); });
  });
  caja.querySelectorAll('[data-persona]').forEach(function (b) {
    b.addEventListener('click', function () { abrirFormPersona(b.dataset.persona); });
  });
  const nueva = document.getElementById('btn-nueva-persona');
  if (nueva) nueva.addEventListener('click', function () { abrirFormPersona(null); });
}

function avisarGuardia(personaId) {
  const p = persona(personaId);
  if (!p || !p.telefono) { aviso('Ese contacto no tiene teléfono'); return; }
  const texto = 'Hola ' + p.nombre + ', hoy ' + fechaLarga(hoyISO()) + ' estás de guardia en ' +
    (estado.ajustes.farmacia || 'la farmacia') + '. ' + (p.responsabilidad || '') +
    ' Cualquier cosa, avísame.';
  window.open(enlaceWhatsApp(p.telefono, texto), '_blank');
}

function abrirDia(iso) {
  if (!(estado.personas || []).length) {
    aviso('Primero agrega al equipo');
    return;
  }
  const d = aFecha(iso);
  const opciones = function (turno) {
    const actual = (estado.turnos || []).find(function (t) { return t.fecha === iso && t.turno === turno; });
    return '<option value="">— sin asignar —</option>' +
      estado.personas.map(function (p) {
        return '<option value="' + p.id + '"' + (actual && actual.personaId === p.id ? ' selected' : '') + '>' + esc(p.nombre) + '</option>';
      }).join('');
  };

  const html =
    '<div class="form">' +
      '<h2>' + esc(mayus(DIAS[d.getDay()]) + ' ' + d.getDate() + ' de ' + MESES[d.getMonth()]) + '</h2>' +
      '<p class="sub">Quién trabaja cada turno y quién queda de guardia.</p>' +
      TURNOS.map(function (t) {
        return '<div class="campo"><label for="d-' + t.k + '">' + t.t + ' · ' + esc(t.h) + '</label>' +
          '<select id="d-' + t.k + '">' + opciones(t.k) + '</select></div>';
      }).join('') +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="d-guardar">Guardar turnos</button>' +
        '<button type="button" class="boton boton-linea" id="d-cerrar">Cancelar</button>' +
      '</div>' +
    '</div>';

  abrirForm(html, function () {
    document.getElementById('d-cerrar').addEventListener('click', cerrarForm);
    document.getElementById('d-guardar').addEventListener('click', function () {
      estado.turnos = (estado.turnos || []).filter(function (t) { return t.fecha !== iso; });
      TURNOS.forEach(function (t) {
        const id = document.getElementById('d-' + t.k).value;
        if (id) estado.turnos.push({ id: uid(), fecha: iso, turno: t.k, personaId: id });
      });
      guardar(); render(); cerrarForm();
      aviso('Turnos guardados');
    });
  });
}

function abrirFormPersona(id) {
  const p = id ? persona(id) : null;
  const cargos = ['Farmacéutico regente', 'Farmacéutico', 'Auxiliar de farmacia', 'Cajero', 'Vigilante', 'Otro'];
  const html =
    '<div class="form">' +
      '<h2>' + (p ? 'Editar persona' : 'Nueva persona') + '</h2>' +
      '<p class="sub">Quién es y de qué responde en la farmacia.</p>' +
      '<div id="error-persona"></div>' +
      '<div class="campo"><label for="q-nombre">Nombre</label>' +
        '<input id="q-nombre" type="text" autocomplete="off" value="' + esc(p ? p.nombre : '') + '" placeholder="Lcda. Carmen Rangel"></div>' +
      '<div class="campo"><label for="q-cargo">Cargo</label>' +
        '<select id="q-cargo">' + cargos.map(function (c) {
          return '<option value="' + esc(c) + '"' + (p && p.cargo === c ? ' selected' : '') + '>' + esc(c) + '</option>';
        }).join('') + '</select></div>' +
      '<div class="campo"><label for="q-resp">Responsabilidad</label>' +
        '<input id="q-resp" type="text" autocomplete="off" value="' + esc(p ? (p.responsabilidad || '') : '') + '" placeholder="Control de vencimientos y pedidos"></div>' +
      '<div class="campo"><label for="q-tel">Teléfono</label>' +
        '<input id="q-tel" type="tel" inputmode="tel" autocomplete="off" value="' + esc(p ? (p.telefono || '') : '') + '" placeholder="0414-1234567"></div>' +
      '<div class="form-acciones">' +
        '<button type="button" class="boton boton-dorado" id="q-guardar">Guardar</button>' +
        '<button type="button" class="boton boton-linea" id="q-cerrar">Cancelar</button>' +
        (p ? '<button type="button" class="boton boton-peligro" id="q-borrar">Borrar del equipo</button>' : '') +
      '</div>' +
    '</div>';

  abrirForm(html, function () {
    document.getElementById('q-cerrar').addEventListener('click', cerrarForm);
    if (p) {
      document.getElementById('q-borrar').addEventListener('click', function () {
        confirmar('¿Sacar a ' + p.nombre + ' del equipo?', 'Se borran también sus turnos asignados.', 'Sí, sacar', function () {
          estado.personas = estado.personas.filter(function (x) { return x.id !== p.id; });
          estado.turnos = (estado.turnos || []).filter(function (t) { return t.personaId !== p.id; });
          guardar(); render(); aviso('Sacado del equipo');
        });
      });
    }
    document.getElementById('q-guardar').addEventListener('click', function () {
      const nombre = document.getElementById('q-nombre').value.trim();
      if (!nombre) {
        document.getElementById('error-persona').innerHTML = '<p class="error">Escribe el nombre.</p>';
        document.getElementById('q-nombre').focus();
        return;
      }
      const datos = {
        nombre: nombre,
        cargo: document.getElementById('q-cargo').value,
        responsabilidad: document.getElementById('q-resp').value.trim(),
        telefono: document.getElementById('q-tel').value.trim()
      };
      estado.personas = estado.personas || [];
      if (p) Object.assign(p, datos);
      else { datos.id = uid(); estado.personas.push(datos); }
      guardar(); render(); cerrarForm();
      aviso(p ? 'Guardado' : 'Agregado: ' + datos.nombre);
    });
  });
}
