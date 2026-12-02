/**
 * Textos legales de la plantilla (págs. 2 a 5), para que la familia los lea antes de firmar.
 * Si cambia la plantilla PDF, hay que actualizar también estos textos.
 */
export const DECLARACION =
  'Declaro que todos los datos anteriormente expuestos corresponden con la realidad y que informaré de los cambios. ' +
  'Así mismo, asumo su participación en todas las actividades. Igualmente, declaro haber informado al otro progenitor ' +
  'no presente de la firma de la autorización para participar en las actividades del Grupo Scout/Delegación Diocesana.';

export const AUTORIZA_URGENCIA =
  'A los responsables de la actividad, en caso de máxima urgencia, bajo conocimiento y prescripción de un facultativo, ' +
  'a tomar las decisiones médicas necesarias, si ha sido imposible mi localización.';

export const AUTORIZA_MEDICACION = 'Que el responsable scout administre la medicación detallada en esta autorización.';

/** Texto común de las págs. 3 (adulto) y 4 (menores): mensajería instantánea. */
export const MENSAJERIA: string[] = [
  "Conforme con lo dispuesto en el Reglamento General (UE) 2016/679, de protección de datos (RGPD) y en la Ley Orgánica 3/2018, de protección de datos y garantía de los derechos digitales (LOPDGDD), solicitamos su consentimiento para incluirle en el/los grupo de trabajo/comisión, canales de difusión, listas de difusión responsabilidad de DELEGACIÓN DIOCESANA MSC-Jerez, con el único fin de permitir una comunicación ágil entre los miembros del Grupo para envío de convocatoria de reuniones o de información no confidencial o sensible, por lo que se le facilita la siguiente información del tratamiento:",
  "MIEMBROS: Se considerarán miembros los que pertenezcan al mismo en el momento de enviar un mensaje, por lo que, tanto los antiguos miembros como los futuros que no estén en dicho momento, no se considerarán destinatarios de los datos. El administrador podrá añadir o expulsar a cualquier miembro sin previo aviso.",
  "DESTINATARIOS DE LOS DATOS: Su nombre, número de teléfono y conversaciones aportadas al grupo serán visibles a los otros miembros, que como Vd., han dado su consentimiento para alcanzar dichos fines.",
  "USO DE LOS DATOS: Queda terminantemente prohibido el uso de la información contenida para otros fines, inclusive la comunicación a terceros no pertenecientes Delegación Diocesana MSC-Jerez.",
  "CONSERVACIÓN DE DATOS: Mientras se pertenezca al grupo de trabajo/comisión, canales de difusión, listas de difusión, se podrá guardar el histórico de conversaciones que sean necesarias para el fin descrito. Cuando un miembro sea expulsado del grupo de trabajo/comisión, canales de difusión, listas de difusión, deberá eliminar inmediatamente todas las conversaciones del mismo, excepto si se requiere su conservación por una obligación legal o para la legítima defensa del miembro expulsado, en cuyo caso se deberá bloquear toda la información y limitar su tratamiento en tanto que pudieran derivarse responsabilidades de su relación con los otros miembros del grupo de trabajo/comisión, canales de difusión, listas de difusión. El administrador podrá conservar indefinidamente los datos y mensajes de todos los miembros que hayan permanecido en el grupo de trabajo/comisión, canales de difusión, listas de difusión, hasta la eliminación definitiva del mismo, excepto que se requiera su conservación por los mismos motivos que cualquier otro miembro del mismo.",
  "DERECHOS DEL USUARIO: Podrá retirar este consentimiento en cualquier momento y ejercer los derechos de acceso, rectificación, portabilidad, supresión, limitación y oposición comunicándolo al administrador mediante un mensaje privado. En todo caso, si considerase que el tratamiento de datos no se ajusta a la normativa vigente, siempre podrá presentar una reclamación ante nuestro delegado de protección de datos en secretaria@mscjerez.es o ante a la autoridad de control -www.aepd.es."
];

export const TRATAMIENTO: string[] = [
  'En cumplimiento del RGPD UE 2016/679 de Protección de Datos de Carácter Personal le informamos de que sus datos personales pasarán a formar parte de los sistemas de información de la DELEGACIÓN DIOCESANA DEL MSC - JEREZ cuya finalidad es la gestión de los datos de los socios para su coordinación integral y control, así como el envío de comunicaciones.',
  'La legitimación del tratamiento se basa en la aplicación del artículo 6.1a del citado RGPD, por la que el interesado otorga a la DELEGACIÓN DIOCESANA DEL MSC - JEREZ el consentimiento para el tratamiento de sus datos personales. Los datos que nos ha proporcionado se conservarán mientras no solicite su supresión o cancelación y siempre que resulten adecuados, pertinentes y limitados a lo necesario para los fines para los que sean tratados.',
  'Sus datos no serán comunicados a terceros salvo en las excepciones legalmente previstas.',
  'Podrá ejercitar su derecho a solicitar el acceso a sus datos, la rectificación o supresión, la limitación del tratamiento, la oposición del tratamiento o la portabilidad de los datos, dirigiendo un escrito junto a la copia de su DNI a la siguiente dirección: secretaria@mscjerez.es',
  'En caso de disconformidad, Vd. tiene derecho a elevar una reclamación ante la Agencia Española de Protección de Datos (www.aepd.es).',
];

export const IMAGENES_SI = 'Sí autorizo la captación y difusión de imágenes durante las actividades';
export const IMAGENES_NO = 'No autorizo la captación y difusión de imágenes durante las actividades';

/* ------------------------------------------------ Personas adultas */

export const DECLARACION_ADULTO =
  'Declaro que todos los datos anteriormente expuestos corresponden con la realidad y que informaré de los cambios. ' +
  'Así mismo, asumo mi participación en todas las actividades.';

/** Resumen de cada compromiso de las plantillas de personas adultas (el texto completo está en el PDF). */
export const COMPROMISOS_ADULTO = {
  confidencialidad: {
    titulo: 'Acuerdo de confidencialidad y deber de secreto',
    resumen:
      'En el desempeño de tus funciones tendrás acceso a datos personales tratados por la Delegación Diocesana del MSC Jerez. ' +
      'Te comprometes a tratarlos solo para las funciones encomendadas, a no comunicarlos a terceros y a guardar secreto, ' +
      'también después de dejar tu labor en el grupo, conforme al RGPD y a la Ley Orgánica 3/2018.',
  },
  incorporacion: {
    titulo: 'Compromiso de incorporación (voluntariado)',
    resumen:
      'Acuerdo de voluntariado con la Delegación (Ley 45/2015, de voluntariado): recoge tus derechos (formación, seguro, reconocimiento…) ' +
      'y tus deberes (cumplir los compromisos, respetar los fines de la entidad, guardar confidencialidad, seguir las instrucciones de las actividades…), ' +
      'la titulación requerida y las causas de baja.',
  },
  proteccionInfancia: {
    titulo: 'Compromiso de protección a la infancia y juventud (anexo 3.2) y código de conducta',
    resumen:
      'Te comprometes a promover el buen trato y a proteger a los niños, niñas y jóvenes según el protocolo «Scouts MSC, Entorno Seguro»: ' +
      'comunicar cualquier sospecha de abuso o maltrato y cumplir el código de conducta (igualdad, abuso de poder, violencia, salud, ' +
      'acoso e intimidación, higiene, comunicación y seguridad).',
  },
  confidencialidadUsuarios: {
    titulo: 'Confidencialidad de los usuarios',
    resumen:
      'Como usuario con acceso a los datos personales de los ficheros del Movimiento Scout Católico, te comprometes a usarlos solo ' +
      'para tus funciones, a no copiarlos ni comunicarlos, a custodiar tus claves y a avisar de cualquier incidencia. Ratificas lo expuesto en el documento.',
  },
} as const;

/** Declaración responsable de no tener antecedentes penales (DJP). */
export const DJP: string[] = [
  'Declaración responsable acreditativa de que la persona abajo firmante no tiene antecedentes penales, a efectos de lo previsto en el artículo 8, puntos 4 y 5, de la Ley 45/2015, de 14 de octubre, de voluntariado. DECLARO BAJO MI RESPONSABILIDAD:',
  '1.- No tener al momento de la firma de la presente declaración antecedentes penales por haber sido condenado por sentencia firme por delitos contra la libertad e indemnidad sexual, trata y explotación de menores. A tal efecto, me comprometo a aportar el Certificado Negativo del Registro Central de Delincuentes Sexuales.',
  '2.- Igualmente carecer de antecedentes, o en su caso antecedentes cancelables, por condena en sentencia firme por delitos de violencia doméstica o de género, por atentar contra la vida, la integridad física, la libertad, la integridad moral o la libertad e indemnidad sexual del otro cónyuge o de los hijos, o por delitos de tráfico ilegal o inmigración clandestina de personas, o por delitos de terrorismo. A tal efecto, me comprometo a aportar cuando sea necesario el correspondiente Certificado de Antecedentes Penales.',
  '3.- Que en el momento de ser procesado en un procedimiento judicial por alguno de los delitos mencionados en el apartado 1 o 2 lo pondré en conocimiento de la Asociación/Delegación a la que pertenezco a los oportunos efectos.',
  '4.- En el caso de no tener esta declaración entregada a la Asociación/Delegación, asumo que no puedo desarrollar mi labor de voluntario como responsable de la Federación de Scouts Católicos de Andalucía a la que pertenece nuestra Delegación.',
];

/**
 * Marco normativo y técnico de la firma electrónica de la plataforma (página de privacidad y guía).
 * Es una firma electrónica «simple» (art. 3.10 eIDAS) reforzada con evidencias; no es una firma
 * cualificada, así que no se afirma que equivalga por ley a la manuscrita (art. 25.2).
 */
export const MARCO_FIRMA: [string, string][] = [
  [
    'Reglamento (UE) n.º 910/2014 (eIDAS), modificado por el Reglamento (UE) 2024/1183 (eIDAS 2)',
    'Define la firma electrónica (art. 3.10) y establece que no se le pueden negar efectos jurídicos ni admisibilidad como prueba en juicio por el mero hecho de ser electrónica (art. 25.1). Es directamente aplicable en toda la Unión Europea.',
  ],
  [
    'Ley 6/2020, de 11 de noviembre, reguladora de determinados aspectos de los servicios electrónicos de confianza',
    'Completa eIDAS en España, sustituye a la antigua Ley 59/2003 de firma electrónica y reconoce el valor de los documentos electrónicos.',
  ],
  [
    'Ley 1/2000, de Enjuiciamiento Civil, art. 326',
    'Los documentos electrónicos firmados son prueba documental en juicio; si alguien impugna su autenticidad o integridad, se comprueba con las evidencias del documento y conforme a eIDAS.',
  ],
  [
    'Ley 34/2002 (LSSI), arts. 23 y 24, y Código Civil, arts. 1254 y 1262',
    'Los acuerdos celebrados por vía electrónica son válidos cuando hay consentimiento, y el soporte electrónico en que constan se admite como prueba documental.',
  ],
  [
    'Reglamento (UE) 2016/679 (RGPD) y Ley Orgánica 3/2018 (LOPDGDD)',
    'Tratamiento de datos con consentimiento explícito para los datos de salud (art. 9.2.a RGPD); en menores, el consentimiento lo presta quien ejerce la patria potestad o tutela (art. 7 LOPDGDD).',
  ],
  [
    'Ley 45/2015, de voluntariado, y Ley Orgánica 8/2021, de protección integral a la infancia y la adolescencia frente a la violencia',
    'Base de la declaración responsable de no tener antecedentes penales y del certificado de delitos de naturaleza sexual que se exige a las personas voluntarias.',
  ],
  [
    'Estándares técnicos',
    'Documento en formato PDF (ISO 32000); huella SHA-256 (FIPS 180-4) del contenido firmado y del archivo final, verificable en «Verificar documento»; verificación del correo con código de un solo uso; fecha y hora en horario oficial de Madrid; conexión cifrada (HTTPS/TLS) en producción; hoja de evidencias con fecha, hora, IP y navegador.',
  ],
];
