export interface ChecklistItemDef {
  id: string;
  criterio: string;
  referenciaNormativa?: string;
  unidadesRequeridas?: number;
}

export const CHECKLIST_STANDARDS: Record<string, ChecklistItemDef[]> = {
  // Plan Emergencias: Salida Emergencias
  'sub-em-9': [
    { id: 'salem-1', criterio: 'La salida de emergencia está debidamente señalizada' },
    { id: 'salem-2', criterio: 'La señalización es visible y legible' },
    { id: 'salem-3', criterio: 'La puerta de emergencia permanece desbloqueada' },
    { id: 'salem-4', criterio: 'La ruta de evacuación está libre de obstáculos' },
    { id: 'salem-5', criterio: 'La puerta abre fácilmente hacia el sentido de evacuación' },
    { id: 'salem-6', criterio: 'La puerta cuenta con barra antipánico o sistema funcional de apertura' },
    { id: 'salem-7', criterio: 'El acceso a la salida de emergencia está despejado' },
    { id: 'salem-8', criterio: 'La puerta se encuentra en buen estado físico' },
    { id: 'salem-9', criterio: 'Las bisagras y cerraduras funcionan correctamente' },
    { id: 'salem-10', criterio: 'La salida conduce a un lugar seguro' },
    { id: 'salem-11', criterio: 'No existen materiales almacenados cerca de la salida' },
    { id: 'salem-12', criterio: 'El piso de la ruta de evacuación está en buenas condiciones' },
    { id: 'salem-13', criterio: 'La puerta cuenta con mantenimiento preventivo' },
    { id: 'salem-14', criterio: 'El personal conoce la ubicación de las salidas de emergencia' },
  ],
  // Plan Emergencias: Extintores
  'sub-em-1': [
    { id: 'ext-1', criterio: 'Manómetro en zona verde de presión operativa (aplica PQS / Agua)' },
    { id: 'ext-2', criterio: 'Pasador de seguridad y sello de inviolabilidad plástica intactos' },
    { id: 'ext-3', criterio: 'Manguera, corneta o tobera limpias, sin obstrucciones ni fisuras' },
    { id: 'ext-4', criterio: 'Señalización visible a distancia y acceso despejado (mínimo 1 metro libre)' },
    { id: 'ext-5', criterio: 'Tarjeta de inspección al día y fecha de vencimiento/recarga vigente' },
    { id: 'ext-6', criterio: 'Cilindro sin corrosión, abolladuras o pérdida de pintura' },
  ],
  // Plan Emergencias: Cilindros de Gas
  'sub-em-2': [
    { id: 'cil-1', criterio: 'Cilindros almacenados en posición vertical con cadena o sujeción segura' },
    { id: 'cil-2', criterio: 'Válvulas, capuchones de protección y manómetros sin fugas ni daños' },
    { id: 'cil-3', criterio: 'Etiquetado SGA / rombo de seguridad legible y área ventilada' },
    { id: 'cil-4', criterio: 'Separación adecuada entre gases oxidantes e inflamables' },
  ],
  // Plan Emergencias: Camillas
  'sub-em-3': [
    { id: 'cam-1', criterio: 'Camilla rígida limpia, sin fisuras, roturas ni deformaciones' },
    { id: 'cam-2', criterio: 'Juego de correas de sujeción (tipo araña o cinturones) completo' },
    { id: 'cam-3', criterio: 'Inmovilizadores laterales de cráneo y collarín cervical disponibles' },
    { id: 'cam-4', criterio: 'Ubicación señalizada, soporte seguro y libre de obstáculos' },
  ],
  // Plan Emergencias: Kit Derrames
  'sub-em-4': [
    { id: 'kit-1', criterio: 'Paños y cordones absorbentes completos, secos y en buen estado' },
    { id: 'kit-2', criterio: 'Elementos de protección (guantes nitrilo, gafas, respirador, traje) completos' },
    { id: 'kit-3', criterio: 'Pala antichispa, bolsas rojas para residuos peligrosos y cinta disponibles' },
    { id: 'kit-4', criterio: 'Contenedor señalizado, limpio, sellado y de fácil acceso' },
  ],
  // Plan Emergencias: Sensores de Humo
  'sub-em-5': [
    { id: 'det-1', criterio: 'Sensor limpio, sin capas de polvo, suciedad o pintura' },
    { id: 'det-2', criterio: 'Luz LED de monitoreo destellando en estado normal / batería operativa' },
    { id: 'det-3', criterio: 'Área de cobertura despejada sin obstáculos que impidan el flujo de humo' },
  ],
  // Plan Emergencias: Lámparas Emergencia
  'sub-em-6': [
    { id: 'lam-1', criterio: 'Prueba de encendido automático al desconectar energía eléctrica operativa' },
    { id: 'lam-2', criterio: 'Autonomía de batería y carga eléctrica suficientes (LED indicador activo)' },
    { id: 'lam-3', criterio: 'Focos, carcasa y fijación en pared limpios y sin deterioro' },
  ],
  // Plan Emergencias: Lava Ojos
  'sub-em-7': [
    { id: 'lav-1', criterio: 'Presión y flujo de agua continuo y limpio al accionar válvula de apertura' },
    { id: 'lav-2', criterio: 'Tapas protectoras de boquillas limpias, completas y sin obstrucciones' },
    { id: 'lav-3', criterio: 'Acceso despejado, señalización visible y drenaje en buen estado' },
  ],
  // Plan Emergencias: Ducha Emergencia
  'sub-em-10': [
    { id: 'duc-1', criterio: 'Válvula de accionamiento rápido operativa (apertura en 1 segundo y flujo continuo)' },
    { id: 'duc-2', criterio: 'Rociador limpio, sin obstrucciones ni corrosión, con caudal uniforme' },
    { id: 'duc-3', criterio: 'Acceso despejado, señalización visible y drenaje en condiciones óptimas' },
  ],
  // Plan Emergencias: Kit Rescate Acuático
  'sub-em-8': [
    { id: 'acq-1', criterio: 'Aro salvavidas y chalecos flotadores íntegros sin rasgaduras ni humedad excesiva' },
    { id: 'acq-2', criterio: 'Cuerda de rescate flotante completa, desenredada y en buen estado' },
    { id: 'acq-3', criterio: 'Pértiga / gancho de rescate, señalización y soporte limpios y accesibles' },
  ],
  // Plan Emergencias: Botiquín Brigadistas
  'sub-em-11': [
    { id: 'botb-1', criterio: 'Insumos de curación, vendajes y gasas completos y en empaque sellado' },
    { id: 'botb-2', criterio: 'Elementos sin fecha de vencimiento caducada y con inventario actualizado' },
    { id: 'botb-3', criterio: 'Maletín o contenedor limpio, identificado, portátil y de fácil apertura' },
  ],
  // Plan Emergencias: Botiquín Alturas (Botiquín Tipo B)
  'sub-em-12': [
    { id: 'bota-1', criterio: 'Gasas limpias paquete', unidadesRequeridas: 10 },
    { id: 'bota-2', criterio: 'Gasas estériles paquete', unidadesRequeridas: 10 },
    { id: 'bota-3', criterio: 'Bajalenguas', unidadesRequeridas: 10 },
    { id: 'bota-4', criterio: 'Curas', unidadesRequeridas: 10 },
    { id: 'bota-5', criterio: 'Isopos', unidadesRequeridas: 10 },
    { id: 'bota-6', criterio: 'Toallitas con alcohol', unidadesRequeridas: 5 },
    { id: 'bota-7', criterio: 'Toallitas con isodine', unidadesRequeridas: 5 },
    { id: 'bota-8', criterio: 'Pares de guantes de exploración no estériles', unidadesRequeridas: 4 },
    { id: 'bota-9', criterio: 'Venda elástica de 5 cm', unidadesRequeridas: 4 },
    { id: 'bota-10', criterio: 'Venda elástica de 10 cm', unidadesRequeridas: 4 },
    { id: 'bota-11', criterio: 'Venda elástica de 15 cm', unidadesRequeridas: 4 },
    { id: 'bota-12', criterio: 'Vendajes triangulares', unidadesRequeridas: 4 },
    { id: 'bota-13', criterio: 'Tapabocas', unidadesRequeridas: 4 },
    { id: 'bota-14', criterio: 'Compresas estériles desechables', unidadesRequeridas: 4 },
    { id: 'bota-15', criterio: 'Jeringa de 5 ml', unidadesRequeridas: 3 },
    { id: 'bota-16', criterio: 'Venda de algodón', unidadesRequeridas: 2 },
    { id: 'bota-17', criterio: 'Bolsas rojas', unidadesRequeridas: 2 },
    { id: 'bota-18', criterio: 'Parche ocular', unidadesRequeridas: 2 },
    { id: 'bota-19', criterio: 'Sábana de emergencia de aluminio', unidadesRequeridas: 2 },
    { id: 'bota-20', criterio: 'Esparadrapo de tela rollo de 4"', unidadesRequeridas: 1 },
    { id: 'bota-21', criterio: 'Cinta adhesiva', unidadesRequeridas: 1 },
    { id: 'bota-22', criterio: 'Solución salina estéril 250 cc o 500 cc', unidadesRequeridas: 1 },
    { id: 'bota-23', criterio: 'Solución para lavado de ojos', unidadesRequeridas: 1 },
    { id: 'bota-24', criterio: 'Tensiómetro', unidadesRequeridas: 1 },
    { id: 'bota-25', criterio: 'Fonendoscopio', unidadesRequeridas: 1 },
    { id: 'bota-26', criterio: 'Elemento de barrera o máscara para RCP', unidadesRequeridas: 1 },
    { id: 'bota-27', criterio: 'Linterna', unidadesRequeridas: 1 },
    { id: 'bota-28', criterio: 'Micropore', unidadesRequeridas: 1 },
    { id: 'bota-29', criterio: 'Torniquete', unidadesRequeridas: 1 },
    { id: 'bota-30', criterio: 'Gafas de seguridad', unidadesRequeridas: 1 },
    { id: 'bota-31', criterio: 'Termómetro', unidadesRequeridas: 1 },
    { id: 'bota-32', criterio: 'Camilla rígida con inmovilizador cefálico y respectivo arnés', unidadesRequeridas: 1 },
    { id: 'bota-33', criterio: 'Inmovilizadores o férula miembros superiores (adulto)', unidadesRequeridas: 2 },
    { id: 'bota-34', criterio: 'Inmovilizadores o férula miembros inferiores (adulto)', unidadesRequeridas: 2 },
    { id: 'bota-35', criterio: 'Inmovilizador cervical rígido de adulto', unidadesRequeridas: 1 },
    { id: 'bota-36', criterio: 'Pito', unidadesRequeridas: 1 },
    { id: 'bota-37', criterio: 'BVM (bolsa válvula mascarilla - tipo ambú)', unidadesRequeridas: 1 },
  ],
  // Plan Emergencias: Botiquín Casino y Portería
  'sub-em-13': [
    { id: 'botcp-1', criterio: 'Gasas' },
    { id: 'botcp-2', criterio: 'Parche ocular' },
    { id: 'botcp-3', criterio: 'Cura' },
    { id: 'botcp-4', criterio: 'Micropore' },
    { id: 'botcp-5', criterio: 'Esparadrapo' },
    { id: 'botcp-6', criterio: 'Reparil' },
    { id: 'botcp-7', criterio: 'Voltaren' },
    { id: 'botcp-8', criterio: 'Linimento' },
    { id: 'botcp-9', criterio: 'Guantes' },
    { id: 'botcp-10', criterio: 'Tapabocas' },
    { id: 'botcp-11', criterio: 'Cotonetes' },
    { id: 'botcp-12', criterio: 'Solución salina' },
    { id: 'botcp-13', criterio: 'Agua' },
    { id: 'botcp-14', criterio: 'Tijeras' },
    { id: 'botcp-15', criterio: 'Alcohol' },
    { id: 'botcp-16', criterio: 'Rifocina' },
    { id: 'botcp-17', criterio: 'Baja lenguas' },
  ],
  // Plan Emergencias: Botiquín Enfermería
  'sub-em-14': [
    { id: 'bote-1', criterio: 'Stock completo de insumos clínicos, apósitos, guantes y bioseguridad' },
    { id: 'bote-2', criterio: 'Control de fechas de vencimiento y almacenamiento limpio y organizado' },
    { id: 'bote-3', criterio: 'Equipos básicos de valoración (tensiómetro, termómetro, linterna) operativos' },
  ],
  // Plan Emergencias: Botiquín Caseta MIPE, MIRFE y Almacén
  'sub-em-15': [
    { id: 'botm-1', criterio: 'Estado del botiquín' },
    { id: 'botm-2', criterio: 'Guantes impermeables' },
    { id: 'botm-3', criterio: 'Delantal desechable' },
    { id: 'botm-4', criterio: 'Tapabocas' },
    { id: 'botm-5', criterio: 'Bolsa plástica' },
    { id: 'botm-6', criterio: 'Aeromáscara' },
    { id: 'botm-7', criterio: 'Toallas de papel' },
  ],
  // Plan Emergencias: Puntos de Encuentro
  'sub-em-16': [
    { id: 'pe-1', criterio: 'El punto de encuentro está debidamente señalizada' },
    { id: 'pe-2', criterio: 'La señalización es visible y legible' },
    { id: 'pe-3', criterio: 'El punto de encuentro permanece desbloqueado' },
    { id: 'pe-4', criterio: 'La ruta de evacuación está libre de obstáculos' },
    { id: 'pe-5', criterio: 'Llegar al punto es fácil hacia el sentido de evacuación' },
    { id: 'pe-6', criterio: 'El punto de encuentro es un lugar seguro' },
    { id: 'pe-7', criterio: 'Existen materiales almacenados cerca al punto de encuentro' },
    { id: 'pe-8', criterio: 'El piso del punto de encuentro está en buenas condiciones' },
    { id: 'pe-9', criterio: 'El personal conoce la ubicación del punto de encuentro' },
  ],
  // Plan Emergencias: Alarmas Emergencia
  'sub-em-17': [
    { id: 'alm-1', criterio: 'La cuerda de prueba está en buen estado (en otro justifique su respuesta)' },
    { id: 'alm-2', criterio: 'Funcionó en la prueba de encendido/apagado (en otro justifique su respuesta)' },
    { id: 'alm-3', criterio: 'Conexiones en buen estado (en otro justifique su respuesta)' },
    { id: 'alm-4', criterio: 'Señalización en buen estado (en otro justifique su respuesta)' },
    { id: 'alm-5', criterio: 'Se encuentra limpia (en otro justifique su respuesta)' },
  ],
  // Plan Emergencias: Tableros Eléctricos
  'sub-em-18': [
    { id: 'tab-1', criterio: 'Puerta, cerradura y tapa protectora interior cerradas, íntegras y sin cables expuestos' },
    { id: 'tab-2', criterio: 'Señalización de riesgo eléctrico y rotulación de circuitos/breakers legible' },
    { id: 'tab-3', criterio: 'Acceso despejado (mínimo 1 metro libre), sin humedad ni almacenamiento frente al tablero' },
  ],
  // PESV - Inspección Preoperacional de Vehículos
  'sub-pesv-1': [
    { id: 'pesv-1', criterio: 'Documentación al día: SOAT, RTM y Licencia de Conducción vigente' },
    { id: 'pesv-2', criterio: 'Estado y presión de llantas (incluyendo repuesto con profundidad >2mm)' },
    { id: 'pesv-3', criterio: 'Frenos: pedal firme, freno de estacionamiento y nivel de líquido de frenos' },
    { id: 'pesv-4', criterio: 'Luces: direccionales, altas, bajas, reversa y stop operativas' },
    { id: 'pesv-5', criterio: 'Cinturones de seguridad de 3 puntos funcionales en todos los asientos' },
    { id: 'pesv-6', criterio: 'Equipo de carretera completo (gato, cruceta, tacos, señales, linterna)' },
    { id: 'pesv-7', criterio: 'Extintor de vehículo cargado, vigente y con soporte seguro' },
  ],
  // Metodología 5S
  'sub-5s-1': [
    { id: '5s-1', criterio: '1S - Seiri (Clasificar): Se eliminaron elementos obsoletos o innecesarios' },
    { id: '5s-2', criterio: '2S - Seiton (Ordenar): Cada herramienta y material tiene ubicación rotulada' },
    { id: '5s-3', criterio: '3S - Seiso (Limpiar): Área de trabajo, pisos y equipos limpios sin fugas' },
    { id: '5s-4', criterio: '4S - Seiketsu (Estandarizar): Normas visuales y delimitaciones visibles' },
    { id: '5s-5', criterio: '5S - Shitsuke (Disciplina): El personal respeta las normas de orden diariamente' },
  ],
  // Contratistas
  'sub-cont-1': [
    { id: 'con-1', criterio: 'Planilla de seguridad social PILA vigente (EPS, ARL, Pensión verificada)' },
    { id: 'con-2', criterio: 'Inducción de SST de MG Consultores realizada y firmada' },
    { id: 'con-3', criterio: 'Elementos de Protección Personal (EPP) completos y en buen estado' },
    { id: 'con-4', criterio: 'Permiso para trabajo de alto riesgo diligenciado y autorizado (si aplica)' },
  ],
  // Rondas de Cuidado
  'sub-rc-1': [
    { id: 'rc-1', criterio: 'Cumplimiento de procedimientos operativos estándar (SOP) y autocuidado' },
    { id: 'rc-2', criterio: 'Uso correcto, continuo y adecuado de los EPP asignados' },
    { id: 'rc-3', criterio: 'Posturas ergonómicas y manipulación manual de cargas segura' },
    { id: 'rc-4', criterio: 'Retroalimentación preventiva brindada en campo con compromiso del trabajador' },
  ],
  // Salud Ocupacional
  'sub-sal-1': [
    { id: 'sal-1', criterio: 'Certificado de aptitud médica ocupacional emitido por médico especialista' },
    { id: 'sal-2', criterio: 'Recomendaciones o restricciones médico laborales claras y registradas' },
    { id: 'sal-3', criterio: 'Notificación formal y seguimiento acordado con la jefatura de área' },
  ],
};
