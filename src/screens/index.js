// Pantallas de la app. Datos ya está hecha; el resto son marcadores que se rellenan al avanzar el plan.
import { renderDatos, actDatos } from './datos.js';
import { renderGastos, actGastos } from './gastos.js';
import { renderClasificar, actClasificar } from './clasificar.js';
import { renderPresupuesto, actPresupuesto } from './presupuesto.js';
import { renderCategorias, actCategorias } from './categorias.js';
import { renderImportados, actImportados } from './importados.js';
import { renderCartera, renderPosiciones, renderPosicion, actCartera, actPosicion } from './cartera.js';
import { renderPrecios } from './precios.js';
import { renderFuentes } from './fuentes.js';
import { renderResumen, actResumen } from './resumen.js';
import { renderMeta, actMeta } from './meta.js';
import { renderAhorro, actAhorro } from './ahorro.js';
import { renderIngresos, actIngresos } from './ingresos.js';
import { renderObjetivo, actObjetivo } from './objetivo.js';
import { renderMovimientos, actMovimientos } from './movimientos.js';
const pending = (text) => `<div class="card"><p>Pantalla en construcción.</p><p class="note">*${text}</p></div>`;

export const SCREENS = [
  { id: 'resumen', label: 'Resumen', title: 'Resumen', icon: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>', render: (ctx) => (ctx ? renderResumen(ctx) : pending('patrimonio, ingresos, gasto, ahorrado e invertido del mes')), act: actResumen },
  { id: 'ingresos', label: 'Ingresos', title: 'Ingresos', icon: '<path d="M12 4v11"/><path d="M7 11l5 5 5-5"/><path d="M5 20h14"/>', render: (ctx) => {
    if (!ctx) return pending('nómina y reembolsos por categoría');
    return { objetivo: renderObjetivo, movimientos: renderMovimientos }[ctx.route.sub]?.(ctx) || renderIngresos(ctx);
  },
  act: (name, el, ctx) => ({ objetivo: actObjetivo, movimientos: actMovimientos }[ctx.route.sub] || actIngresos)(name, el, ctx) },
  { id: 'gastos', label: 'Gastos', title: 'Gastos', icon: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/>', render: (ctx) => {
    if (!ctx) return pending('anillos por categoría frente al presupuesto');
    return { clasificar: renderClasificar, presupuesto: renderPresupuesto, movimientos: renderMovimientos }[ctx.route.sub]?.(ctx) || renderGastos(ctx);
  },
  act: (name, el, ctx) => ({ clasificar: actClasificar, presupuesto: actPresupuesto, movimientos: actMovimientos }[ctx.route.sub] || actGastos)(name, el, ctx) },
  { id: 'ahorro', label: 'Ahorro', title: 'Ahorro', icon: '<circle cx="12" cy="12" r="8"/><path d="M12 8v8"/><path d="M9.5 10.5h4a1.5 1.5 0 010 3h-3"/>', render: (ctx) => (ctx ? renderAhorro(ctx) : pending('saldo de la cuenta remunerada y cuadre de cuentas')),
  act: actAhorro },
  { id: 'cartera', label: 'Cartera', title: 'Cartera', icon: '<path d="M12 3v9h9"/><circle cx="12" cy="12" r="9"/>', render: (ctx) => (ctx ? ({ posiciones: renderPosiciones, posicion: renderPosicion }[ctx.route.sub] || renderCartera)(ctx) : pending('posiciones, rentabilidad y peso frente al objetivo')),
  act: (name, el, ctx) => (ctx.route.sub === 'posicion' ? actPosicion : actCartera)(name, el, ctx) },
    { id: 'meta', label: 'Meta', title: 'Independencia', icon: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>', render: (ctx) => (ctx ? renderMeta(ctx) : pending('fecha de independencia, escenarios Real y Prueba, capital necesario y tasa de retiro segura')), act: actMeta },
  { id: 'datos', label: 'Datos', title: 'Datos', icon: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M5 20h14"/>', render: (ctx) => (ctx ? (ctx.route.sub === 'categorias' ? renderCategorias(ctx) : ctx.route.sub === 'movimientos' ? renderImportados(ctx) : ctx.route.sub === 'precios' ? renderPrecios(ctx) : ctx.route.sub === 'fuentes' ? renderFuentes(ctx) : renderDatos(ctx)) : pending('importar CSV, copia de seguridad y ajustes')),
  act: (name, el, ctx) => (ctx.route.sub === 'categorias' ? actCategorias(name, el, ctx) : ctx.route.sub === 'movimientos' ? actImportados(name, el, ctx) : ctx.route.sub ? false : actDatos(name, el, ctx)) }
];
