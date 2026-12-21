import React from 'react';
import { Download, Printer } from 'lucide-react';

const COMPONENTES_DESPIECE: string[] = [
  'Zapatas antideslizantes.',
  'Topes.',
  'Peldaños.',
  'Perfiles o largueros.',
  'Eje de guías.',
  'Polea.',
  'Cuerda de elevación segundo cuerpo.',
  'Pie de amigos.',
  'Ganchos de aseguramiento.',
  'Ganchos bastones.',
  'Soporte de zapatas.',
  'Segunda sección.',
  'Binchas.',
  'Cuerda de aseguramiento, vientos.',
];

const TABLA_CAPACIDADES = [
  { tipo: 'Especial', codigo: 'IAA', capacidad: '375 Libras', uso: 'Fuerte' },
  { tipo: 'Extrapesado', codigo: 'I-A', capacidad: '300 Libras', uso: 'Industrial' },
  { tipo: 'Pesado', codigo: 'I', capacidad: '250 Libras', uso: 'Industrial' },
  { tipo: 'Mediano', codigo: 'II', capacidad: '225 Libras', uso: 'Comercial' },
  { tipo: 'Ligero', codigo: 'III', capacidad: '200 Libras', uso: 'Unidad familiar' },
];

const MEDIDAS_MONTAJE: string[] = [
  'Realizar el transporte por mínimo dos personas.',
  'Lea y siga las instrucciones de seguridad especificadas por el fabricante.',
  'Realizar inspecciones de seguridad.',
  'No coloque la escalera cerca a puertas o áreas de entrada y salida de peatones.',
  'Solo personal autorizado para TA estará autorizado para instalar, asegurar y dar uso al sistema de acceso.',
  'Realizar instalación de los vientos, asegure la escalera sobre una superficie firme.',
  'Situar la escalera en áreas firmes, estables, terrenos nivelados.',
  'Realice el izaje de la escalera, posicione y en compañía de un segundo colaborador posicione la escalera sobre el área a trabajar.',
  'Elevar la segunda sección en uso de cuerda de apoyo, asegure su desplazamiento soportando los ganchos de seguridad sobre los peldaños, pase un peldaño a la vez.',
  'Verificar que las zapatas estén niveladas y posicionadas.',
  'Utilizar niveladores para corregir superficies desniveladas.',
  'Colocar en un ángulo correcto de inclinación 4 a 1 (75°).',
  'En superficies duras, utilizar las partes blandas de las zapatas de la escalera (zapatas antideslizantes).',
  'En superficies blandas, utilizar las partes metálicas de las zapatas de las escaleras y asegurarse de que queden enterradas, posicionadas.',
  'Asegurar que la escalera quede con una longitud mínima de 1 m por encima de la parte superior del descanso o punto de acceso.',
  'No apoye la escalera en cajas, barriles o sobre estructuras inestables.',
  'No apoye la escalera en andamios o plataformas.',
  'No realice actividades si la escalera presenta afectaciones, golpes, pérdida de ajuste o condiciones que pongan en riesgo el colaborador y la actividad.',
];

const MEDIDAS_USO: string[] = [
  'Mantener mínimo 3 puntos de agarre (dos pies y una mano o dos manos y un pie).',
  'El sistema de acceso, escalera de extensión deberá disponer de línea de vida y freno para realizar el ascenso y descenso.',
  'La escalera debe estar apoyada sobre los dos largueros.',
  'El ascenso y descenso deberá ser realizado posicionándose de frente a la escalera.',
  'Mantener el cuerpo centrado entre los largueros laterales; sobre el punto donde se realizará el trabajo realice posicionamiento y no se extienda más allá de su alcance, por lo que puede perder el centro de gravedad de la escalera y generar pérdida de estabilidad del sistema de acceso.',
  'Para subir a techos o cubiertas no pase por encima de la escalera, salga del sistema de acceso por el costado.',
  'Realice ascenso o descenso lentamente y sin hacer movimientos que afecten la estabilidad de la escalera.',
  'Al realizar traslado de la escalera, primero baje, inspeccione el área y realice descenso de la sección volante.',
  'Mantenga los dedos alejados de las partes móviles.',
  'Nunca mueva la escalera mientras está en uso.',
  'Nunca ascienda o baje más de un travesaño a la vez.',
  'Use calzado apropiado para ascender por la escalera.',
  'El modo de uso de la escalera deberá ser realizado atendiendo los lineamientos del fabricante.',
];

const MEDIDAS_DESMONTAJE: string[] = [
  'Verificar que no haya personal cerca al área de trabajo.',
  'Realizar desaseguramiento de los vientos.',
  'Realizar descenso gradual de la sección volante haciendo uso de la cuerda.',
];

const CONDICIONES_MANTENIMIENTO: string[] = [
  'Realizar inspecciones periódicas.',
  'Realizar limpieza de la escalera con un paño húmedo, para eliminar materiales que la hayan ensuciado y que puedan perjudicar su agarre y adherencia.',
  'Almacenar siempre garantizando protección de bordes filosos al sistema de acceso.',
  'Almacenar siempre en lugares secos, alejados de sustancias corrosivas.',
];

const RECOMENDACIONES_SEGURIDAD: string[] = [
  'Tener trazabilidad de las escaleras (certificaciones, fichas técnicas, inspecciones, mantenimientos, etc.).',
  'Se debe realizar una inspección pre-uso por parte de los trabajadores autorizados y el ayudante de seguridad.',
  'Se debe realizar una inspección periódica por parte del coordinador de trabajo en alturas como parte de la implementación del sistema de gestión de seguridad y salud en el trabajo.',
  'Se debe realizar una inspección y certificación anual de las escaleras y equipos que los componen por parte de una persona calificada o avalada por el fabricante.',
  'Usar con líneas de vida, conectores y equipos compatibles y certificados.',
  'Las líneas de vida en cuerda no deben tener nudos en el extremo de su anclaje.',
];

export const EspecificacionesTecnicasEscalera: React.FC = () => {
  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs no-print">
        <div>
          <h2 className="text-base font-black text-[#0A2958]">
            Especificaciones técnicas de sistemas de acceso para trabajo en alturas
          </h2>
          <p className="text-xs text-slate-500">
            Ficha de referencia técnica oficial — Escalera de extensión dieléctrica (Versión 1 · jun-22).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir</span>
          </button>
          <a
            href="/assets/aistudio/Especificaciones_T_cnicas_4c7d978d.pdf"
            download="Especificaciones_Tecnicas_Escaleras.pdf"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#008C56] hover:bg-[#007346] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Descargar PDF original</span>
          </a>
        </div>
      </div>

      {/* Document Sheet */}
      <article className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden text-slate-800">
        {/* Document Header */}
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-slate-400">
          <div className="md:col-span-3 flex items-center justify-center p-4 bg-white md:border-r border-b md:border-b-0 border-slate-400">
            <img
              src="/assets/alturas/ght_logo.png"
              alt="GHT Growers Hub Trading"
              className="h-14 w-auto object-contain"
            />
          </div>
          <div className="md:col-span-7 flex flex-col justify-center px-5 py-3 md:border-r border-b md:border-b-0 border-slate-400">
            <p className="text-xs font-semibold text-slate-700 uppercase">
              Gestiones y Representaciones Chía S.A.S
            </p>
            <h3 className="text-sm sm:text-base font-black text-slate-900 uppercase leading-snug mt-0.5">
              Especificaciones técnicas de sistemas de acceso para trabajo en alturas
            </h3>
          </div>
          <div className="md:col-span-2 grid grid-rows-3 text-[11px] font-semibold text-center text-slate-700">
            <div className="flex items-center justify-center px-2 py-1.5 border-b border-slate-400">
              Versión 1
            </div>
            <div className="flex items-center justify-center px-2 py-1.5 border-b border-slate-400">
              jun-22
            </div>
            <div className="flex items-center justify-center px-2 py-1.5">
              Página 1 de 1
            </div>
          </div>
        </div>

        {/* Sections 1 & 2 with Dimensions Diagram */}
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-slate-400">
          <div className="md:col-span-3 flex items-center justify-center p-3 bg-white md:border-r border-b md:border-b-0 border-slate-400">
            <img
              src="/assets/alturas/escalera_dimensiones.jpg"
              alt="Dimensiones generales y dimensiones en uso de escalera de extensión"
              className="max-h-56 w-auto object-contain"
            />
          </div>

          <div className="md:col-span-9 grid grid-cols-1 md:grid-cols-12">
            {/* 1. Nombre del sistema */}
            <div className="md:col-span-4 flex flex-col md:border-r border-b md:border-b-0 border-slate-400">
              <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
                1. Nombre del sistema de acceso
              </div>
              <div className="flex-1 flex items-center justify-center p-4 text-center text-sm font-black text-slate-900 uppercase">
                Escalera de extensión dieléctrica
              </div>
            </div>

            {/* 2. Normas aplicables */}
            <div className="md:col-span-8 flex flex-col">
              <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
                2. Normas aplicables (técnicas - legislación)
              </div>
              <ul className="p-4 space-y-1 text-xs leading-relaxed">
                <li>
                  <strong>Resolución 4272 de 2021:</strong> Requisitos mínimos para trabajo en alturas.
                </li>
                <li>
                  <strong>ANSI-ASC A14.5-2017:</strong> Norma de fabricación para escaleras.
                </li>
                <li>
                  <strong>OSHA 1910.30:</strong> Requisitos de entrenamiento.
                </li>
                <li>
                  <strong>OSHA 1910.30 (b) (1):</strong> Riesgos del equipo.
                </li>
                <li>
                  <strong>NTP 239:</strong> Escaleras manuales.
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Sections 3 & 4 */}
        <div className="grid grid-cols-1 md:grid-cols-12 border-b border-slate-400">
          <div className="md:col-span-5 flex flex-col md:border-r border-b md:border-b-0 border-slate-400">
            <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
              3. Tipo de trabajo para el que puede usarse
            </div>
            <ul className="p-4 space-y-1 text-xs list-disc list-inside">
              <li>Ascenso a cubiertas, tejados.</li>
              <li>Sistema de acceso para invernaderos.</li>
              <li>Ascenso a postes.</li>
            </ul>
          </div>

          <div className="md:col-span-7 flex flex-col">
            <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
              4. Peligros asociados
            </div>
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <ul className="space-y-1 list-disc list-inside">
                <li>Locativo, caídas a nivel.</li>
                <li>Trabajo en alturas.</li>
              </ul>
              <ul className="space-y-1 list-disc list-inside">
                <li>Mecánico.</li>
                <li>Biomecánico.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Section 5: Especificaciones técnicas */}
        <section className="border-b border-slate-400">
          <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
            5. Especificaciones técnicas
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-5 flex flex-col md:border-r border-b md:border-b-0 border-slate-400">
              <div className="bg-slate-100 text-slate-900 font-bold text-[11px] uppercase text-center px-3 py-2 border-b border-slate-300">
                Partes o componentes del sistema de acceso
              </div>
              <ol className="p-4 sm:p-5 space-y-1.5 text-xs list-decimal list-inside marker:font-bold marker:text-[#008C56]">
                {COMPONENTES_DESPIECE.map((parte) => (
                  <li key={parte}>{parte}</li>
                ))}
              </ol>
            </div>

            <div className="md:col-span-7 flex flex-col">
              <div className="bg-slate-100 text-slate-900 font-bold text-[11px] uppercase text-center px-3 py-2 border-b border-slate-300">
                Foto del despiece
              </div>
              <div className="flex-1 flex items-center justify-center p-4 bg-white">
                <img
                  src="/assets/alturas/escalera_despiece.jpg"
                  alt="Foto del despiece numerado de la escalera de extensión (1 a 14)"
                  className="max-h-[420px] w-auto object-contain"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Section 6: Clasificación */}
        <section className="border-b border-slate-400">
          <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
            6. Clasificación
          </div>
          <div className="px-4 py-2 text-xs text-center text-slate-700 border-b border-slate-300 bg-slate-50">
            Las escaleras se clasifican en <strong>fijas</strong> y <strong>portátiles</strong> según la posibilidad que se tiene de realizar su traslado.
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-900 font-bold uppercase text-[11px] border-b border-slate-300">
                  <th className="p-2.5 text-center border-r border-slate-300 w-1/4">
                    Tipos según posibilidad de traslado
                  </th>
                  <th className="p-2.5 text-center border-r border-slate-300 w-5/12">
                    Características
                  </th>
                  <th className="p-2.5 text-center w-1/3">Imagen</th>
                </tr>
              </thead>
              <tbody>
                {/* Fijas */}
                <tr className="border-b border-slate-300">
                  <td className="p-4 text-center font-black uppercase border-r border-slate-300 align-middle">
                    Fijas
                  </td>
                  <td className="p-4 border-r border-slate-300 align-middle leading-relaxed">
                    También llamadas de acceso vertical, escaleras a pared o escaleras de gato; son medios de acceso permanente a maquinaria o instalaciones.
                  </td>
                  <td className="p-3 text-center align-middle bg-white">
                    <img
                      src="/assets/alturas/escalera_fija.jpg"
                      alt="Escalera fija de acceso vertical con jaula"
                      className="h-44 w-auto mx-auto object-contain"
                    />
                  </td>
                </tr>

                {/* Portátiles - Tijera */}
                <tr className="border-b border-slate-300">
                  <td
                    rowSpan={2}
                    className="p-4 text-center border-r border-slate-300 align-middle"
                  >
                    <p className="font-black uppercase mb-2">Portátiles</p>
                    <p className="text-[11px] text-slate-700 leading-relaxed">
                      Las escaleras portátiles son aquellas que pueden ser movidas o transportadas y están compuestas de largueros laterales conectados por escalones, peldaños, ménsulas o listones colocados a intervalos predeterminados. Se clasifican en tijera y de extensión.
                    </p>
                  </td>
                  <td className="p-4 border-r border-slate-300 align-middle">
                    <p className="font-bold text-slate-900 mb-1">Tijera</p>
                    <p className="text-[11px] text-slate-700 mb-1">
                      Pueden ser usadas en labores como:
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                      <li>Mantenimiento de cuartos fríos.</li>
                      <li>Cambio de luminarias.</li>
                      <li>Poda de árboles y cercas vivas.</li>
                    </ul>
                  </td>
                  <td className="p-3 text-center align-middle bg-white">
                    <img
                      src="/assets/alturas/escalera_tijera.png"
                      alt="Escalera portátil tipo tijera dieléctrica"
                      className="h-40 w-auto mx-auto object-contain"
                    />
                  </td>
                </tr>

                {/* Portátiles - Extensión */}
                <tr>
                  <td className="p-4 border-r border-slate-300 align-middle">
                    <p className="font-bold text-slate-900 mb-1">Extensión</p>
                    <p className="text-[11px] text-slate-700 mb-1">
                      Pueden ser usadas en labores como:
                    </p>
                    <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                      <li>Mantenimiento de cuartos fríos.</li>
                      <li>Cambio de luminarias.</li>
                      <li>Trabajo en postes.</li>
                      <li>Mantenimiento de sistema anti heladas.</li>
                      <li>Construcción y mantenimiento de invernaderos.</li>
                      <li>Poda de árboles y cercas vivas.</li>
                    </ul>
                  </td>
                  <td className="p-3 text-center align-middle bg-white">
                    <img
                      src="/assets/alturas/escalera_extension.png"
                      alt="Escalera portátil de extensión dieléctrica"
                      className="h-44 w-auto mx-auto object-contain"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Condiciones o requisitos para su selección */}
          <div className="border-t border-slate-400">
            <div className="bg-slate-100 text-slate-900 font-bold text-[11px] uppercase text-center px-3 py-2 border-b border-slate-300">
              Condiciones o requisitos para su selección
            </div>
            <div className="p-4 space-y-4">
              <div className="text-xs space-y-1.5">
                <p>
                  En el caso de las escaleras portátiles, se deben tener en cuenta las siguientes características para seleccionar el tipo de escalera a utilizar de acuerdo a la labor a realizar:
                </p>
                <ul className="list-disc list-inside space-y-1 pl-1">
                  <li>La escalera debe sobresalir mínimo 1 metro del lugar al que se requiere acceder.</li>
                  <li>Las escaleras extensibles deben ser transportadas mínimo por 2 personas.</li>
                  <li>
                    Para trabajos sobre invernaderos cada cuadrilla debe contar con por lo menos dos escaleras extensibles dieléctricas de 8.00 m de longitud.
                  </li>
                  <li>
                    Se debe garantizar completa estabilidad y seguridad del sistema de acceso para trabajo en alturas.
                  </li>
                </ul>
              </div>

              <div className="max-w-xl mx-auto overflow-x-auto rounded-lg border border-slate-300">
                <table className="w-full text-xs text-center border-collapse">
                  <thead>
                    <tr className="bg-slate-100 font-bold text-slate-900 uppercase text-[11px] border-b border-slate-300">
                      <th className="py-2 px-3 text-left">Tipo de trabajo</th>
                      <th className="py-2 px-3">Código</th>
                      <th className="py-2 px-3">Capacidad</th>
                      <th className="py-2 px-3">Uso</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {TABLA_CAPACIDADES.map((row, idx) => (
                      <tr key={row.codigo} className={idx % 2 === 1 ? 'bg-slate-50/70' : 'bg-white'}>
                        <td className="py-2 px-3 text-left font-semibold text-slate-800">{row.tipo}</td>
                        <td className="py-2 px-3 font-bold text-[#0A2958]">{row.codigo}</td>
                        <td className="py-2 px-3">{row.capacidad}</td>
                        <td className="py-2 px-3">{row.uso}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* Section 7: Recomendaciones generales de uso */}
        <section className="border-b border-slate-400">
          <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
            7. Recomendaciones generales de uso
          </div>
          <div className="divide-y divide-slate-300 text-xs">
            <div className="p-4">
              <h4 className="font-black text-slate-900 uppercase text-[11px] mb-2">
                Medidas de seguridad en el montaje
              </h4>
              <ul className="list-disc list-inside space-y-1 text-slate-700 leading-relaxed">
                {MEDIDAS_MONTAJE.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="p-4">
              <h4 className="font-black text-slate-900 uppercase text-[11px] mb-2">
                Medidas de seguridad en el uso
              </h4>
              <ul className="list-disc list-inside space-y-1 text-slate-700 leading-relaxed">
                {MEDIDAS_USO.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-300">
              <div className="p-4">
                <h4 className="font-black text-slate-900 uppercase text-[11px] mb-2">
                  Medidas de seguridad en el desmontaje
                </h4>
                <ul className="list-disc list-inside space-y-1 text-slate-700 leading-relaxed">
                  {MEDIDAS_DESMONTAJE.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="p-4">
                <h4 className="font-black text-slate-900 uppercase text-[11px] mb-2">
                  Condiciones generales para el mantenimiento
                </h4>
                <ul className="list-disc list-inside space-y-1 text-slate-700 leading-relaxed">
                  {CONDICIONES_MANTENIMIENTO.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Section 8: Recomendaciones generales de seguridad */}
        <section className="border-b border-slate-400">
          <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
            8. Recomendaciones generales de seguridad
          </div>
          <div className="divide-y divide-slate-200 text-xs">
            {RECOMENDACIONES_SEGURIDAD.map((item, idx) => (
              <div key={item} className="grid grid-cols-12 items-center">
                <div className="col-span-2 sm:col-span-1 py-2.5 text-center font-black text-[#0A2958] border-r border-slate-200 bg-slate-50">
                  {idx + 1}
                </div>
                <div className="col-span-10 sm:col-span-11 px-4 py-2.5 text-slate-700 leading-relaxed">
                  {item}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 9: Procedimiento para el rescate */}
        <section className="border-b border-slate-400">
          <div className="bg-[#00A862] text-slate-950 font-black text-[11px] uppercase text-center px-3 py-2 border-b border-slate-400">
            9. Procedimiento para el rescate en el sistema de acceso
          </div>
          <p className="p-4 text-xs text-slate-700 leading-relaxed">
            El procedimiento de rescate se diseñará por el coordinador de TA; se validarán las condiciones de la actividad, escenarios para disposición de la escalera, técnica, recursos y personal responsable de la activación del procedimiento de rescate. Ver procedimiento de rescate en escalera.
          </p>
        </section>

        {/* Approval Footer */}
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-400 text-center text-[11px] text-slate-500 font-semibold">
          <div className="divide-y divide-slate-300">
            <div className="px-4 py-3 uppercase">Revisó: Nombre completo</div>
            <div className="px-4 py-2 uppercase">Cargo - Empresa</div>
          </div>
          <div className="divide-y divide-slate-300">
            <div className="px-4 py-3 uppercase">Aprobó: Nombre completo</div>
            <div className="px-4 py-2 uppercase">Cargo - Empresa</div>
          </div>
        </div>
      </article>
    </div>
  );
};
