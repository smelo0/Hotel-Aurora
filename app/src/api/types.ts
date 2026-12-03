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

// Habitación
export const HabitacionSchema = z.object({
  cod_hab: z.number(),
  num_hab: z.string(),
  tipo_hab: z.string(),
  categoria: z.string(),
  capacidad_maxima: z.number().optional(),
  precio_base: z.number(),
  precio_vigente: z.number(),
  tiene_oferta: z.boolean(),
  est_hab: z.string(),
  des_hab: z.string(),
  car_hab: z.array(z.string()),
  imagen: z.string(),
  noches: z.number(),
  total_estancia: z.number()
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
  folio: z.string(),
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

// Respuesta genérica de API
export interface ApiResponse<T> {
  ok: boolean;
  mensaje: string;
  data: T;
}
