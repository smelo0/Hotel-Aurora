import { z } from 'zod';

// Esquema de usuario
export const UsuarioSchema = z.object({
  id_usu: z.number(),
  nom_usu: z.string(),
  corr_usu: z.string(),
  cod_rol_usu: z.number(),
  rol_nombre: z.string(),
  est_usu: z.number().optional()
});
export type Usuario = z.infer<typeof UsuarioSchema>;

// Respuesta de login
export const LoginResponseSchema = z.object({
  token: z.string(),
  token_expira: z.string(),
  usuario: UsuarioSchema
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

// Huésped (Admin)
export interface Huesped {
  id_usu: number;
  nom_usu: string;
  corr_usu?: string | null;
  tel_usu?: string | null;
  tipo_doc_usu?: string | null;
  doc_usu?: string | null;
}

// Habitación
export const HabitacionSchema = z.object({
  cod_hab: z.number(),
  num_hab: z.string(),
  tipo_hab: z.string(),
  categoria: z.string(),
  capacidad_maxima: z.number().optional(),
  precio_base: z.number(),
  precio_vigente: z.number(),
  oferta_precio: z.number().nullable().optional(),
  oferta_inicio: z.string().nullable().optional(),
  oferta_fin: z.string().nullable().optional(),
  tiene_oferta: z.boolean(),
  est_hab: z.string(),
  des_hab: z.string(),
  car_hab: z.array(z.string()),
  imagen: z.string(),
  img_propia: z.boolean().optional(),
  noches: z.number(),
  total_estancia: z.number(),
  total_reservas: z.number().optional(),
  ocupacion: z.string().optional(),
  reservas: z.array(z.object({
    cod_res: z.number(),
    estado: z.string(),
    entrada: z.string(),
    salida: z.string(),
    huesped: z.string().optional(),
    en_curso: z.boolean().optional(),
  })).optional(),
});
export type Habitacion = z.infer<typeof HabitacionSchema>;

// Respuesta de Habitaciones Disponibles
export const DisponibilidadResponseSchema = z.object({
  fec_ent: z.string(),
  fec_sal: z.string(),
  noches: z.number(),
  total_disponibles: z.number(),
  habitaciones: z.array(HabitacionSchema)
});
export type DisponibilidadResponse = z.infer<typeof DisponibilidadResponseSchema>;

// Reserva
export const ReservaSchema = z.object({
  cod_res: z.number(),
  codigo: z.string().optional(),
  origen_res: z.string().optional(),
  folio: z.string(),
  referencias_pago: z.string().optional(),
  fec_res: z.string(),
  fec_ent_res: z.string(),
  fec_sal_res: z.string(),
  est_res: z.string(),
  id_usu_res: z.number(),
  huesped: z.string(),
  correo: z.string().optional(),
  documento: z.string().nullable().optional(),
  cantidad_habitaciones: z.number(),
  habitaciones_desc: z.string(),
  total: z.number(),
  pagado: z.number(),
  saldo: z.number(),
  not_res: z.record(z.string(), z.any()).nullable().optional(),
  peticion_especial: z.string().nullable().optional()
});
export type Reserva = z.infer<typeof ReservaSchema>;

// Historial de reservas (Admin)
export interface HistorialReservaItem {
  cod_res: number;
  codigo: string;
  id_usu: number;
  nom_usu: string;
  doc_usu?: string | null;
  tipo_doc_usu?: string | null;
  corr_usu?: string | null;
  fec_res: string;
  fec_ent_res: string;
  fec_sal_res: string;
  fec_ent_real?: string | null;
  fec_sal_real?: string | null;
  est_res: string;
  estado_final: string;
  origen: string;
  reservas_huesped: number;
  habitaciones?: string | null;
  total_reserva: number;
  pagado: number;
  metodo_pago?: string | null;
  tiene_facturas: number;
  tiene_reembolso: number;
}

export interface HistorialReservaDetalle extends HistorialReservaItem {
  tel_usu?: string | null;
  not_res?: string | null;
  pagos: Array<{
    monto: number;
    metodo_pago: string;
    referencia_pago: string;
    estado_pago: string;
    fecha_pago: string;
    concepto: string;
  }>;
  facturas: Array<{
    cod_fac: number;
    folio: string;
    tipo_fac: string;
    est_fac: string;
    tot_fac: number;
    fech_fac: string;
    metodo_pago_fac: string;
  }>;
  reembolsos: Array<{
    id_reembolso: number;
    estado: string;
    monto_reembolso: number;
    motivo: string;
    nota_admin?: string | null;
    creado_en: string;
    resuelto_en?: string | null;
    gestionado_por?: string | null;
  }>;
  room_service: Array<{
    id_pedido: number;
    estado: string;
    estado_pago: string;
    total: number;
    items?: string | null;
    creado_en: string;
    gestionado_por?: string | null;
  }>;
  experiencias: Array<{
    id_agenda: number;
    actividad: string;
    opcion_actividad?: string | null;
    fecha_agenda: string;
    hora_agenda: string;
    estado_agenda: string;
    estado_pago_experiencia: string;
    monto_experiencia?: number | null;
    gestionado_por?: string | null;
  }>;
  historial: Array<{
    tipo_evento: string;
    descripcion: string;
    creado_en: string;
    actor?: string | null;
  }>;
}

// Respuesta genérica de API
export interface ApiResponse<T> {
  ok: boolean;
  mensaje: string;
  data: T;
}
