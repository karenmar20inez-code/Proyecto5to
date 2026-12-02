import { MARCA } from '../../config/marca';
import './Footer.css';

/**
 * Pie de página global de NUTRIONIX. Se incluye una sola vez en Layout, así que aparece en todos los
 * módulos después de iniciar sesión. No es fijo: queda al fondo de la ventana cuando hay poco
 * contenido y después del contenido cuando hay mucho (Layout usa una columna con margin-top: auto).
 */
function Footer() {
  return (
    <footer className="footer-global no-imprimir">
      <p>© 2026 {MARCA.nombre}. Conectando tecnología, salud y nutrición.</p>
    </footer>
  );
}

export default Footer;
