/** Ícono de WhatsApp (globo de diálogo con auricular, trazo simple; hereda el color del texto) */
function IconoWhatsApp({ size = 16, ...props }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" focusable="false" {...props}>
      <path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.4z" />
      <path d="M9.2 8.6c.2-.5.5-.6.9-.6h.5l.9 2.1-.7.9c.4 1 1.3 1.9 2.3 2.4l.9-.7 2.1.9v.5c0 .4-.2.8-.6.9-.8.4-1.8.3-2.9-.3a8.3 8.3 0 0 1-3.6-3.6c-.5-1-.6-1.9-.3-2.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default IconoWhatsApp;
