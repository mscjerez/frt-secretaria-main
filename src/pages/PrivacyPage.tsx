import { ShieldCheck } from 'lucide-react';
import { Card } from '../components/ui';
import { MARCO_FIRMA } from '../lib/legal';

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl p-4 py-8">
      <Card className="flex flex-col gap-4 p-6 text-ui leading-relaxed sm:p-8">
        <h1 className="text-heading font-semibold">Privacidad y validez de la firma</h1>

        <div className="flex gap-3 rounded-lg border border-yes/40 bg-yes/10 p-4">
          <ShieldCheck aria-hidden className="mt-0.5 size-6 shrink-0 text-yes" />
          <p>
            <strong>Esta web no se queda con nada tuyo.</strong> La plataforma <strong>no guarda ningún documento</strong> (ni la inscripción firmada, ni la
            declaración responsable, ni los certificados o títulos que adjuntes) y <strong>no almacena ningún dato personal</strong> de quien se inscribe: ni
            nombres, ni DNI, ni direcciones, ni teléfonos, ni correos, ni datos de salud, ni la imagen de la firma. Todo se procesa en memoria mientras dura el
            envío y se descarta en cuanto el documento llega a su destino.
          </p>
        </div>

        <p>
          <strong>Responsable del tratamiento:</strong> Delegación Diocesana del Movimiento Scout Católico de Jerez (CIF G11611613), Calle Chancilleria 18, 11403
          Jerez de la Frontera. Contacto: secretaria@mscjerez.es.
        </p>
        <p>
          <strong>Adónde van tus datos.</strong> Los datos del formulario se usan solo para generar el documento firmado. El servidor lo genera en memoria, lo guarda
          directamente en la unidad de Google Drive del grupo scout y envía una copia por correo a quien firma y al grupo. Los documentos que adjuntes (certificado
          de delitos de naturaleza sexual, títulos…) siguen el mismo camino: se comprueban, se guardan en la carpeta de la persona en la unidad del grupo y se
          envían por correo, sin quedarse en la plataforma. A partir de ahí, quien custodia y trata tus datos es la Delegación y tu grupo scout.
        </p>
        <p>
          <strong>Tu borrador.</strong> Mientras rellenas el formulario, lo que escribes se guarda solo en tu propio navegador (almacenamiento de sesión) para no
          perderlo si recargas la página, y se borra al cerrar la pestaña. No viaja al servidor hasta que firmas y envías.
        </p>
        <p>
          <strong>Lo único que conserva la plataforma.</strong> Un registro técnico de cada envío <em>sin datos personales</em>: identificador del documento,
          fecha, grupo, rama, ronda y la huella SHA-256 del PDF. Sirve para que cualquiera pueda comprobar en «Verificar documento» que un PDF es auténtico y no se
          ha modificado. Los códigos de verificación del correo se guardan cifrados (como huella) y caducan en minutos. Aparte, se registra la actividad de las
          personas que administran la plataforma.
        </p>
        <p>
          <strong>Evidencias de la firma.</strong> Se verifica tu correo con un código de un solo uso y se anotan la fecha, la hora, la dirección IP y el navegador
          desde el que firmas. Estas evidencias van <em>dentro del propio documento</em> (hoja de evidencias), no en una base de datos. No se guardan datos
          biométricos del trazo (velocidad, presión): solo la imagen de la firma estampada en el PDF.
        </p>

        <h2 className="mt-2 text-title font-semibold">Validez legal de la firma electrónica</h2>
        <p>
          La firma que haces en esta plataforma es una <strong>firma electrónica válida y con plenos efectos jurídicos</strong>. Une tu trazo manuscrito a tu
          identidad declarada y a tu correo verificado, y sella el documento con una huella criptográfica (SHA-256) que delata cualquier cambio posterior. Se apoya
          en esta normativa y en estos estándares:
        </p>
        <ul className="flex list-disc flex-col gap-2 pl-5">
          {MARCO_FIRMA.map(([norma, detalle]) => (
            <li key={norma}>
              <strong>{norma}.</strong> {detalle}
            </li>
          ))}
        </ul>

        <h2 className="mt-2 text-title font-semibold">Cookies y derechos</h2>
        <p>
          <strong>Cookies.</strong> Las familias y las personas que se inscriben no reciben ninguna cookie. Las personas que administran la plataforma usan una
          cookie técnica de sesión. No hay cookies de análisis ni de publicidad.
        </p>
        <p>
          <strong>Derechos.</strong> Puedes ejercer los derechos de acceso, rectificación, supresión, limitación, oposición y portabilidad escribiendo a
          secretaria@mscjerez.es, y reclamar ante la Agencia Española de Protección de Datos (www.aepd.es).
        </p>
      </Card>
    </div>
  );
}
