/** The visitor's address as reported by the host. The last hop is the one the host itself added. */
export const visitorIp = (h: Headers) => h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'unknown'
