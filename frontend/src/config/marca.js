/* ==========================================
   IDENTIDAD DE NUTRIONIX (única fuente)
   Nombre, eslogan, descriptor y recursos gráficos de la marca. Cualquier pantalla que muestre la
   marca los toma de aquí: cambiar un texto o el logotipo se hace en este archivo.
   Jerarquía de presentación: nombre (protagonista) → eslogan → descriptor.

   Recursos actuales (Assets/Picture):
   - LaNutria.webp: mascota (nutria con bata), se usa como logotipo mientras no exista el oficial.
   - Nutria_Mejorada.png: ilustración oficial de la nutria (fondo del inicio de sesión).
   LOGOTIPO OFICIAL: cuando exista, guárdalo en Assets/Picture (SVG o WebP, cuadrado, fondo
   transparente) y cambia solo el import de `logo`.
   Los nombres internos (archivos, rutas, colecciones, variables, LogoNutriva, clave nutriva:tema)
   se conservan por estabilidad.
========================================== */
import logo from '../Assets/Picture/LaNutria.webp';
import ilustracion from '../Assets/Picture/Nutria_Mejorada.png';

export const MARCA = {
  nombre: 'NUTRIONIX',
  eslogan: 'El futuro del bienestar comienza aquí.',
  descriptor: 'SISTEMA INTEGRAL DE GESTIÓN NUTRICIONAL',
  nombreCompleto: 'NUTRIONIX — Sistema Integral de Gestión Nutricional',
  // Empresa que opera la plataforma (razón social): aparece como responsable en los textos legales
  empresa: 'Bienova, S.A. de C.V.',
  // WhatsApp predeterminado para que los pacientes agenden cita (formato internacional: 52 + 10 dígitos)
  whatsapp: '525538973066',
  whatsappVisible: '55 3897 3066',
  // Instagram con recomendaciones
  instagram: 'https://www.instagram.com/nutrionix2026/',
  instagramUsuario: '@nutrionix2026',
  // Aviso de privacidad: completa domicilio y correo del responsable (la ley los pide); si quedan vacíos no se muestran
  privacidad: {
    responsable: 'Bienova, S.A. de C.V.', // la empresa; NUTRIONIX es el nombre de la plataforma
    domicilio: '',
    correo: '',
    actualizado: '1 de diciembre de 2026',
  },
  logo,
  ilustracion,
};

/** Enlace de WhatsApp al número de la clínica con un mensaje ya escrito */
export const enlaceWhatsApp = (mensaje = `Hola, quiero agendar una cita en ${MARCA.nombre}.`) =>
  `https://wa.me/${MARCA.whatsapp}?text=${encodeURIComponent(mensaje)}`;

export default MARCA;
