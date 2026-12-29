/** Stops on a database error rather than showing an empty page as though there were no data. */
export function must<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (result.error) throw new Error(result.error.message)
  return result.data as NonNullable<T>
}

export type FormState = { ok?: string; error?: string }
