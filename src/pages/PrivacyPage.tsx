import { Card } from '../components/ui';

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl p-4 py-8">
      <Card className="flex flex-col gap-4 p-6 text-ui leading-relaxed sm:p-8">
        <h1 className="text-heading font-semibold">Privacidad de la plataforma de inscripciones</h1>
        <p>
          <strong>Responsable:</strong> Delegación Diocesana del Movimiento Scout Católico de Jerez (CIF G11611613), Plaza del Arroyo 50, 11403 Jerez de la Frontera.
          Contacto: secretaria@mscjerez.es.
        </p>
        <p>
          <strong>Qué hace esta web con tus datos.</strong> Los datos del formulario se usan solo para generar el documento de inscripción firmado. No se guardan en
          esta plataforma: el servidor genera el PDF en memoria, lo guarda en la unidad de Google Drive del grupo scout y envía una copia por correo a quien firma y al
          grupo. Mientras rellenas el formulario, el borrador se guarda en tu propio navegador y se borra al cerrar la pestaña.
        </p>
        <p>
          <strong>Qué conserva la plataforma.</strong> Un registro técnico de cada inscripción sin datos personales (identificador, fecha, grupo, rama y huella SHA-256
          del documento) para poder comprobar su autenticidad, y un registro de la actividad de las personas que administran la plataforma.
        </p>
        <p>
          <strong>Firma.</strong> Se verifica tu correo con un código de un solo uso y se registra la fecha, la hora, la dirección IP y el navegador desde el que
          firmas, que constan en la hoja de evidencias del propio documento. No se guardan datos biométricos del trazo de la firma.
        </p>
        <p>
          <strong>Cookies.</strong> Las familias no reciben ninguna cookie. Las personas que administran la plataforma usan una cookie técnica de sesión. No hay
          cookies de análisis ni de publicidad.
        </p>
        <p>
          <strong>Derechos.</strong> Puedes ejercer los derechos de acceso, rectificación, supresión, limitación, oposición y portabilidad escribiendo a
          secretaria@mscjerez.es, y reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).
        </p>
      </Card>
    </div>
  );
}
