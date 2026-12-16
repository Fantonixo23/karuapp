/* Agrega destino de preparación a productos (cocina|barra). Default cocina para no romper datos existentes. */
exports.up = async (pgm) => {
  pgm.sql(`
    ALTER TABLE productos
      ADD COLUMN IF NOT EXISTS destino text NOT NULL DEFAULT 'cocina';
  `);
};

exports.down = async (pgm) => {
  pgm.sql(`ALTER TABLE productos DROP COLUMN IF EXISTS destino;`);
};
