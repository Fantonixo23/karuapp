/* Sistema integral de metodos de pago.
 *
 * Reutiliza `metodos_pago` como unico catalogo configurable por restaurante y
 * agrega un ledger `pagos` (uno por metodo/tender) sin crear una tabla `ventas`
 * paralela. Los cobros existentes de pedidos/mesa/autoservicio pasan a
 * registrar pagos reales, con montos validados en backend.
 *
 * Todo es aditivo: no se eliminan columnas ni datos existentes. El `down`
 * revierte unicamente los objetos creados aqui.
 */

exports.up = async (pgm) => {
  pgm.addColumns('metodos_pago', {
    codigo: { type: 'text' },
    tipo: { type: 'text', notNull: true, default: 'otro' },
    descripcion: { type: 'text', notNull: true, default: '' },
    instrucciones: { type: 'text', notNull: true, default: '' },
    datos_config: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") },
    requiere_verificacion: { type: 'boolean', notNull: true, default: false },
    disponible_interno: { type: 'boolean', notNull: true, default: true },
    disponible_online: { type: 'boolean', notNull: true, default: false },
    es_efectivo: { type: 'boolean', notNull: true, default: false },
    permite_vuelto: { type: 'boolean', notNull: true, default: false },
    created_at: { type: 'timestamp(3)', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
    updated_at: { type: 'timestamp(3)', notNull: true, default: pgm.func('CURRENT_TIMESTAMP') },
  });

  pgm.sql(`
    UPDATE metodos_pago
       SET tipo = CASE
             WHEN lower(nombre) LIKE '%débito%' OR lower(nombre) LIKE '%debito%' THEN 'tarjeta_debito'
             WHEN lower(nombre) LIKE '%crédito%' OR lower(nombre) LIKE '%credito%' OR lower(nombre) LIKE '%tarjeta%' THEN 'tarjeta_credito'
             WHEN lower(nombre) LIKE '%transfer%' THEN 'transferencia'
             WHEN lower(nombre) LIKE '%qr%' THEN 'qr'
             WHEN lower(nombre) LIKE '%efectivo%' OR lower(nombre) LIKE '%cash%' THEN 'efectivo'
             ELSE 'otro'
           END,
           codigo = 'legacy-' || id::text,
           es_efectivo = (lower(nombre) LIKE '%efectivo%' OR lower(nombre) LIKE '%cash%'),
           permite_vuelto = (lower(nombre) LIKE '%efectivo%' OR lower(nombre) LIKE '%cash%'),
           requiere_verificacion = (lower(nombre) LIKE '%transfer%' OR lower(nombre) LIKE '%qr%'),
           disponible_interno = true,
           disponible_online = (lower(nombre) LIKE '%efectivo%' OR lower(nombre) LIKE '%transfer%' OR lower(nombre) LIKE '%qr%')
     WHERE codigo IS NULL;
  `);

  pgm.sql(`
    INSERT INTO metodos_pago (
      restaurante_id, nombre, etiqueta, icono, color, activo, orden,
      codigo, tipo, descripcion, instrucciones, datos_config,
      requiere_verificacion, disponible_interno, disponible_online,
      es_efectivo, permite_vuelto
    )
    SELECT r.id,
           v.nombre,
           v.etiqueta,
           v.icono,
           v.color,
           true,
           v.orden,
           'sistema-' || v.tipo || '-' || r.id::text,
           v.tipo,
           v.descripcion,
           v.instrucciones,
           v.datos_config::jsonb,
           v.requiere_verificacion,
           true,
           v.disponible_online,
           v.es_efectivo,
           v.permite_vuelto
      FROM restaurantes r
      CROSS JOIN (VALUES
        ('efectivo', 'Efectivo', 'Efectivo', 'payments', '#22C55E', 1,
         'Pago en efectivo al recibir o retirar.', 'Entregar el importe exacto al personal de caja.',
         '{"banco":"","cuenta":"","qr_url":"","terminal":"","proveedor":""}', false, true, true, true),
        ('tarjeta_credito', 'Tarjeta de crédito', 'Crédito', 'credit_card', '#3B82F6', 2,
         'Registro operativo de tarjeta de crédito con terminal externa.', 'Registrar la referencia de la operación de la terminal.',
         '{"banco":"","cuenta":"","qr_url":"","terminal":"","proveedor":""}', false, false, false, false),
        ('tarjeta_debito', 'Tarjeta de débito', 'Débito', 'credit_card', '#6366F1', 3,
         'Registro operativo de tarjeta de débito con terminal externa.', 'Registrar la referencia de la operación de la terminal.',
         '{"banco":"","cuenta":"","qr_url":"","terminal":"","proveedor":""}', false, false, false, false),
        ('transferencia', 'Transferencia bancaria', 'Transferencia', 'account_balance', '#0EA5E9', 4,
         'Transferencia a la cuenta del restaurante.', 'Verificar la acreditación antes de confirmar el pago.',
         '{"banco":"","cuenta":"","qr_url":"","terminal":"","proveedor":""}', true, true, true, false),
        ('qr', 'Pago con QR', 'QR', 'qr_code', '#A855F7', 5,
         'QR estático o externo configurado por el restaurante.', 'Escanear el QR y verificar la acreditación antes de confirmar.',
         '{"banco":"","cuenta":"","qr_url":"","terminal":"","proveedor":""}', true, true, true, false),
        ('electronico', 'Pago electrónico', 'Electrónico', 'account_balance_wallet', '#14B8A6', 6,
         'Billetera o medio electrónico configurado por el negocio.', 'Registrar la referencia y verificar la operación.',
         '{"banco":"","cuenta":"","qr_url":"","terminal":"","proveedor":""}', true, false, true, false),
        ('otro', 'Otro método', 'Otro', 'payments', '#607D8B', 7,
         'Método configurable según las necesidades del negocio.', 'Registrar la referencia según el acuerdo con el cliente.',
         '{"banco":"","cuenta":"","qr_url":"","terminal":"","proveedor":""}', false, false, false, false)
      ) AS v(tipo, nombre, etiqueta, icono, color, orden, descripcion, instrucciones, datos_config,
             requiere_verificacion, disponible_online, es_efectivo, permite_vuelto)
     WHERE NOT EXISTS (
       SELECT 1 FROM metodos_pago mp
        WHERE mp.restaurante_id = r.id AND mp.tipo = v.tipo
     );
  `);

  pgm.sql(`CREATE UNIQUE INDEX IF NOT EXISTS metodos_pago_restaurante_id_id_key ON metodos_pago (restaurante_id, id);`);
  pgm.sql(`CREATE UNIQUE INDEX IF NOT EXISTS metodos_pago_restaurante_codigo_key ON metodos_pago (restaurante_id, codigo) WHERE codigo IS NOT NULL;`);

  pgm.addColumn('pedidos', { estado_pago: { type: 'text', notNull: true, default: 'pendiente' } });
  pgm.sql(`UPDATE pedidos SET estado_pago = 'pagado' WHERE estado = 'pagado';`);
  pgm.sql(`CREATE INDEX IF NOT EXISTS pedidos_restaurante_estado_pago_idx ON pedidos (restaurante_id, estado_pago);`);

  pgm.addColumn('caja_movimientos', { pago_id: { type: 'integer' } });
  pgm.sql(`CREATE INDEX IF NOT EXISTS caja_movimientos_pago_id_idx ON caja_movimientos (pago_id) WHERE pago_id IS NOT NULL;`);

  pgm.addColumn('caja_cortes', { detalle_metodos: { type: 'jsonb', notNull: true, default: pgm.func("'{}'::jsonb") } });

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS pagos (
      id SERIAL NOT NULL,
      restaurante_id INTEGER NOT NULL,
      pedido_id INTEGER NOT NULL,
      session_id INTEGER,
      movimiento_id INTEGER,
      metodo_pago_id INTEGER,
      metodo_pago TEXT NOT NULL,
      tipo TEXT NOT NULL DEFAULT 'cobro',
      monto INTEGER NOT NULL,
      moneda TEXT NOT NULL DEFAULT 'PYG',
      monto_pyg INTEGER NOT NULL,
      estado TEXT NOT NULL DEFAULT 'pendiente',
      monto_recibido INTEGER NOT NULL DEFAULT 0,
      vuelto INTEGER NOT NULL DEFAULT 0,
      referencia TEXT NOT NULL DEFAULT '',
      terminal TEXT NOT NULL DEFAULT '',
      proveedor TEXT NOT NULL DEFAULT '',
      operador_id INTEGER,
      verificado_por INTEGER,
      verificado_en TIMESTAMP(3),
      observaciones TEXT NOT NULL DEFAULT '',
      datos JSONB NOT NULL DEFAULT '{}'::jsonb,
      idempotency_key TEXT,
      pago_original_id INTEGER,
      created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT pagos_pkey PRIMARY KEY (id),
      CONSTRAINT pagos_monto_positivo CHECK (monto > 0),
      CONSTRAINT pagos_monto_recibido_no_negativo CHECK (monto_recibido >= 0),
      CONSTRAINT pagos_vuelto_no_negativo CHECK (vuelto >= 0),
      CONSTRAINT pagos_tipo_valido CHECK (tipo IN ('cobro', 'reembolso')),
      CONSTRAINT pagos_estado_valido CHECK (estado IN ('pendiente', 'parcial', 'pagado', 'pendiente_verificacion', 'confirmado', 'rechazado', 'cancelado', 'reembolsado')),
      CONSTRAINT pagos_restaurante_fkey FOREIGN KEY (restaurante_id) REFERENCES restaurantes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT pagos_pedido_fkey FOREIGN KEY (pedido_id) REFERENCES pedidos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT pagos_session_fkey FOREIGN KEY (session_id) REFERENCES caja_sesiones(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT pagos_movimiento_fkey FOREIGN KEY (movimiento_id) REFERENCES caja_movimientos(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT pagos_metodo_fkey FOREIGN KEY (restaurante_id, metodo_pago_id) REFERENCES metodos_pago(restaurante_id, id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT pagos_operador_fkey FOREIGN KEY (operador_id) REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT pagos_verificado_por_fkey FOREIGN KEY (verificado_por) REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT pagos_original_fkey FOREIGN KEY (pago_original_id) REFERENCES pagos(id) ON DELETE RESTRICT ON UPDATE CASCADE
    );
  `);

  pgm.sql(`
    CREATE TABLE IF NOT EXISTS pago_historial (
      id SERIAL NOT NULL,
      restaurante_id INTEGER NOT NULL,
      pago_id INTEGER NOT NULL,
      estado_anterior TEXT,
      estado_nuevo TEXT NOT NULL,
      monto INTEGER,
      operador_id INTEGER,
      observacion TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT pago_historial_pkey PRIMARY KEY (id),
      CONSTRAINT pago_historial_estado_valido CHECK (estado_nuevo IN ('pendiente', 'parcial', 'pagado', 'pendiente_verificacion', 'confirmado', 'rechazado', 'cancelado', 'reembolsado')),
      CONSTRAINT pago_historial_restaurante_fkey FOREIGN KEY (restaurante_id) REFERENCES restaurantes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT pago_historial_pago_fkey FOREIGN KEY (pago_id) REFERENCES pagos(id) ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT pago_historial_operador_fkey FOREIGN KEY (operador_id) REFERENCES usuarios(id) ON DELETE SET NULL ON UPDATE CASCADE
    );
  `);

  pgm.sql(`CREATE INDEX IF NOT EXISTS pagos_restaurante_pedido_idx ON pagos (restaurante_id, pedido_id);`);
  pgm.sql(`CREATE INDEX IF NOT EXISTS pagos_restaurante_session_idx ON pagos (restaurante_id, session_id) WHERE session_id IS NOT NULL;`);
  pgm.sql(`CREATE INDEX IF NOT EXISTS pagos_restaurante_metodo_idx ON pagos (restaurante_id, metodo_pago_id) WHERE metodo_pago_id IS NOT NULL;`);
  pgm.sql(`CREATE INDEX IF NOT EXISTS pagos_restaurante_estado_idx ON pagos (restaurante_id, estado);`);
  pgm.sql(`CREATE INDEX IF NOT EXISTS pagos_pendientes_idx ON pagos (restaurante_id, created_at) WHERE estado IN ('pendiente', 'pendiente_verificacion');`);
  pgm.sql(`CREATE UNIQUE INDEX IF NOT EXISTS pagos_idempotency_key_key ON pagos (restaurante_id, idempotency_key) WHERE idempotency_key IS NOT NULL;`);
  pgm.sql(`CREATE INDEX IF NOT EXISTS pago_historial_pago_idx ON pago_historial (pago_id, created_at);`);

  for (const tabla of ['pagos', 'pago_historial']) {
    pgm.sql(`
      ALTER TABLE "${tabla}" ENABLE ROW LEVEL SECURITY;
      ALTER TABLE "${tabla}" FORCE ROW LEVEL SECURITY;
      DROP POLICY IF EXISTS tenant_isolation ON "${tabla}";
      CREATE POLICY tenant_isolation ON "${tabla}"
        USING (
          public.app_is_superadmin()
          OR "restaurante_id" = public.app_restaurante_id()
        )
        WITH CHECK (
          public.app_is_superadmin()
          OR "restaurante_id" = public.app_restaurante_id()
        );
    `);
  }

  pgm.sql(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'karuapp_app') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON pagos, pago_historial TO karuapp_app;
        GRANT USAGE, SELECT ON SEQUENCE pagos_id_seq, pago_historial_id_seq TO karuapp_app;
      END IF;
    END
    $$;
  `);
};

exports.down = async (pgm) => {
  pgm.sql(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'karuapp_app') THEN
        REVOKE SELECT, INSERT, UPDATE, DELETE ON pagos, pago_historial FROM karuapp_app;
        REVOKE USAGE, SELECT ON SEQUENCE pagos_id_seq, pago_historial_id_seq FROM karuapp_app;
      END IF;
    END
    $$;
  `);

  for (const tabla of ['pagos', 'pago_historial']) {
    pgm.sql(`DROP POLICY IF EXISTS tenant_isolation ON "${tabla}";`);
    pgm.sql(`ALTER TABLE "${tabla}" NO FORCE ROW LEVEL SECURITY;`);
    pgm.sql(`ALTER TABLE "${tabla}" DISABLE ROW LEVEL SECURITY;`);
  }

  pgm.sql(`DROP TABLE IF EXISTS pago_historial;`);
  pgm.sql(`DROP TABLE IF EXISTS pagos;`);

  pgm.sql(`DROP INDEX IF EXISTS caja_movimientos_pago_id_idx;`);
  pgm.sql(`DROP INDEX IF EXISTS pedidos_restaurante_estado_pago_idx;`);
  pgm.sql(`DROP INDEX IF EXISTS metodos_pago_restaurante_codigo_key;`);
  pgm.sql(`DROP INDEX IF EXISTS metodos_pago_restaurante_id_id_key;`);

  pgm.dropColumn('caja_cortes', 'detalle_metodos');
  pgm.dropColumn('caja_movimientos', 'pago_id');
  pgm.dropColumn('pedidos', 'estado_pago');
  pgm.dropColumns('metodos_pago', [
    'codigo',
    'tipo',
    'descripcion',
    'instrucciones',
    'datos_config',
    'requiere_verificacion',
    'disponible_interno',
    'disponible_online',
    'es_efectivo',
    'permite_vuelto',
    'created_at',
    'updated_at',
  ]);
};
