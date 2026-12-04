# Roles, permisos y portal del paciente

NUTRIONIX es multiusuario. Cada cuenta tiene **un rol**, y el rol trae un conjunto de **permisos**.
La autorización se valida siempre en el backend (middleware de Express); el frontend solo oculta
lo que el rol no puede usar. La única fuente de verdad es
`backend/src/Services/seguridad/permisos.js`: para agregar un rol o un permiso basta con editar esa tabla.

## Roles

| Rol | Nivel | Para qué sirve | Acceso clínico |
|---|---|---|---|
| **Superusuario** | 100 | Control global, consultorios, administradores. Supervisión clínica (queda en auditoría). | Todos los expedientes |
| **Administrador de sistemas** | 80 | Crear, editar, activar y desactivar cuentas de nivel inferior; auditoría; reglas de alerta. | No (Dashboard anónimo) |
| **Nutriólogo(a)** | 50 | Pacientes, consultas, evaluaciones, dietas, cumplimiento, reportes. | Solo sus expedientes (responsable o equipo) |
| **Docente** | 30 | Estadísticas anónimas y catálogo de dietas, en solo lectura. | No |
| **Administrativo · Recepción** | 30 | Identificación de pacientes y agenda. | No |
| **Administrativo · Gestión** | 30 | Lo anterior y estadísticas anónimas. | No |
| **Administrativo · Supervisor** | 30 | Lo anterior y consulta de personal administrativo. | No |
| **Paciente** | 10 | Su portal ("Mi espacio"). | Solo lo que su nutriólogo le comparte |

`asistente` es un rol heredado: equivale a Administrativo · Recepción y se convierte con `npm run migrar-roles --prefix backend`.

## Reglas de seguridad

- **Jerarquía:** solo se crean, ven y gestionan cuentas de **nivel inferior** al propio. Nadie modifica su propia cuenta
  (rol, permisos ni estado) desde Administración, y ninguna cuenta crea superusuarios desde la aplicación.
- **Permisos por cuenta:** se puede retirar un permiso del rol o conceder uno adicional, pero solo los que quien lo
  concede ya tiene. Nunca se conceden `*`, `plataforma:administrar` ni `portal:propio`.
- **Contraseñas:** se guardan con hash (scrypt). La contraseña temporal **obliga** a cambiarla. Hasta entonces la
  cuenta solo puede usar "Mi perfil", y el servidor bloquea el resto (`CAMBIO_CONTRASENA`).
- **Asignar contraseña (solo superusuario):** en Usuarios y roles, botón **Cambiar contraseña** de cada cuenta
  (`usuarios:contrasena`). Por omisión la persona debe cambiarla al iniciar sesión. Se desbloquea la cuenta y se
  cierran sus sesiones. La propia contraseña se cambia en "Mi perfil".
- **Eliminar cuentas (solo superusuario):** botón **Eliminar cuenta** (`usuarios:eliminar`). Si la persona es
  responsable de expedientes, primero hay que transferirlos (409). Si no tiene actividad clínica, la cuenta se borra por
  completo; si la tiene, desaparece de la lista y ya no puede entrar, pero sus registros **conservan su nombre como autor**
  (NOM-004). En ambos casos el correo queda libre y la acción queda en la bitácora.
- **Sesiones:** se cierran al cambiar rol, permisos, estado, consultorio o contraseña.
- **Información nutricional del paciente** (peso, estatura, dieta asignada): solo el personal con acceso clínico la ve o la modifica.
- **Transferir un expediente** (cambiar su nutriólogo responsable) es tarea del superusuario o del propio responsable,
  desde el expediente. Cambiarlo transfiere el acceso clínico.
- **Consultorios:** el personal ligado a un consultorio solo ve y gestiona cuentas, pacientes y estadísticas de ese
  consultorio. El personal sin consultorio conserva el ámbito general.
- **Auditoría:** toda acción administrativa y clínica, incluidas las consultas al portal, queda en la bitácora.
- **Límite de inicio de sesión:** 5 intentos fallidos bloquean la cuenta 15 min. Además hay un máximo de 20 intentos
  por IP cada 15 min (variable `LOGIN_MAX_POR_IP`).

## Registro autónomo de pacientes («Crear cuenta»)

- En la pantalla de inicio de sesión, **«¿Eres paciente y no tienes cuenta? Crear cuenta»**. Es exclusivo para pacientes:
  nombre completo, fecha de nacimiento, correo, teléfono, contraseña (y su confirmación), mensaje opcional para el
  consultorio y aceptación del aviso de privacidad.
- **Solo mayores de 18 años:** NUTRIONIX no es para menores de edad. El modelo `Paciente` rechaza una fecha de nacimiento o
  una edad menor a 18 años en cualquier vía (registro en línea, «Registrar paciente» o edición), con el mensaje «NUTRIONIX es
  solo para personas mayores de 18 años». El aviso de privacidad y el acuerdo de confidencialidad lo indican.
- La cuenta se crea **activa de inmediato**, sin aprobación: el servidor crea el paciente, su expediente, su cuenta
  con rol **paciente** (cualquier rol enviado se ignora) y el registro del consentimiento (aviso de privacidad y datos
  sensibles). El mensaje queda en el motivo de consulta del expediente.
- **Nutriólogo asignado:** el servidor sortea uno de **Axel Ponce, Julio Cadena o Luis Mata**
  (`Services/pacientes/asignacionNutriologo.js`) y lo guarda en `Paciente.nutriologoAsignado`; no cambia al volver a
  entrar y el paciente no puede modificarlo. Si existe una cuenta activa de nutriólogo con ese nombre, es el responsable
  del expediente (acceso clínico); si aún no existe, el expediente se vincula solo al crear o reactivar esa cuenta.
- El paciente ve **«Mi nutriólogo asignado»** en Mi espacio y en Mi perfil; el personal lo ve en la columna
  **Nutriólogo asignado** de Pacientes.
- Validaciones en el navegador y en el servidor: correo válido y no registrado (409), teléfono, contraseña de 10+
  caracteres con letras y números (hash scrypt), contraseñas iguales y consentimiento obligatorio. Máximo 5 registros
  por hora por conexión (`REGISTROS_MAX_POR_IP`). La fecha de nacimiento se captura en la primera consulta.
- Las cuentas del personal (nutriólogos, administrativos, docentes) se siguen creando desde Administración.

## Nombre del superusuario principal

- `npm run renombrar-superusuario --prefix backend` muestra (sin guardar) el cambio de «María López» a
  «Lisette Correa»; con `-- --aplicar` lo guarda. Con `-- --nuevo-correo <correo> --aplicar` también cambia su correo
  de inicio de sesión (se valida el formato y que no lo use otra cuenta; se cierran sus sesiones abiertas). Solo
  modifica nombre y correo del mismo registro: conserva contraseña, identificador y permisos. Es idempotente y queda
  en la bitácora. El correo se escribe al ejecutar el comando, no se guarda en el código. Respalda antes con `npm run respaldo`.

## Solicitudes de acceso (registro por cuenta propia, anterior)

- La pantalla pública ya no usa este flujo (ahora es «Crear cuenta» para pacientes). Se conserva la revisión de las
  solicitudes que ya existían en **Configuración → Administración → Solicitudes**.

- En la pantalla de inicio de sesión, **"¿No tienes cuenta? Solicitar acceso"**: la persona escribe su nombre, correo,
  teléfono, **su propia contraseña** y el tipo de acceso (nutriólogo, administrativo, docente o paciente).
- La solicitud queda **pendiente**: no entra hasta que alguien con permiso para crear cuentas (superusuario o
  administrador) la apruebe en **Configuración → Administración → Solicitudes** (con contador de pendientes).
- Al aprobar se elige el rol definitivo (solo de nivel inferior al de quien aprueba), nivel y consultorio; si es paciente,
  se liga a su expediente. La persona entra con el correo y la contraseña que eligió (sin contraseña temporal).
- Si intenta entrar antes, ve "pendiente" o "rechazada" (con el motivo) solo si escribe su contraseña correcta.
- Nadie puede solicitar ser superusuario ni administrador. La respuesta es la misma aunque el correo ya exista
  (no se revelan cuentas) y hay un máximo de 5 solicitudes por hora por conexión (`SOLICITUDES_MAX_POR_IP`).
- Toda aprobación o rechazo queda en la bitácora.

## Portal del paciente ("Mi espacio")

- La cuenta de paciente se crea desde **Pacientes**, con el botón de llave **Dar acceso al portal** de cada paciente
  (un paciente, una cuenta). "Registrar usuario" ya no ofrece el rol Paciente.

## Eliminar pacientes

- En **Pacientes**, el botón **Eliminar** borra al paciente solo si no tiene historial clínico (y también su cuenta del
  portal). Si tiene historial, la NOM-004 obliga a conservarlo: se ofrece **Darlo de baja** en su lugar.
- El filtro **Activos / Dados de baja / Todos** oculta por omisión a los pacientes dados de baja.
- El paciente se toma **siempre de la sesión**: no hay forma de pedir datos de otro paciente.
- **Mi dieta siempre está visible:** el paciente ve la dieta que tiene asignada (y puede consultar su menú) sin que el
  nutriólogo la comparta. Si aún no tiene dieta asignada, se le indica.
- **Mi progreso siempre está visible:** el paciente tiene derecho a ver su progreso (peso, IMC, cintura, % de grasa,
  masa muscular y el radar de apego a su dieta por tiempo de comida) sin que el nutriólogo lo comparta. Para el radar
  solo se envían los nombres de los tiempos de comida, no el menú.
- **Sin consultas:** si el paciente aún no tiene consultas ni mediciones, «Mi progreso» le invita a agendar la primera.
- **Solicitar cita:** desde «Inicio», «Mi progreso» o «Mis citas» el paciente pide cita **en la app** (motivo,
  modalidad, fecha y hora; máximo 3 pendientes, hasta 180 días). Ya no hay enlaces a WhatsApp ni a Instagram. La solicitud queda «Solicitada» y el
  personal con `agenda:escribir` la **confirma** (puede ajustar fecha y hora) o la **rechaza** en la Agenda o en el
  expediente. El personal no puede crear citas «solicitadas» ni regresar una cita a ese estado.
- **Lo demás está oculto por omisión.** El nutriólogo decide qué compartir en el expediente del paciente, en
  **Resumen clínico → Portal del paciente**: recomendaciones, citas e indicadores clínicos.
- Nunca se muestran notas clínicas, diagnósticos, antecedentes, laboratorios ni comentarios internos.

## Comandos

- `npm run migrar-roles --prefix backend` hace una simulación; con `-- --aplicar` aplica los cambios. Es segura y se puede repetir.
- `npm run crear-administrador --prefix backend -- --correo ... --nombre "..."` crea la primera cuenta (superusuario).

## Apariencia: modo claro y modo oscuro

- Selector con **sol (modo claro)** y **luna (modo oscuro)** en la barra superior y en la pantalla de inicio de sesión.
  En celulares se muestra un solo botón: el del modo al que se cambia.
- La elección manual se guarda en el navegador de cada persona (`nutriva:tema`, nombre interno que se conserva) y se conserva al navegar y al volver
  a abrir la aplicación. Si nunca se eligió, se usa el tema del dispositivo detectado al abrir; durante el uso no
  cambia solo. Es una preferencia de interfaz: no se guarda en la base de datos.
- Los colores de ambos temas son tokens en `frontend/src/index.css` (`:root` y `:root[data-tema="oscuro"]`);
  las gráficas leen los tokens `--grafica-*` y `--clinica-*` al dibujarse.
- La identidad de NUTRIONIX (nombre, eslogan «El futuro del bienestar comienza aquí», descriptor, logotipo e ilustración) está en
  `frontend/src/config/marca.js`.

## Dietas variadas asignadas según las preferencias

- **Catálogo:** además de «Dieta semana 2» hay 8 dietas semanales: equilibrada (omnívora), vegetariana, vegana,
  pescetariana, sin gluten, sin lácteos, baja en sodio y sin azúcar añadida (`backend/src/data/dietas-base.json`,
  construidas con los platillos del catálogo). Cada comida guarda su `platilloClave`.
- **Asignación automática** (`Services/nutricion/asignacionDieta.js`): al guardar las preferencias (portal, historia clínica nutricional
  o personal) y al registrar o modificar una alergia/intolerancia, el servidor revisa cada platillo de cada dieta con el
  mismo filtro estricto del generador (alergias e intolerancias activas o reportadas, alimentos que no quiere, tipo de
  alimentación, restricciones culturales/religiosas y diagnósticos) y asigna la más adecuada. El paciente la ve de
  inmediato en «Mi dieta» con la nota de que es orientativa hasta su consulta.
- **Nunca reemplaza la elección del personal:** si el personal asigna, cambia o retira la dieta (Pacientes, Dietas o
  al activar un plan nutricional), queda como `profesional`. Las dietas asignadas antes de esta función se conservan.
- Si ninguna dieta es apta, no se asigna y se le indica al paciente que su nutriólogo preparará una. Si una alergia nueva
  vuelve no apta su dieta automática, se cambia por otra apta o se retira.
- Si el personal edita un platillo de una dieta del catálogo, ese platillo pierde su vínculo y la dieta deja de
  asignarse sola («Asignación automática pausada»), porque ya no se puede verificar contra las alergias.
- **Semana completa y días elegidos:** todas las dietas del catálogo cubren los 7 días («Dieta semana 2» se completó:
  sábado = lunes, domingo = jueves, cena del viernes = miércoles; en la base solo se llenan días o comidas vacías, nunca
  lo editado). En sus preferencias, el paciente elige **qué días quiere llevar su dieta** (`diasDieta`, por omisión toda
  la semana) y «Mi dieta» muestra solo esos días e indica los días libres.
- El plan personalizado del **generador** (abajo) sigue disponible: el nutriólogo lo genera con las calorías del
  paciente y lo aprueba; el paciente lo ve en «Mi plan alimentario».

## Generador de planes alimentarios

- **Dónde:** expediente del paciente → pestaña **Plan alimentario** (personal clínico) y portal → **Mi plan alimentario**
  (paciente).
- **Datos que usa:** alergias e intolerancias de la Historia clínica (antecedentes activos), alergias que el paciente
  reporta en su portal (se excluyen siempre, pero deben confirmarse en el expediente), diagnósticos activos
  (diabetes → sin azúcar añadida; hipertensión → sin platillos altos en sodio; celiaquía → sin gluten), kcal de la
  prescripción o del plan nutricional vigente, y las preferencias: tipo de alimentación, número de comidas (3, 4 o 5),
  restricciones culturales o religiosas, gustos, rechazos y preparación preferida.
- **Datos mínimos:** sin alergias registradas (o negadas), sin kcal, sin tipo de alimentación o sin número de comidas
  **no se genera**: la pantalla dice qué falta y dónde capturarlo.
- **Cómo genera:** primero excluye todo platillo que choque con una restricción (por etiqueta y por texto de
  ingredientes); después sortea entre los permitidos con una semilla guardada (prioriza lo que le gusta, máximo
  2 veces por semana el mismo platillo, nunca en días seguidos, rota la proteína) y ajusta porciones (×½ a ×2½) para
  quedar a ±10 % de las kcal. Un validador independiente revisa el plan antes de guardarlo. Si no hay combinación
  posible, explica la causa; nunca relaja una restricción.
- **Revisión profesional:** todo plan nace en **borrador** y solo el personal con `clinico:escribir` lo aprueba. Al
  aprobar se vuelve a validar contra las restricciones vigentes; si cambiaron, no se aprueba. Solo hay un plan aprobado
  a la vez y es el único que ve el paciente, siempre con la advertencia de que es orientativo.
- **Regenerar:** el plan completo, un día, una comida o todo lo no fijado (candado); se conservan las mismas
  restricciones y el borrador anterior se archiva.
- **Catálogo:** colección `platillos` (API `/api/platillos`, leer `dietas:leer`, editar `dietas:escribir`). Las kcal se
  calculan con los equivalentes del SMAE. Los platillos iniciales llegan **pendientes de validación** por un nutriólogo;
  no se borran, se desactivan.
- **Colecciones nuevas:** `platillos`, `preferencias_alimentarias` (notas y alergias reportadas cifradas) y
  `planes_generados` (copia de cada platillo y del perfil usado). Todo queda en la bitácora de auditoría.
