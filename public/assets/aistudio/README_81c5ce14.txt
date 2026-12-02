# MG MOVILIDAD SEGURA — actualización integral 2.1

Esta entrega reúne la corrección del comparendo público, la administración de trabajadores y el QR general para comparendos.

## Incluye
- Corrección del consecutivo del comparendo público: ya no depende de `gen_random_bytes()` ni de la extensión pgcrypto.
- QR individual por vehículo: consulta en línea los datos autorizados y permite abrir el formulario de comparendo.
- QR general de comparendos: se genera desde **Comparendos educativos**. Cualquier persona puede escanearlo, buscar por placa o código MG, seleccionar el vehículo y diligenciar el comparendo sin iniciar sesión.
- La búsqueda pública solo devuelve identificación y tipo del vehículo. Al seleccionar, el sistema consulta la información autorizada y el servidor asocia automáticamente trabajador, vehículo y sede.
- Registro público de comparendos con validaciones y bloqueo de reenvío del mismo vehículo durante 60 segundos.
- Módulo de trabajadores con buscador por nombre, cédula, área o sede, filtro de activos/inactivos, edición de datos y activación/desactivación.
- Eliminación definitiva protegida: solo permite eliminar trabajadores sin vehículos ni comparendos asociados. Si tienen historial, se deben desactivar para conservarlo.
- Los responsables inactivos siguen disponibles en la selección de vehículos, identificados como inactivos.
- Se conservan los códigos internos para bicicletas (MG-BIC-001), motocicletas eléctricas (MG-ME-001) y patinetas eléctricas (MG-PE-001), además de las funciones de sincronización y alertas ya existentes.

## PASO 1 — Actualizar Supabase (obligatorio)
1. Abre Supabase y selecciona el proyecto de MG MOVILIDAD SEGURA.
2. Entra a **SQL Editor** y crea una consulta nueva.
3. Abre `ACTUALIZACION_FINAL_SUPABASE.sql` de esta carpeta.
4. Copia todo el contenido, pégalo en SQL Editor y pulsa **Run**.
5. Debe aparecer **Success**. No ejecutes el esquema inicial y no borres tablas.

El SQL reemplaza la función de comparendos para corregir el error `gen_random_bytes(integer)`, crea la búsqueda pública limitada y la eliminación protegida de trabajadores. No concede lectura pública directa sobre las tablas ni desactiva RLS.

## PASO 2 — Publicar la aplicación
1. Descomprime este ZIP.
2. En Cloudflare abre el proyecto `mg-consultores-pesv`.
3. Sube el contenido de la carpeta `MG_MOVILIDAD_SEGURA` (los archivos internos: `index.html`, `app.js`, `styles.css`, `sw.js`, imágenes y demás archivos).
4. Reemplaza los archivos de la versión anterior. No cambies ni elimines nada en Supabase.
5. Espera a que Cloudflare termine el despliegue.

## PASO 3 — Probar el comparendo público y el QR general
1. Inicia sesión y abre **Comparendos educativos**.
2. Pulsa **QR general de comparendos** e imprime el código.
3. Escanéalo desde un celular o una ventana privada/incógnito, sin iniciar sesión.
4. Busca una placa o código MG con al menos 3 caracteres y selecciona el vehículo correcto.
5. Marca al menos un incumplimiento y envía el formulario.
6. Comprueba el consecutivo de confirmación y verifica en el panel que el comparendo aparece asociado al trabajador, vehículo y sede correctos.
7. Repite la prueba desde el QR individual de un vehículo.

## PASO 4 — Probar trabajadores
1. Abre **Trabajadores** y busca una persona por nombre o cédula.
2. Cambia el filtro entre Activos e Inactivos.
3. Pulsa **Editar** para corregir nombres, cédula, área, sede, tipo o estado.
4. Usa **Desactivar** o **Activar** para conservar el historial.
5. La opción **Eliminar** solo funcionará si el trabajador no tiene vehículos ni comparendos asociados. Si tiene historial, el sistema impedirá la eliminación y permitirá desactivarlo.

## Seguridad y alcance
- No publiques el bucket privado `mg-archivos`.
- No agregues claves `service_role` al navegador. La aplicación utiliza únicamente la clave pública publishable.
- El QR general puede ser usado por cualquier persona que lo tenga. El sistema valida los campos y limita envíos repetidos por vehículo, pero el administrador debe revisar los comparendos recibidos.
- El QR requiere conexión a internet para consultar los datos actuales.
