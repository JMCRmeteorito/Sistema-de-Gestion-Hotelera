export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];

  if (typeof config.DATABASE_URL !== 'string' || config.DATABASE_URL.length === 0) {
    errors.push('DATABASE_URL es obligatoria');
  }

  if (typeof config.JWT_SECRET !== 'string' || config.JWT_SECRET.length < 32) {
    errors.push('JWT_SECRET es obligatoria y debe tener al menos 32 caracteres');
  }

  if (errors.length > 0) {
    throw new Error(`Configuración inválida: ${errors.join('; ')}`);
  }

  return config;
}
