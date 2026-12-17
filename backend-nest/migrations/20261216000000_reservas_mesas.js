/* Reservas de mesas */
exports.up = async (pgm) => {
  pgm.sql(`
    CREATE TABLE IF NOT EXISTS reservas (
      id serial PRIMARY KEY,
      restaurante_id integer REFERENCES restaurantes(id),
      mesa_id integer REFERENCES mesas(id),
      nombre_cliente text NOT NULL,
      telefono text,
      cantidad_personas integer NOT NULL DEFAULT 2,
      fecha date NOT NULL,
      hora text NOT NULL,
      notas text,
      estado text NOT NULL DEFAULT 'pendiente',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS reservas_restaurante_fecha_idx ON reservas(restaurante_id, fecha);
    CREATE INDEX IF NOT EXISTS reservas_mesa_fecha_idx ON reservas(mesa_id, fecha);
  `);
};

exports.down = async (pgm) => {
  pgm.sql(`DROP TABLE IF EXISTS reservas;`);
};
