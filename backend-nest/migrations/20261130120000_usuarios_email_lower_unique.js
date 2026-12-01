/* Emails de usuario unicos sin distinguir mayusculas.
 *
 * El login compara `usuarios.email` de forma exacta y la UI de administracion
 * permite crear/editar usuarios. Para evitar que "Foo@x.com" y "foo@x.com"
 * convivan como cuentas distintas, se normaliza lo existente a minusculas y se
 * agrega un indice unico sobre lower(email).
 */

exports.up = async (pgm) => {
  pgm.sql(`
    UPDATE usuarios
       SET email = NULL
     WHERE email IS NOT NULL AND btrim(email) = '';
  `);

  pgm.sql(`
    UPDATE usuarios
       SET email = lower(btrim(email))
     WHERE email IS NOT NULL AND email <> lower(btrim(email));
  `);

  pgm.sql(`
    CREATE UNIQUE INDEX IF NOT EXISTS usuarios_email_lower_unique
      ON usuarios (lower(email))
      WHERE email IS NOT NULL;
  `);
};

exports.down = async (pgm) => {
  pgm.sql(`DROP INDEX IF EXISTS usuarios_email_lower_unique;`);
};
